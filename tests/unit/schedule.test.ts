import { expect, test } from 'vitest';
import { createRng } from '../../site/src/core/rng.ts';
import { planPasses } from '../../site/src/decode/schedule.ts';
import { passDurationMs, T, type DecodeMode } from '../../site/src/decode/timing.ts';
import { makeCandidates, makeRejectedDraft } from '../../site/src/decode/candidates.ts';

const POOL = ['student', ' model', ' teacher', ' data', ' loss', ' the', ' a'];

test('passes cover every token exactly once', () => {
  const ps = planPasses(137, createRng(1), 'full');
  expect(ps.reduce((a, p) => a + p.count, 0)).toBe(137);
  ps.forEach((p, i) => i && expect(p.start).toBe(ps[i - 1].start + ps[i - 1].count));
});
test('about 70% of full passes accept k', () => {
  const ps = planPasses(4000, createRng(2), 'full');
  const share = ps.filter(p => p.count === 4).length / ps.length;
  expect(share).toBeGreaterThan(0.6); expect(share).toBeLessThan(0.8);
});
test('rejected iff short and not the final remainder', () => {
  planPasses(500, createRng(3), 'full').forEach((p, i, a) =>
    expect(p.rejected).toBe(p.count < 4 && i < a.length - 1));
});
test('a 40-token paragraph takes 2.0â€“3.2 s in full mode and < 1 s fast', () => {
  const sum = (m: DecodeMode) => planPasses(40, createRng(4), m).reduce((a, p) => a + passDurationMs(p, m), 0);
  expect(sum('full')).toBeGreaterThan(2000); expect(sum('full')).toBeLessThan(3200);
  expect(sum('fast')).toBeLessThan(1000);
});
test('40-token paragraphs average ~2.5–3 s in full mode across seeds', () => {
  const ds = Array.from({ length: 300 }, (_, i) =>
    planPasses(40, createRng(i + 1), 'full').reduce((a, p) => a + passDurationMs(p, 'full'), 0));
  const mean = ds.reduce((a, b) => a + b, 0) / ds.length;
  expect(mean).toBeGreaterThan(2400); expect(mean).toBeLessThan(3000);
});
test('fast mode chunks by fastChunk and never rejects', () => {
  const ps = planPasses(20, createRng(1), 'fast');
  expect(ps.map(p => p.count)).toEqual([4, 4, 4, 4, 4]);
  expect(T.fastChunk).toBeLessThanOrEqual(4);
  expect(ps.some(p => p.rejected)).toBe(false);
});
test('candidates are a valid distribution with the winner first', () => {
  const c = makeCandidates(' student', createRng(5), POOL);
  expect(c[0].token).toBe(' student'); expect(c).toHaveLength(5);
  expect(c[0].p).toBeGreaterThanOrEqual(0.45); expect(c[0].p).toBeLessThanOrEqual(0.85);
  expect(Math.abs(c.reduce((a, x) => a + x.p, 0) - 1)).toBeLessThan(1e-9);
  expect(new Set(c.map(x => x.token)).size).toBe(5);
});
test('candidates hold across seeds, tiny pools and winners in the pool', () => {
  for (let s = 1; s <= 200; s++) {
    for (const pool of [POOL, [], ['x']]) {
      const c = makeCandidates('student', createRng(s), pool);
      expect(c).toHaveLength(5);
      expect(c[0].p).toBeGreaterThanOrEqual(0.45); expect(c[0].p).toBeLessThanOrEqual(0.85);
      for (let i = 2; i < 5; i++) expect(c[i].p).toBeLessThanOrEqual(c[i - 1].p);
      expect(c[1].p).toBeLessThanOrEqual(c[0].p);
      expect(Math.abs(c.reduce((a, x) => a + x.p, 0) - 1)).toBeLessThan(1e-9);
      expect(new Set(c.map(x => x.token.trim())).size).toBe(5);
    }
  }
});
test('rejected draft differs from winner and keeps leading-space convention', () => {
  for (let s = 1; s <= 100; s++) {
    const a = makeRejectedDraft(' student', createRng(s), POOL);
    expect(a.trim()).not.toBe('student'); expect(a.startsWith(' ')).toBe(true);
    const b = makeRejectedDraft('student', createRng(s), POOL);
    expect(b.trim()).not.toBe('student'); expect(b.startsWith(' ')).toBe(false);
    expect(makeRejectedDraft(' the', createRng(s), [' the']).trim()).not.toBe('the');
  }
});
test('same seed gives same plan', () => {
  expect(planPasses(60, createRng(9), 'full')).toEqual(planPasses(60, createRng(9), 'full'));
});
test('canReject vetoes a rejection without changing the pass plan', () => {
  const free = planPasses(500, createRng(3), 'full');
  const vetoed = planPasses(500, createRng(3), 'full', 4, (i) => i % 2 === 0);
  expect(vetoed.map((p) => [p.start, p.count])).toEqual(free.map((p) => [p.start, p.count]));
  vetoed.forEach((p, i) => expect(p.rejected).toBe(free[i].rejected && (p.start + p.count - 1) % 2 === 0));
});
