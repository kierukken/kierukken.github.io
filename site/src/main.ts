import '@fontsource-variable/playfair/standard.css';
import '@fontsource-variable/jetbrains-mono';
import { gsap } from 'gsap';
import { isSkipped, onSkip, triggerSkip } from './core/skip.ts';
import { prefersReducedMotion } from './core/motion.ts';
import { initScroll } from './core/scroll.ts';
import { DecodeParagraph } from './decode/paragraph.ts';
import { createDirector } from './decode/director.ts';
import { NetPanel } from './net/netPanel.ts';
import { ArcsOverlay } from './attention/arcsOverlay.ts';
import { SCRIPTS } from './spec/scripts.ts';
import { SpecLine } from './spec/specLine.ts';
import { createDotField } from './intro/dotField.ts';
import { introSeen, markIntroSeen, openingMode, type OpeningMode } from './intro/mode.ts';
import { NameSampler } from './intro/nameSampler.ts';
import { GESTURES, playOpening, type Dots } from './intro/opening.ts';
import { mountPortrait, portraitCells, portraitImage, portraitReady } from './intro/portraitDots.ts';
import { introImage, letterOf, makeGrid, sampleTargets } from './intro/source.ts';
import { mountLabelLab } from './lab/labelLab.ts';
import { Reveal } from './ui/reveal.ts';
import { mountShowcase } from './ui/showcase.ts';
import { mountCards } from './ui/cards.ts';
import { mountCoop } from './extras/coop.ts';
import { mountLap } from './extras/lap.ts';
import { mountRace } from './extras/race.ts';
import { isSmall, mountTopBar } from './ui/topBar.ts';
import { mountView } from './ui/view.ts';

/** Max wait for webfonts before body decoding starts anyway (fallback metrics are fine, just not ideal). */
const FONT_WAIT_MS = 1000;

type Spec = { line: SpecLine; el: HTMLElement };

function buildSpecLines(): Spec[] {
  const lines: Spec[] = [];
  document.querySelectorAll<HTMLElement>('[data-spec]').forEach((el) => {
    const script = SCRIPTS[el.dataset.spec ?? ''];
    if (!script) throw new Error(`No speculative script for data-spec="${el.dataset.spec}"`);
    if (import.meta.env.DEV && (el.textContent ?? '').trim() !== script.final) {
      throw new Error(`data-spec="${script.id}" text differs from its script: "${el.textContent}" vs "${script.final}"`);
    }
    lines.push({ line: new SpecLine(el, script), el });
  });
  return lines;
}

const isHero = (l: Spec) => l.el.classList.contains('hero-line');

/** Each hero line starts this long after the one above it, while that one is still being written. */
const HERO_STAGGER_MS = 350;

/** Hero lines play overlapped on the opening's cue; headings are started by the director. */
function startHero(lines: Spec[], cue: Promise<void>): void {
  if (isSmall()) lines.filter(isHero).forEach((l) => l.line.complete()); // the bar has no room for them
  if (isSkipped() || prefersReducedMotion()) {
    lines.forEach((l) => l.line.complete());
    return;
  }
  void cue.then(() =>
    lines.filter((l) => isHero(l) && l.line.state === 'idle').forEach(({ line }, i) => {
      const go = () => (document.hidden ? line.complete() : void line.play());
      if (i === 0) go();
      else setTimeout(go, i * HERO_STAGGER_MS);
    }),
  );
}

function currentMode(name: NameSampler, hurried: boolean): OpeningMode {
  if (hurried || isSmall()) return 'none';
  const r = name.el.getBoundingClientRect();
  return openingMode({
    reduced: prefersReducedMotion(),
    skipped: isSkipped(),
    hash: location.hash,
    nameVisible: r.bottom > 0 && r.top < window.innerHeight,
    seen: introSeen(),
  });
}

function makeDots(hero: HTMLElement, name: NameSampler, onLost: () => void): Dots | null {
  const { clientWidth: width, clientHeight: height } = document.documentElement;
  const image = introImage(name.el, name.letters, name.letterRects(), width, height);
  if (!image) return null;
  const grid = makeGrid(width, height);
  const targets = sampleTargets(image.px, grid);
  // Only the dark page has an intro.
  portraitCells(hero, grid, false, window.scrollY)?.forEach((v, i) => (targets[i] = Math.max(targets[i], v)));
  return createDotField({
    width,
    height,
    grid,
    targets,
    letters: letterOf(grid, image.boxes),
    seed: 5,
    onLost,
  });
}

/** Opened in a background tab: the opening waits until someone is looking. */
function shown(): Promise<void> {
  if (!document.hidden) return Promise.resolve();
  return new Promise((resolve) => {
    const check = () => {
      if (document.hidden) return;
      document.removeEventListener('visibilitychange', check);
      resolve();
    };
    document.addEventListener('visibilitychange', check);
  });
}

/** The webfonts and the portrait's picture, or as long as we are willing to wait for them. */
function assetsReady(): Promise<unknown> {
  return Promise.race([Promise.all([document.fonts?.ready, portraitReady]), new Promise((r) => setTimeout(r, FONT_WAIT_MS))]);
}

/** Resolves on the first gesture, so an impatient visitor isn't kept waiting for fonts. */
function firstGesture(onGesture: () => void): Promise<void> {
  return new Promise((resolve) => {
    const hit = () => {
      for (const e of GESTURES) window.removeEventListener(e, hit);
      onGesture();
      resolve();
    };
    for (const e of GESTURES) window.addEventListener(e, hit, { passive: true });
  });
}

async function init(): Promise<void> {
  // No opening if the reader acts before it starts, or if this script came so late that the
  // fallback in index.html has already shown the name.
  let hurried = document.documentElement.classList.contains('opening-late');
  const gesture = firstGesture(() => (hurried = true));
  // Build everything now (sizers reserve the final layout), so the text is never shown, hidden
  // and decoded again; only the animation waits for the webfonts.
  const specLines = buildSpecLines();
  const hero = document.querySelector<HTMLElement>('.hero')!;
  const name = new NameSampler(hero.querySelector<HTMLElement>('h1')!, { seed: 11 });
  onSkip(() => name.complete());
  if (currentMode(name, hurried) === 'none') name.complete(); // nothing to wait for
  const paras = [...document.querySelectorAll<HTMLElement>('[data-decode]')].map(
    (el, i) => new DecodeParagraph(el, { seed: i + 1 }),
  );
  try {
    mountLabelLab(document.querySelector<HTMLElement>('#label-lab')!);
  } catch (e) {
    console.error(e); // the published chart is still there
  }
  // Extras: if one breaks, the page reads the same without it.
  const extras: [string, (el: HTMLElement) => void][] = [['.cards', mountCards], ['.coop', mountCoop], ['.race', mountRace], ['#lap', mountLap]];
  for (const [selector, mount] of extras) {
    try {
      mount(document.querySelector<HTMLElement>(selector)!);
    } catch (e) {
      console.error(e);
    }
  }
  const reveals = [...document.querySelectorAll<HTMLElement>('[data-reveal]')].map((el) => new Reveal(el));
  const panelRoot = document.querySelector<HTMLElement>('.net-panel');
  const panel = panelRoot ? new NetPanel(panelRoot, { seed: 7 }) : null;
  const arcs = new ArcsOverlay();
  for (const p of paras) {
    if (panel) p.onPass((e) => panel.pulse(e));
    arcs.attach(p);
  }
  // Skip pressed before the director exists (fonts still loading) still renders all the text.
  onSkip(() => specLines.forEach((l) => l.line.complete()));
  onSkip(() => paras.forEach((p) => p.state !== 'done' && p.complete()));
  let lenis: ReturnType<typeof initScroll>['lenis'] = null;
  const portrait = mountPortrait(hero);
  const bar = mountTopBar(hero, portrait, () => lenis);
  mountView(
    () => lenis,
    () => {
      bar.leave();
      portrait.draw();
    },
  );
  mountShowcase(document.querySelector<HTMLElement>('#next')!);
  portrait.draw();

  // Wait (capped) for webfonts so nothing reflows mid-animation. Budget: tagline and first
  // paragraph within 5 s of a first load, even with slow fonts.
  if (!prefersReducedMotion() && !isSkipped()) await Promise.race([assetsReady(), gesture]);
  await shown();
  ({ lenis } = initScroll());
  let mode = currentMode(name, hurried);
  // Dots are cut from the real letterforms: with the fallback font they'd be the wrong shape and place.
  if (mode === 'full' && !document.fonts?.check('900 16px "Playfair Variable"')) mode = 'name';
  if (mode === 'full' && !portraitImage()) mode = 'name'; // no picture yet: it appears when it arrives
  if (mode === 'full') markIntroSeen();
  const { heroCue } = playOpening({ mode, name, makeDots: (onLost) => makeDots(hero, name, onLost) });
  startHero(specLines, heroCue);
  // Skipping must not leave charts waiting for a director that doesn't exist yet.
  onSkip(() => reveals.forEach((r) => r.complete()));
  const heroLines = specLines.filter(isHero);
  await bar.settle({
    lastLine: heroLines[heroLines.length - 1].el,
    finish: () => {
      name.complete();
      heroLines.forEach((l) => l.line.complete());
    },
  });
  const director = createDirector(paras, {
    headings: specLines.filter((l) => !isHero(l)).map((l) => l.line),
    reveals,
    quick: paras[0],
    hero: specLines.filter(isHero).map((l) => l.line),
  });

  let generating = false;
  gsap.ticker.add(() => {
    director.update();
    const now = paras.some((p) => p.state === 'generating');
    if (now !== generating) {
      generating = now;
      // Only on change: setIdle stops the pulse loop and repaints.
      if (!now) panel?.setIdle(true);
    }
  });
}

init().catch((e) => {
  // Whatever broke, never leave the reader with a blank page.
  console.error(e);
  document.documentElement.classList.remove('opening-pending', 'intro-on');
  triggerSkip();
});
