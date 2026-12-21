import { expect, test } from 'vitest';
import { createRng } from '../../site/src/core/rng.ts';
import { attend, headsFor, isAbove } from '../../site/src/attention/attend.ts';

const toks = ['I', ' build', ' models', ' that', ' learn', ' fast', ' and', ' well'];

test('head 0 attends to the previous token', () => {
  expect(attend(0, 5, toks, createRng(1))[0].j).toBe(4);
});
test('head 1 is the sink at token 0', () => {
  expect(attend(1, 5, toks, createRng(1))[0].j).toBe(0);
});
test('head 2 finds the nearest earlier repeat, else previous token', () => {
  expect(attend(2, 3, ['the', ' cat', ' saw', ' the'], createRng(1))[0].j).toBe(0);
  expect(attend(2, 3, ['a', ' cat', ' saw', ' dog'], createRng(1))[0].j).toBe(2);
});
test('head 3 finds the nearest earlier punctuation, else 0', () => {
  expect(attend(3, 3, ['Hi', '.', ' I', ' am'], createRng(1))[0].j).toBe(1);
  expect(attend(3, 3, ['Hi', ' I', ' am', ' ok'], createRng(1))[0].j).toBe(0);
});
test('head 4 looks two back, clamped at 0', () => {
  expect(attend(4, 5, toks, createRng(1))[0].j).toBe(3);
  expect(attend(4, 1, toks, createRng(1))[0].j).toBe(0);
});
test('every head at t=0 returns the self-sink', () => {
  for (let h = 0; h < 8; h++) expect(attend(h, 0, toks, createRng(1))).toEqual([{ j: 0, w: 1 }]);
});
test('all entries are earlier tokens with valid weights', () => {
  for (let s = 1; s <= 50; s++) for (let h = 0; h < 8; h++) for (let t = 1; t < toks.length; t++) {
    const r = attend(h, t, toks, createRng(s));
    expect(r.length).toBeGreaterThanOrEqual(1); expect(r.length).toBeLessThanOrEqual(2);
    r.forEach(e => expect(e.j).toBeLessThan(t));
    r.forEach(e => expect(e.j).toBeGreaterThanOrEqual(0));
    expect(r[0].w).toBeGreaterThanOrEqual(0.55); expect(r[0].w).toBeLessThanOrEqual(0.85);
    if (r[1]) {
      expect(r[1].w).toBeGreaterThanOrEqual(0.1); expect(r[1].w).toBeLessThanOrEqual(0.3);
      expect(r[1].j).not.toBe(r[0].j);
    }
  }
});
test('headsFor and isAbove', () => {
  expect(headsFor(1440)).toHaveLength(8);
  expect(headsFor(820)).toHaveLength(8);
  expect(headsFor(390)).toEqual([0, 1, 4, 5]);
  expect(isAbove(3)).toBe(true); expect(isAbove(4)).toBe(false);
});
