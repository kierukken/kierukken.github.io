import '@fontsource-variable/playfair/standard.css';
import '@fontsource-variable/jetbrains-mono';
import './styles/tokens.css';
import './styles/base.css';
import './styles/decode.css';
import './styles/net.css';
import './styles/spec.css';
import './styles/ui.css';
import { gsap } from 'gsap';
import { isSkipped, onSkip } from './core/skip.ts';
import { prefersReducedMotion } from './core/motion.ts';
import { initScroll } from './core/scroll.ts';
import { DecodeParagraph } from './decode/paragraph.ts';
import { createDirector } from './decode/director.ts';
import { NetPanel } from './net/netPanel.ts';
import { ArcsOverlay } from './attention/arcsOverlay.ts';
import { SCRIPTS } from './spec/scripts.ts';
import { SpecLine } from './spec/specLine.ts';
import { mountSkipButton } from './ui/skipButton.ts';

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

/** Hero lines play in sequence on load; headings are started by the director (same start line as paragraphs). */
function startHero(lines: Spec[]): void {
  onSkip(() => lines.forEach((l) => l.line.complete()));
  if (isSkipped() || prefersReducedMotion()) {
    lines.forEach((l) => l.line.complete());
    return;
  }
  void lines.filter(isHero).reduce((p, l) => p.then(() => l.line.play()), Promise.resolve());
}

function fontsReady(): Promise<unknown> {
  if (!document.fonts?.ready) return Promise.resolve();
  return Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, FONT_WAIT_MS))]);
}

async function init(): Promise<void> {
  // Build everything now (sizers reserve the final layout), so the text is never shown, hidden
  // and decoded again; only the animation waits for the webfonts.
  const specLines = buildSpecLines();
  const paras = [...document.querySelectorAll<HTMLElement>('[data-decode]')].map(
    (el, i) => new DecodeParagraph(el, { seed: i + 1 }),
  );
  const panelRoot = document.querySelector<HTMLElement>('.net-panel');
  const panel = panelRoot ? new NetPanel(panelRoot, { seed: 7 }) : null;
  const arcs = new ArcsOverlay();
  for (const p of paras) {
    if (panel) p.onPass((e) => panel.pulse(e));
    arcs.attach(p);
  }
  // Skip pressed before the director exists (fonts still loading) still renders every paragraph.
  onSkip(() => paras.forEach((p) => p.state !== 'done' && p.complete()));
  mountSkipButton(document.body);

  // Wait (capped) for webfonts so nothing reflows mid-animation. R9b budget: hero text final
  // (data-text-final) within 4 s of navigation even with slow fonts.
  if (!prefersReducedMotion() && !isSkipped()) await fontsReady();
  initScroll();
  startHero(specLines);
  const director = createDirector(paras, {
    headings: specLines.filter((l) => !isHero(l)).map((l) => l.line),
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

void init();
