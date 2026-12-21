import { expect, test } from 'vitest';
import { alphaBar, dotValue, stepAt } from '../../site/src/intro/denoise.ts';

test('50 steps across the denoise, then it holds', () => {
  expect([-10, 0, 800, 1600, 9000].map(stepAt)).toEqual([0, 0, 25, 50, 50]);
});
test('starts as noise, ends exactly on the image, and only ever gets cleaner', () => {
  expect(alphaBar(0)).toBeLessThan(0.01);
  expect(alphaBar(50)).toBe(1);
  for (let s = 1; s <= 50; s++) expect(alphaBar(s)).toBeGreaterThan(alphaBar(s - 1));
  expect(dotValue(0.8, 0.1, 1)).toBeCloseTo(0.8);
  expect(dotValue(0, 1, 1)).toBe(0);
  expect(dotValue(1, 1, 0.5)).toBe(1);
});
