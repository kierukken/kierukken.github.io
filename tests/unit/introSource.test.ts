import { expect, test } from 'vitest';
import { letterOf, makeGrid, sampleTargets } from '../../site/src/intro/source.ts';

test('targets are the mean coverage of each cell', () => {
  const data = new Uint8ClampedArray(12 * 6 * 4); // left cell opaque, right cell half covered
  for (let y = 0; y < 6; y++) for (let x = 0; x < 9; x++) data[(y * 12 + x) * 4 + 3] = 255;
  expect([...sampleTargets({ width: 12, height: 6, data }, { cols: 2, rows: 1, gap: 6 })]).toEqual([1, 0.5]);
});
test('grid is finer on phones', () => {
  expect(makeGrid(1440, 900)).toEqual({ cols: 240, rows: 150, gap: 6 });
  expect(makeGrid(390, 844).gap).toBe(4);
});
test('dots know their letter', () => {
  expect([...letterOf({ cols: 2, rows: 1, gap: 6 }, [{ left: 0, right: 6, top: 0, bottom: 6 }])]).toEqual([0, -1]);
});
