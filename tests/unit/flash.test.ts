import { expect, test } from 'vitest';
import { FADE_MS, SWEEP_MS, flashTimes, layerGlow } from '../../site/src/net/flash.ts';

const LAYERS = [0, 1, 2, 3];

test('a flash sweeps through every set of weights in order, then the whole net is lit at once', () => {
  expect(LAYERS.map((l) => layerGlow(0, l) > 0)).toEqual([true, false, false, false]);
  expect(LAYERS.map((l) => layerGlow(SWEEP_MS * 0.6, l) > 0)).toEqual([true, true, true, false]);
  expect(LAYERS.map((l) => layerGlow(SWEEP_MS, l))).toEqual([1, 1, 1, 1]);
});
test('all layers fade together, so it never ends on only the last ones', () => {
  for (const age of [SWEEP_MS + FADE_MS * 0.3, SWEEP_MS + FADE_MS * 0.8]) {
    const g = LAYERS.map((l) => layerGlow(age, l));
    expect(new Set(g).size).toBe(1);
    expect(g[0]).toBeGreaterThan(0);
  }
  expect(LAYERS.map((l) => layerGlow(SWEEP_MS + FADE_MS, l))).toEqual([0, 0, 0, 0]);
  expect(layerGlow(-5, 0)).toBe(0);
});
test('one flash per token, spread evenly over the pass so none waits for the next pass', () => {
  expect(flashTimes(1000, 4, 180)).toEqual([1000, 1045, 1090, 1135]);
  expect(flashTimes(1000, 1, 180)).toEqual([1000]);
});
