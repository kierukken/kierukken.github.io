import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { SCRIPTS } from '../../site/src/spec/scripts.ts';
import { scriptOutput } from '../../site/src/spec/script.ts';
import { buildTimeline, timelineDuration, TL } from '../../site/src/spec/timeline.ts';
import { formatSpecHud } from '../../site/src/spec/hud.ts';
import { SpecLine } from '../../site/src/spec/specLine.ts';
import specCss from '../../site/src/styles/spec.css?raw';
import { resetSkipForTests, triggerSkip } from '../../site/src/core/skip.ts';

function mk(html: string): HTMLElement {
  document.body.innerHTML = html;
  return document.body.firstElementChild as HTMLElement;
}

beforeEach(() => {
  vi.useFakeTimers();
  resetSkipForTests();
});
afterEach(() => {
  vi.useRealTimers();
});

test.each(Object.values(SCRIPTS))('$id script produces its final text', (s) => {
  expect(scriptOutput(s)).toBe(s.final);
});
test.each(Object.values(SCRIPTS))('$id numbers stay realistic', (s) => {
  s.passes.forEach((p) => {
    expect(p.drafts.length).toBeLessThanOrEqual(4);
    expect(p.accept).toBeLessThanOrEqual(p.drafts.length);
  });
  expect(s.hud.speedup).toBeGreaterThanOrEqual(2);
  expect(s.hud.speedup).toBeLessThanOrEqual(3);
});
test('script ids match their keys', () => {
  Object.entries(SCRIPTS).forEach(([k, s]) => expect(s.id).toBe(k));
  expect(Object.keys(SCRIPTS).sort()).toEqual(['about', 'contact', 'education', 'hero-1', 'hero-2', 'projects', 'research', 'skills']);
});
test('hero fits the first-screen budget', () => {
  expect(timelineDuration(SCRIPTS['hero-1']) + timelineDuration(SCRIPTS['hero-2'])).toBeLessThanOrEqual(2500);
});
test('hero lines carry the story corrections', () => {
  const t = buildTimeline(SCRIPTS['hero-1']);
  // Final review #11: before the correction the line reads "I did ML research on clean", with "clean" struck and replaced by "mislabeled".
  const before = t.filter((e) => e.kind === 'draft' && e.pass === 0).map((e) => e.text).join('');
  expect(before).toBe('I did ML research on clean');
  expect(t.find((e) => e.kind === 'reject' && e.pass === 0)?.text).toBe(' clean');
  expect(SCRIPTS['hero-1'].passes[0].correction).toBe(' mislabeled');
  expect(SCRIPTS['hero-1'].final).toBe('I did ML research on mislabeled data.');
  expect(SCRIPTS['hero-2'].final).toBe('CS at Western · looking for a 2027 co-op.');
  expect(buildTimeline(SCRIPTS['hero-2']).some((e) => e.kind === 'reject' && e.text === ' job')).toBe(true);
});
test('timeline is time-ordered and story passes hold the struck draft', () => {
  const t = buildTimeline(SCRIPTS['hero-1']);
  expect(t.map((e) => e.at)).toEqual([...t.map((e) => e.at)].sort((a, b) => a - b));
  const plain = timelineDuration({ ...SCRIPTS['hero-1'], passes: SCRIPTS['hero-1'].passes.map((p) => ({ ...p, story: false })) });
  expect(timelineDuration(SCRIPTS['hero-1']) - plain).toBeGreaterThanOrEqual(500);
});
test('accepts follow the scan; drafts after the mismatch dissolve', () => {
  const base = SCRIPTS['projects'];
  const t = buildTimeline({ ...base, passes: [{ drafts: ['a', 'b', 'c', 'd'], accept: 1, correction: 'x' }] });
  const scan = t.find((e) => e.kind === 'scan')!;
  expect(t.filter((e) => e.kind === 'dissolve').length).toBe(2);
  expect(t.filter((e) => e.kind === 'draft').every((e) => e.at <= scan.at)).toBe(true);
});
test('every pass after a mismatch starts only once the correction has appeared', () => {
  Object.values(SCRIPTS).forEach((s) => {
    const t = buildTimeline(s);
    s.passes.forEach((p, i) => {
      if (i === 0) return;
      const prev = s.passes[i - 1];
      if (prev.accept >= prev.drafts.length) return;
      const rej = t.find((e) => e.kind === 'reject' && e.pass === i - 1)!;
      const appears = rej.at + (prev.story ? TL.storyHoldMs : 0) + TL.replaceDelayMs;
      const first = t.find((e) => e.kind === 'draft' && e.pass === i)!;
      expect(first.at).toBeGreaterThanOrEqual(appears);
    });
  });
});
test('HUD honesty floor: some acceptance, at least half overall', () => {
  Object.values(SCRIPTS).forEach((s) => {
    const acc = s.passes.reduce((n, p) => n + p.accept, 0);
    const prop = s.passes.reduce((n, p) => n + p.drafts.length, 0);
    expect(acc).toBeGreaterThanOrEqual(1);
    expect(acc / prop).toBeGreaterThanOrEqual(0.5);
  });
});
test('HUD format', () => {
  expect(formatSpecHud(3, 4, SCRIPTS['hero-1'])).toMatch(/^draft 125M · target 7B · k=4 · accepted 3\/4 · \d\.\d× speedup$/);
  expect(formatSpecHud(3, 4, SCRIPTS['hero-1'])).toBe('draft 125M · target 7B · k=4 · accepted 3/4 · 2.3× speedup');
});
test('no HUD text mentions Charlie or "my"', () => {
  Object.values(SCRIPTS).forEach((s) => expect(formatSpecHud(1, 4, s)).not.toMatch(/charlie|\bmy\b|student/i));
});
test('SpecLine.complete() shows exactly the final text', () => {
  const el = mk('<p>I did ML research on mislabeled data.</p>');
  const l = new SpecLine(el, SCRIPTS['hero-1']);
  void l.play();
  l.complete();
  expect(el.querySelector('.spec-layer')!.textContent).toBe('I did ML research on mislabeled data.');
  expect(el.querySelector('.sr-text')!.textContent).toBe('I did ML research on mislabeled data.');
  expect(el.querySelector('.spec-layer')!.getAttribute('aria-hidden')).toBe('true');
});
test('complete() mid-rejection leaves no struck word, ghost or scanline', () => {
  const el = mk('<p>I did ML research on mislabeled data.</p>');
  const l = new SpecLine(el, SCRIPTS['hero-1']);
  void l.play();
  vi.advanceTimersByTime(500); // inside the story hold
  expect(el.querySelector('.is-struck')).not.toBeNull();
  l.complete();
  expect(el.querySelector('.is-struck')).toBeNull();
  expect(el.querySelector('.spec-ghosts')).toBeNull();
  expect(el.querySelector('.spec-scan')).toBeNull();
  expect(el.querySelector('.spec-layer')!.textContent).toBe('I did ML research on mislabeled data.');
});
test.each(Object.values(SCRIPTS))('$id plays to the exact final text and resolves', async (s) => {
  const el = mk(`<p>${s.final}</p>`);
  const l = new SpecLine(el, s);
  const done = l.play();
  await vi.advanceTimersByTimeAsync(timelineDuration(s) + 1500);
  await done;
  expect(el.querySelector('.spec-layer')!.textContent).toBe(s.final);
  expect(el.querySelector('.is-struck')).toBeNull();
  expect(el.querySelector('.spec-hud')!.textContent).toMatch(/accepted \d+\/\d+ · \d\.\d× speedup$/);
});
test('the HUD reserves its final text (hidden) before playing so it never shifts the page', () => {
  const s = SCRIPTS['hero-1'];
  const el = mk(`<p>${s.final}</p>`);
  new SpecLine(el, s);
  const hud = el.querySelector('.spec-hud')!;
  const acc = s.passes.reduce((n, p) => n + p.accept, 0);
  const prop = s.passes.reduce((n, p) => n + p.drafts.length, 0);
  expect(hud.textContent).toBe(formatSpecHud(acc, prop, s));
  expect(hud.classList.contains('is-on')).toBe(false);
});
test.each(Object.values(SCRIPTS))('$id marks text-final once the layer shows exactly the final text (before the colour settle)', async (s) => {
  const el = mk(`<p>${s.final}</p>`);
  const l = new SpecLine(el, s);
  void l.play();
  await vi.advanceTimersByTimeAsync(50);
  expect(el.hasAttribute('data-text-final')).toBe(false);
  await vi.advanceTimersByTimeAsync(timelineDuration(s) + 10);
  expect(el.hasAttribute('data-text-final')).toBe(true);
  expect(el.classList.contains('is-complete')).toBe(false); // colour settle still running
  expect(el.querySelector('.spec-layer')!.textContent).toBe(s.final);
  expect(el.querySelector('.is-struck, .is-draft, .spec-ghosts, .is-dissolving')).toBeNull();
});
test('complete() also marks text-final', () => {
  const el = mk('<h2>About</h2>');
  new SpecLine(el, SCRIPTS['about']).complete();
  expect(el.hasAttribute('data-text-final')).toBe(true);
});
test('skip renders the final text instantly', () => {
  const el = mk('<h2>Selected projects</h2>');
  const l = new SpecLine(el, SCRIPTS['projects']);
  triggerSkip();
  void l.play();
  expect(el.querySelector('.spec-layer')!.textContent).toBe('Selected projects');
});
test('skip during play completes the line', () => {
  const el = mk('<h2>About</h2>');
  const l = new SpecLine(el, SCRIPTS['about']);
  void l.play();
  vi.advanceTimersByTime(150);
  triggerSkip();
  expect(el.querySelector('.spec-layer')!.textContent).toBe('About');
});
test('reduced motion renders the final text instantly', () => {
  const orig = window.matchMedia;
  window.matchMedia = ((q: string) => ({ matches: true, media: q }) as MediaQueryList) as typeof window.matchMedia;
  try {
    const el = mk('<h2>About</h2>');
    void new SpecLine(el, SCRIPTS['about']).play();
    expect(el.querySelector('.spec-layer')!.textContent).toBe('About');
  } finally {
    window.matchMedia = orig;
  }
});
test('hero lines keep the corrected token marked, headings do not need it', () => {
  const el = mk('<p>I did ML research on mislabeled data.</p>');
  const l = new SpecLine(el, SCRIPTS['hero-1']);
  l.complete();
  expect(el.querySelector('.is-corrected')!.textContent).toBe(' mislabeled');
});
test('SpecLine.state: idle → generating → done', () => {
  const el = mk('<h2>About</h2>');
  const l = new SpecLine(el, SCRIPTS['about']);
  expect(l.state).toBe('idle');
  void l.play();
  expect(l.state).toBe('generating');
  l.complete();
  expect(l.state).toBe('done');
});
test('css: a completed spec line is selectable where it is seen; its HUD values go dim', () => {
  expect(specCss).toMatch(/\.spec-line\.is-complete\s+\.spec-layer\s*\{[^}]*user-select:\s*text[^}]*pointer-events:\s*auto/);
  expect(specCss).toMatch(/\.spec-line\.is-complete\s+\.sr-text\s*\{[^}]*user-select:\s*none/);
  // Final review #7: accent is for active HUD values only.
  expect(specCss).toMatch(/\.spec-line\.is-complete\s+\.spec-hud\s+\.hud-v\s*\{[^}]*color:\s*var\(--dim/);
});
