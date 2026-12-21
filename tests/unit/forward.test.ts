import { expect, test } from 'vitest';
import { createRng } from '../../site/src/core/rng.ts';
import { SIZES, forward, layoutNodes, makeWeights } from '../../site/src/net/forward.ts';

test('forward returns 4 layers sized 6/9/9/9 with values in [0,1]', () => {
  const W = makeWeights(createRng(1));
  const input = [0.1, 0.9, 0.4, 0.7, 0.2, 0.5];
  const acts = forward(W, input);
  expect(acts.map((a) => a.length)).toEqual([6, 9, 9, 9]);
  for (const a of acts) for (const v of a) expect(v >= 0 && v <= 1).toBe(true);
});

test('each hidden layer max is 1 or the layer is all zeros', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const rng = createRng(seed);
    const W = makeWeights(rng);
    const acts = forward(W, Array.from({ length: 6 }, () => rng()));
    for (const a of acts.slice(1)) {
      const max = Math.max(...a);
      expect(max === 1 || a.every((v) => v === 0)).toBe(true);
    }
  }
  const W = makeWeights(createRng(2));
  const acts = forward(W, [0, 0, 0, 0, 0, 0]);
  for (const a of acts.slice(1)) expect(a.every((v) => v === 0)).toBe(true);
});

test('makeWeights is deterministic, shaped, within [-1,1] with ~30% large', () => {
  const a = makeWeights(createRng(1));
  expect(a).toEqual(makeWeights(createRng(1)));
  expect(a.map((m) => [m.length, m[0].length])).toEqual([[6, 9], [9, 9], [9, 9], [9, 5]]);
  const all = a.flat(2);
  expect(all.every((v) => Math.abs(v) <= 1)).toBe(true);
  const large = all.filter((v) => Math.abs(v) >= 0.6).length / all.length;
  expect(large).toBeGreaterThan(0.15);
  expect(large).toBeLessThan(0.45);
});

test('layoutNodes places columns and rows', () => {
  const L = layoutNodes(SIZES, 400, 250);
  expect(L.map((c) => c.length)).toEqual([6, 9, 9, 9, 5]);
  expect(L[0][0][0]).toBe(34);
  expect(L[4][0][0]).toBe(282);
  expect(L[0][0][1]).toBe(18);
  expect(L[1][8][1]).toBe(226);
});
