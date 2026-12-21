import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { playOpening, type Dots } from '../../site/src/intro/opening.ts';
import { planLetters } from '../../site/src/intro/letters.ts';
import { createRng } from '../../site/src/core/rng.ts';
import { resetSkipForTests, triggerSkip } from '../../site/src/core/skip.ts';
import type { OpeningMode } from '../../site/src/intro/mode.ts';

beforeEach(() => {
  vi.useFakeTimers();
  resetSkipForTests();
  document.documentElement.className = 'opening-pending';
});
afterEach(() => vi.useRealTimers());

function setup(mode: OpeningMode, noGl = false) {
  let sample: (i: number) => void = () => {};
  const name = {
    letters: planLetters('Charlie Qiu', createRng(1)),
    play: vi.fn(() => Promise.resolve()),
    complete: vi.fn(),
    onSample: (cb: (i: number) => void) => { sample = cb; },
  };
  const dots = { draw: vi.fn(), resolveLetter: vi.fn(), destroy: vi.fn() } satisfies Dots;
  let lose: () => void = () => {};
  const makeDots = vi.fn((onLost: () => void) => { lose = onLost; return noGl ? null : dots; });
  const o = playOpening({ mode, name, makeDots });
  let hero = false;
  void o.heroCue.then(() => (hero = true));
  return { o, name, dots, makeDots, hero: () => hero, sample: (i: number) => sample(i), lose: () => lose() };
}
const go = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const html = document.documentElement.classList;

test('none: the finished name and the hero at once, no dots', async () => {
  const t = setup('none');
  await go(0);
  expect(t.name.complete).toHaveBeenCalled();
  expect(t.makeDots).not.toHaveBeenCalled();
  expect(t.hero()).toBe(true);
  expect(html.contains('opening-pending')).toBe(false);
});
test.each([['name', false], ['full', true]] as [OpeningMode, boolean][])(
  '%s (WebGL missing: %s) starts with the letters', async (mode, noGl) => {
    const t = setup(mode, noGl);
    expect(t.name.play).toHaveBeenCalledTimes(1);
    await go(334);
    expect(t.hero()).toBe(false);
    await go(1);
    expect(t.hero()).toBe(true);
    expect(html.contains('intro-on')).toBe(false);
  });
test('full: dots, then letters at 2050 ms, hero at 2385 ms, dots gone after the last letter', async () => {
  const t = setup('full');
  expect(html.contains('intro-on')).toBe(true);
  await go(2049);
  expect(t.dots.draw).toHaveBeenCalled();
  expect(t.name.play).not.toHaveBeenCalled();
  await go(1);
  expect(t.name.play).toHaveBeenCalledTimes(1);
  t.sample(3);
  expect(t.dots.resolveLetter).toHaveBeenCalledWith(3, expect.any(Number));
  await go(334);
  expect(t.hero()).toBe(false);
  await go(1);
  expect(t.hero()).toBe(true);
  expect(t.dots.destroy).not.toHaveBeenCalled();
  await go(900);
  expect(t.dots.destroy).toHaveBeenCalledTimes(1);
  expect(html.contains('intro-on')).toBe(false);
});
test('losing the WebGL context goes straight to the letters', async () => {
  const t = setup('full');
  await go(500);
  t.lose();
  expect(t.dots.destroy).toHaveBeenCalled();
  expect(t.name.play).toHaveBeenCalledTimes(1);
  await go(335);
  expect(t.hero()).toBe(true);
  await go(5000);
  expect(t.name.play).toHaveBeenCalledTimes(1);
});
const hide = () => {
  Object.defineProperty(document, 'hidden', { value: true, configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
  Object.defineProperty(document, 'hidden', { value: false, configurable: true });
};
const inputs: [string, () => void][] = [
  ...['wheel', 'touchstart', 'pointerdown', 'keydown', 'scroll', 'resize'].map(
    (n): [string, () => void] => [n, () => window.dispatchEvent(new Event(n))]),
  ['tab hidden', hide],
  ['skip', () => triggerSkip()],
];
test.each(inputs)('%s finishes the whole opening at once', async (_n, fire) => {
  const t = setup('full');
  await go(500);
  fire();
  await go(0);
  expect(t.name.complete).toHaveBeenCalledTimes(1);
  expect(t.dots.destroy).toHaveBeenCalledTimes(1);
  expect(t.hero()).toBe(true);
  expect(html.contains('intro-on')).toBe(false);
  fire();
  t.o.finish();
  await go(5000);
  expect(t.name.complete).toHaveBeenCalledTimes(1);
  expect(t.name.play).not.toHaveBeenCalled();
});
test('dots that throw while being set up fall back to the letters', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const name = { letters: planLetters('Charlie Qiu', createRng(1)), play: vi.fn(() => Promise.resolve()), complete: vi.fn(), onSample: vi.fn() };
  const o = playOpening({ mode: 'full', name, makeDots: () => { throw new Error('no canvas for you'); } });
  let hero = false;
  void o.heroCue.then(() => (hero = true));
  expect(name.play).toHaveBeenCalledTimes(1);
  await go(335);
  expect(hero).toBe(true);
});
test('slow dot setup does not eat the start of the denoise', () => {
  const draw = vi.fn();
  const name = { letters: [], play: vi.fn(() => Promise.resolve()), complete: vi.fn(), onSample: vi.fn() };
  const o = playOpening({
    mode: 'full',
    name,
    makeDots: () => { vi.advanceTimersByTime(300); return { draw, resolveLetter: vi.fn(), destroy: vi.fn() }; },
  });
  expect(draw.mock.calls[0][0]).toBeLessThan(20);
  o.finish();
});
