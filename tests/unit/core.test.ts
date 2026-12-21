import { beforeEach, afterEach, expect, test, vi } from 'vitest';
import { createRng } from '../../site/src/core/rng.ts';
import { prefersReducedMotion } from '../../site/src/core/motion.ts';
import { onSkip, triggerSkip, isSkipped, resetSkipForTests } from '../../site/src/core/skip.ts';

beforeEach(() => resetSkipForTests());
afterEach(() => vi.unstubAllGlobals());

test('same seed gives the same first 5 values', () => {
  const a = createRng(42);
  const b = createRng(42);
  const va = Array.from({ length: 5 }, () => a());
  const vb = Array.from({ length: 5 }, () => b());
  expect(va).toEqual(vb);
  expect(createRng(43)()).not.toBe(va[0]);
});

test('values are in [0,1)', () => {
  const r = createRng(7);
  for (let i = 0; i < 1000; i++) {
    const v = r();
    expect(v).toBeGreaterThanOrEqual(0);
    expect(v).toBeLessThan(1);
  }
});

test('triggerSkip calls each subscriber once even if called twice', () => {
  const cb = vi.fn();
  onSkip(cb);
  triggerSkip();
  triggerSkip();
  expect(cb).toHaveBeenCalledTimes(1);
  expect(isSkipped()).toBe(true);
});

test('a subscriber added after skip is called immediately', () => {
  triggerSkip();
  const cb = vi.fn();
  onSkip(cb);
  expect(cb).toHaveBeenCalledTimes(1);
});

test('unsubscribe works', () => {
  const cb = vi.fn();
  const off = onSkip(cb);
  off();
  triggerSkip();
  expect(cb).not.toHaveBeenCalled();
});

test('resetSkipForTests clears state and subscribers', () => {
  const cb = vi.fn();
  onSkip(cb);
  triggerSkip();
  resetSkipForTests();
  expect(isSkipped()).toBe(false);
  triggerSkip();
  expect(cb).toHaveBeenCalledTimes(1);
});

test('prefersReducedMotion reflects stubbed matchMedia', () => {
  const mm = vi.fn((q: string) => ({ matches: true, media: q }));
  vi.stubGlobal('matchMedia', mm);
  expect(prefersReducedMotion()).toBe(true);
  expect(mm).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)');
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  expect(prefersReducedMotion()).toBe(false);
});

test('prefersReducedMotion is false when matchMedia is unavailable', () => {
  vi.stubGlobal('matchMedia', undefined);
  expect(prefersReducedMotion()).toBe(false);
});

test('a throwing subscriber does not stop the others; error is surfaced', () => {
  const err = vi.spyOn(console, 'error').mockImplementation(() => {});
  const a = vi.fn();
  const c = vi.fn();
  onSkip(a);
  onSkip(() => {
    throw new Error('boom');
  });
  onSkip(c);
  expect(() => triggerSkip()).toThrow('boom');
  expect(a).toHaveBeenCalledTimes(1);
  expect(c).toHaveBeenCalledTimes(1);
  expect(isSkipped()).toBe(true);
  err.mockRestore();
});
