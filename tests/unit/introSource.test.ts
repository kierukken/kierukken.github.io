import { expect, test } from 'vitest';
import { introLayout, letterOf, makeGrid, sampleTargets, usableHeight } from '../../site/src/intro/source.ts';

test('targets are the mean coverage of each cell', () => {
  const data = new Uint8ClampedArray(12 * 6 * 4); // left cell opaque, right cell half covered
  for (let y = 0; y < 6; y++) for (let x = 0; x < 9; x++) data[(y * 12 + x) * 4 + 3] = 255;
  expect([...sampleTargets({ width: 12, height: 6, data }, { cols: 2, rows: 1, gap: 6 })]).toEqual([1, 0.5]);
});
test('grid is finer on phones', () => {
  expect(makeGrid(1440, 900)).toEqual({ cols: 288, rows: 180, gap: 5 });
  expect(makeGrid(390, 844).gap).toBe(4);
});
test('dots know their letter', () => {
  expect([...letterOf({ cols: 2, rows: 1, gap: 6 }, [{ left: 0, right: 6, top: 0, bottom: 6 }])]).toEqual([0, -1]);
});
test.each([[1440, 900, 555, 126], [390, 844, 260, 59], [844, 390, 380, 80], [320, 568, 260, 59]])(
  'portrait sits above the name, both on screen, at %i×%i', (w, h, nameW, nameH) => {
    const l = introLayout(w, h, nameW, nameH);
    const portraitBottom = l.portrait.y + l.portrait.height;
    expect(l.portrait.x).toBeGreaterThanOrEqual(0);
    expect(l.portrait.y).toBeGreaterThanOrEqual(0);
    expect(l.name.y).toBeGreaterThanOrEqual(portraitBottom);
    expect(l.name.y + nameH).toBeLessThanOrEqual(h);
    expect(l.portrait.x + l.portrait.width / 2).toBeCloseTo(w / 2);
    expect(l.name.x + nameW / 2).toBeCloseTo(w / 2);
  });
test.each([[667, 375, 330, 74], [390, 844, 260, 59], [1440, 900, 555, 126]])(
  'the name clears the phone bars at %i×%i', (w, h, nameW, nameH) => {
    const usable = usableHeight(w, h);
    expect(usable).toBe(w < 820 ? h - 76 : h);
    expect(introLayout(w, usable, nameW, nameH).name.y + nameH).toBeLessThanOrEqual(usable);
  });
