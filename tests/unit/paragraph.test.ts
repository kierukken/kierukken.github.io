import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { DecodeParagraph, type PassEvent } from '../../site/src/decode/paragraph.ts';
import { planPasses } from '../../site/src/decode/schedule.ts';
import { createRng } from '../../site/src/core/rng.ts';
import decodeCss from '../../site/src/styles/decode.css?raw';
import baseCss from '../../site/src/styles/base.css?raw';

const TOKS = ['I', ' distilled', ' a', ' 7', 'B', ' teacher', ' into', ' a', ' 125', 'M', ' student', '.'];
const text = TOKS.join('');
const layer = (el: HTMLElement) => el.querySelector('.decode-layer')!;

function make(tokens: string[]): HTMLElement {
  const p = document.createElement('p');
  p.dataset.tokens = JSON.stringify(tokens);
  p.textContent = '\n   ' + tokens.join('').replace(/ /g, '\n   ') + '\n';
  document.body.append(p);
  return p;
}
/** Same rule DecodeParagraph uses: a draft is only struck right before a word-initial token. */
const wordInitial = (toks: string[]) => (i: number) => /^\s/.test(toks[i]);
function findSeedWithRejection(toks: string[]): number {
  for (let s = 0; s < 1000; s++) {
    if (planPasses(toks.length, createRng(s), 'full', 4, wordInitial(toks)).some((p) => p.rejected)) return s;
  }
  throw new Error('no seed');
}

beforeEach(() => { vi.useFakeTimers(); document.body.innerHTML = ''; });
afterEach(() => { vi.useRealTimers(); });

test('full decode ends with exact text and no leftovers', async () => {
  const p = new DecodeParagraph(make(TOKS), { seed: 7 });
  const done = p.generate('full'); await vi.runAllTimersAsync(); await done;
  expect(layer(p.el).textContent).toBe(text);
  expect(p.el.querySelectorAll('.tok-rej')).toHaveLength(0);
  expect(p.state).toBe('done');
});
test('full decode with a rejection ends exact', async () => {
  const p = new DecodeParagraph(make(TOKS), { seed: findSeedWithRejection(TOKS) });
  const seen: boolean[] = []; p.onPass((e) => seen.push(e.rejected));
  const d = p.generate('full'); await vi.runAllTimersAsync(); await d;
  expect(seen.some(Boolean)).toBe(true);
  expect(layer(p.el).textContent).toBe(text);
  expect(p.el.querySelectorAll('.tok-rej')).toHaveLength(0);
});
test('screen readers always get the full text', () => {
  const p = new DecodeParagraph(make(TOKS));
  expect(p.el.querySelector('.sr-text')!.textContent).toBe(text);
  expect(layer(p.el).getAttribute('aria-hidden')).toBe('true');
});
test('an invisible sizer reserves the final layout so decoding never shifts the page', () => {
  const p = new DecodeParagraph(make(TOKS));
  const sizer = p.el.querySelector('.decode-sizer')!;
  expect(sizer.textContent).toBe(text);
  expect(sizer.getAttribute('aria-hidden')).toBe('true');
  expect(p.el.classList.contains('decode-para')).toBe(true);
  expect(decodeCss).toMatch(/\.decode-sizer\s*\{[^}]*visibility:\s*hidden/);
});
test('complete() during a lingering rejection leaves no struck word', async () => {
  const p = new DecodeParagraph(make(TOKS), { seed: findSeedWithRejection(TOKS) });
  p.generate('full');
  while (!p.el.querySelector('.tok-rej')) await vi.advanceTimersToNextTimerAsync();
  p.complete();
  expect(layer(p.el).textContent).toBe(text);
  expect(p.el.querySelectorAll('.tok-rej')).toHaveLength(0);
});
test('fast mode writes the exact text with no rejections', async () => {
  const p = new DecodeParagraph(make(TOKS), { seed: 3 });
  const seen: boolean[] = []; p.onPass((e) => seen.push(e.rejected));
  const d = p.generate('fast'); await vi.runAllTimersAsync(); await d;
  expect(layer(p.el).textContent).toBe(text);
  expect(seen.length).toBeGreaterThan(0);
  expect(seen.every((r) => !r)).toBe(true);
});
test('one pass event per pass, indices contiguous', async () => {
  const p = new DecodeParagraph(make(TOKS), { seed: 9 });
  const ev: PassEvent[] = []; p.onPass((e) => ev.push(e));
  const d = p.generate('full'); await vi.runAllTimersAsync(); await d;
  expect(ev.flatMap((e) => e.indices)).toEqual(TOKS.map((_, i) => i));
  for (const e of ev) {
    expect(e.last).toBe(e.indices[e.indices.length - 1]);
    expect(e.candidates[0].token).toBe(TOKS[e.last]);
  }
});
test('hurry() mid-generation still ends exact, in order', async () => {
  const p = new DecodeParagraph(make(TOKS), { seed: findSeedWithRejection(TOKS) });
  const ev: PassEvent[] = []; p.onPass((e) => ev.push(e));
  const d = p.generate('full');
  await vi.advanceTimersByTimeAsync(150);
  p.hurry();
  await vi.runAllTimersAsync(); await d;
  expect(layer(p.el).textContent).toBe(text);
  expect(ev.flatMap((e) => e.indices)).toEqual(TOKS.map((_, i) => i));
  expect(p.el.querySelectorAll('.tok-rej')).toHaveLength(0);
});
test('complete() mid-generation resolves generate() and stays exact', async () => {
  const p = new DecodeParagraph(make(TOKS), { seed: 1 });
  const d = p.generate('full');
  await vi.advanceTimersByTimeAsync(100);
  p.complete();
  await d;
  await vi.runAllTimersAsync();
  expect(layer(p.el).textContent).toBe(text);
  expect(p.state).toBe('done');
  expect(p.tokenEl(0)).not.toBeNull();
});
test('falls back to splitting normalized text without data-tokens', () => {
  const el = document.createElement('p');
  el.textContent = '  hello\n   brave   new world ';
  const p = new DecodeParagraph(el);
  expect(p.tokens.join('')).toBe('hello brave new world');
  expect(el.querySelector('.sr-text')!.textContent).toBe('hello brave new world');
});

function seedRejectedBeforeLast(toks: string[]): number {
  for (let s = 0; s < 5000; s++) {
    const ps = planPasses(toks.length, createRng(s), 'full', 4, wordInitial(toks));
    if (ps.length >= 2 && ps[ps.length - 2].rejected) return s;
  }
  throw new Error('no seed');
}
const LONG = Array.from({ length: 24 }, (_, i) => (i === 0 ? 'word' : ` word${i}`));

test('text is exact at the moment generate() resolves (second-to-last pass rejected)', async () => {
  const p = new DecodeParagraph(make(LONG), { seed: seedRejectedBeforeLast(LONG) });
  let exactAtResolve: string | null = null;
  let rejAtResolve = -1;
  const d = p.generate('full').then(() => {
    exactAtResolve = layer(p.el).textContent;
    rejAtResolve = p.el.querySelectorAll('.tok-rej').length;
  });
  await vi.runAllTimersAsync(); await d;
  expect(exactAtResolve).toBe(LONG.join(''));
  expect(rejAtResolve).toBe(0);
  expect(p.state).toBe('done');
});
test('state is not done while a struck draft lingers', async () => {
  const p = new DecodeParagraph(make(LONG), { seed: seedRejectedBeforeLast(LONG) });
  p.generate('full');
  while (p.state === 'generating' && !p.el.querySelector('.tok-rej.is-struck')) await vi.advanceTimersToNextTimerAsync();
  while (p.el.querySelector('.tok-rej')) {
    expect(p.state).toBe('generating');
    await vi.advanceTimersToNextTimerAsync();
  }
  await vi.advanceTimersByTimeAsync(0);
});
test('hurry() mid-rejection: exact text when generate() resolves', async () => {
  const p = new DecodeParagraph(make(LONG), { seed: seedRejectedBeforeLast(LONG) });
  let at: string | null = null;
  const d = p.generate('full').then(() => { at = layer(p.el).textContent; });
  while (!p.el.querySelector('.tok-rej')) await vi.advanceTimersToNextTimerAsync();
  p.hurry();
  await vi.runAllTimersAsync(); await d;
  expect(at).toBe(LONG.join(''));
  expect(p.el.querySelectorAll('.tok-rej')).toHaveLength(0);
});
test('complete() renders instantly (no blur-in)', () => {
  const p = new DecodeParagraph(make(TOKS));
  p.complete();
  const toks = layer(p.el).querySelectorAll('.tok');
  expect(toks).toHaveLength(TOKS.length);
  expect([...toks].every((t) => t.classList.contains('is-instant'))).toBe(true);
});
test('css: decode layer is not selectable, sr-text is (jsdom cannot compute; checks source)', () => {
  expect(decodeCss).toMatch(/\.decode-layer\s*\{[^}]*user-select:\s*none/);
  expect(baseCss).toMatch(/\.sr-text\s*\{[^}]*user-select:\s*text/);
});

// Final review #1: the net panel prints `accepted ${count}/4`, so no pass may carry more than k tokens.
test('every PassEvent carries at most k tokens and its mode: full, fast and after hurry()', async () => {
  const runs: { mode: 'full' | 'fast' | 'hurry'; ev: PassEvent[] }[] = [];
  for (const mode of ['full', 'fast', 'hurry'] as const) {
    document.body.innerHTML = '';
    const p = new DecodeParagraph(make(LONG), { seed: 5 });
    const ev: PassEvent[] = []; p.onPass((e) => ev.push(e));
    const d = p.generate(mode === 'fast' ? 'fast' : 'full');
    if (mode === 'hurry') { await vi.advanceTimersByTimeAsync(150); p.hurry(); }
    await vi.runAllTimersAsync(); await d;
    runs.push({ mode, ev });
  }
  for (const { mode, ev } of runs) {
    expect(ev.flatMap((e) => e.indices)).toEqual(LONG.map((_, i) => i));
    for (const e of ev) {
      expect(e.count).toBeLessThanOrEqual(e.k);
      expect(e.indices).toHaveLength(e.count);
      if (mode === 'full') expect(e.mode).toBe('full');
      if (mode === 'fast') expect(e.mode).toBe('fast');
    }
    if (mode === 'hurry') {
      expect(ev[0].mode).toBe('full');
      expect(ev[ev.length - 1].mode).toBe('fast');
    }
  }
});

// Final review #9: a struck draft must never be spliced into a word ("L~~125~~ately", "7~~the~~B").
test('across seeds, a struck draft only ever precedes a word-initial token (leading space)', async () => {
  let rejections = 0;
  for (let seed = 0; seed < 60; seed++) {
    document.body.innerHTML = '';
    const p = new DecodeParagraph(make(TOKS), { seed });
    const added: Element[] = [];
    const mo = new MutationObserver((recs) => recs.forEach((r) => r.addedNodes.forEach((n) => n instanceof Element && added.push(n))));
    mo.observe(layer(p.el), { childList: true });
    const d = p.generate('full'); await vi.runAllTimersAsync(); await d;
    mo.disconnect();
    added.forEach((n, i) => {
      if (!n.classList.contains('tok-rej')) return;
      rejections++;
      const winner = added.slice(i + 1).find((m) => m.classList.contains('tok'))!;
      expect(winner.textContent).toMatch(/^\s/);
    });
    expect(layer(p.el).textContent).toBe(text);
  }
  expect(rejections).toBeGreaterThan(0);
});

// Final review #2: finished text is selectable where it is seen; the hidden copy steps aside.
test('is-final marks a finished paragraph and is dropped while generating', async () => {
  const p = new DecodeParagraph(make(TOKS), { seed: 7 });
  const fin = () => p.el.classList.contains('is-final');
  expect(fin()).toBe(false);
  const d = p.generate('full');
  expect(fin()).toBe(false);
  await vi.runAllTimersAsync(); await d;
  expect(fin()).toBe(true);
  const f = p.generate('fast');
  expect(fin()).toBe(false);
  await vi.runAllTimersAsync(); await f;
  expect(fin()).toBe(true);
  p.complete();
  expect(fin()).toBe(true);
});
test('css: a finished layer is selectable and its sr-text is not (no double copy)', () => {
  expect(decodeCss).toMatch(/\.decode-para\.is-final\s+\.decode-layer\s*\{[^}]*user-select:\s*text/);
  expect(decodeCss).toMatch(/\.decode-para\.is-final\s+\.sr-text\s*\{[^}]*user-select:\s*none/);
});
test('progress runs from 0 to 1 as the text is written', async () => {
  const p = new DecodeParagraph(make(TOKS), { seed: 7 });
  expect(p.progress).toBe(0);
  const d = p.generate('full');
  const seen: number[] = [];
  while (p.state === 'generating') {
    await vi.advanceTimersToNextTimerAsync();
    seen.push(p.progress);
  }
  await d;
  expect(seen).toEqual([...seen].sort((a, b) => a - b));
  expect(seen.some((x) => x > 0.3 && x < 0.7)).toBe(true);
  expect(p.progress).toBe(1);
});
