import { expect, test } from 'vitest';
import dataUrl from '../../site/src/assets/label-lab.bin?inline';
import { createLab, GROUPS, parseLabData } from '../../site/src/lab/confidentLearning.ts';
import { REACH } from '../../site/src/lab/labelLab.ts';

const zipped = Uint8Array.from(atob(dataUrl.slice(dataUrl.indexOf(',') + 1)), (c) => c.charCodeAt(0));
async function gunzip(bytes: Uint8Array): Promise<Uint8Array> {
  const s = new DecompressionStream('gzip');
  const w = s.writable.getWriter();
  void w.write(bytes as Uint8Array<ArrayBuffer>);
  void w.close();
  const chunks: number[] = [];
  const r = s.readable.getReader();
  for (let c = await r.read(); !c.done; c = await r.read()) for (const b of c.value) chunks.push(b);
  return Uint8Array.from(chunks);
}
const data = parseLabData(await gunzip(zipped));
const run = createLab(data);

/** n_posts and n_cl_flagged for logistic regression, from the research repo's results. */
const PUBLISHED: Record<(typeof GROUPS)[number], [number, number]> = {
  Caucasian: [497, 187],
  Refugee: [848, 282],
  Homosexual: [1837, 573],
  Asian: [383, 117],
  Islam: [2111, 600],
  Women: [1534, 414],
  Arab: [753, 170],
  African: [3166, 684],
  Hispanic: [357, 75],
  Jewish: [1925, 356],
};

test('the shipped data and algorithm give exactly the published count for every group', () => {
  const r = run(0);
  expect(r.posts).toBe(19229);
  expect(Object.fromEntries(GROUPS.map((g, i) => [g, [r.groups[i].posts, r.groups[i].flagged]]))).toEqual(PUBLISHED);
});
test('runs do not affect each other: back at 0 the published result returns', () => {
  const before = run(0);
  run(0.15);
  run(-0.15);
  expect(run(0)).toEqual(before);
});
test('what the page says holds at every setting: same highest and lowest group, and the bars fit', () => {
  for (let v = -REACH; v <= REACH; v++) {
    const shares = run(v / 100).groups.map((g) => g.flagged / g.posts);
    expect(GROUPS[shares.indexOf(Math.max(...shares))]).toBe('Caucasian');
    expect(GROUPS[shares.indexOf(Math.min(...shares))]).toBe('Jewish');
    expect(Math.max(...shares)).toBeLessThan(0.5); // a full track is 50%
  }
});
test('the surer the model must be, the fewer posts are flagged', () => {
  const total = Array.from({ length: 2 * REACH + 1 }, (_, i) => run((i - REACH) / 100).flagged);
  expect(total).toEqual([...total].sort((a, b) => b - a));
});
test('a threshold nobody reaches flags nothing instead of breaking', () => {
  expect(run(5).flagged).toBe(0);
});
test('data of the wrong size is refused', () => {
  expect(() => parseLabData(new Uint8Array(7))).toThrow(/length/);
  expect(() => parseLabData(new Uint8Array(0))).toThrow(/length/);
});
