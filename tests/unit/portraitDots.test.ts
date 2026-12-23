import { expect, test } from 'vitest';
import { cellsOf, isStacked, placePortrait } from '../../site/src/intro/portraitDots.ts';

const clear = { top: 0, bottom: 400 };

test.each([[1440, 900], [1920, 1080], [900, 900], [844, 390]])('beside the text at %i×%i', (w, h) => {
  expect(isStacked(w, h)).toBe(false);
  const p = placePortrait(w, h, null);
  expect(p.fade(w * 0.42, h / 2)).toBe(0);
  expect(p.fade(w * 0.66, h / 2)).toBe(1);
  expect(p.y + p.height).toBeGreaterThanOrEqual(h);
  expect(p.width / p.height).toBeCloseTo(100 / 112);
});
test.each([[390, 844], [820, 1180]])('above the text at %i×%i', (w, h) => {
  expect(isStacked(w, h)).toBe(true);
  const p = placePortrait(w, h, clear);
  expect(p.x + p.width / 2).toBeCloseTo(w / 2);
  expect(p.fade(w / 2, clear.bottom)).toBe(0);
  expect(p.fade(w / 2, p.y + p.height * 0.55)).toBe(1); // the eyes
  expect(p.y + p.height * 0.75).toBeLessThan(clear.bottom); // the chin
});
test('below a top bar, the hair stays clear of it', () => {
  const p = placePortrait(390, 844, { top: 56, bottom: 400 });
  expect(p.y + p.height * 0.08).toBeGreaterThanOrEqual(56);
});
test('light dots are the dark dots inverted, inside the outline only', () => {
  // three 2×2 cells: bright, dark, outside
  const data = new Uint8ClampedArray(6 * 2 * 4);
  for (let y = 0; y < 2; y++)
    for (let x = 0; x < 4; x++) data.set(x < 2 ? [255, 255, 255, 255] : [0, 0, 0, 255], (y * 6 + x) * 4);
  const px = { width: 6, height: 2, data };
  const grid = { cols: 3, rows: 1, gap: 2 };
  expect([...cellsOf(px, grid, false)]).toEqual([1, 0, 0]);
  const light = cellsOf(px, grid, true);
  expect(light[0]).toBeCloseTo(0.05);
  expect(light[1]).toBe(1);
  expect(light[2]).toBe(0);
});
