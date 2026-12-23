import { expect, test } from 'vitest';
import { createRng } from '../../site/src/core/rng.ts';
import { planLetters } from '../../site/src/intro/letters.ts';
import { OPENING, nameDurationMs } from '../../site/src/intro/timing.ts';
import { RESOLVE_MS } from '../../site/src/intro/opening.ts';

const plan = planLetters('Charlie Qiu', createRng(3));

test('samples the ten letters in order, skipping the space', () => {
  expect(plan.map((l) => l.char).join('')).toBe('CharlieQiu');
  expect(plan.map((l) => l.index)).toEqual([0, 1, 2, 3, 4, 5, 6, 8, 9, 10]);
  expect(plan.map((l) => l.at)).toEqual(Array.from({ length: 10 }, (_, i) => i * 45));
});
test('each letter flickers through other characters and locks on the argmax', () => {
  for (const l of plan) {
    expect(l.frames).toHaveLength(5);
    expect(l.frames.at(-1)).toBe(l.char);
    expect(l.frames.slice(0, -1)).not.toContain(l.char);
    expect(l.candidates).toHaveLength(3);
    expect(l.candidates[0].char).toBe(l.char);
    expect(l.candidates[0].p).toBeGreaterThanOrEqual(0.45);
    expect(l.candidates[0].p).toBeLessThanOrEqual(0.85);
    expect(l.candidates[1].p).toBeLessThan(l.candidates[0].p);
    expect(l.candidates[2].p).toBeLessThan(l.candidates[1].p);
    expect(l.candidates.reduce((a, c) => a + c.p, 0)).toBeLessThanOrEqual(1);
  }
});
test('dots and letters together fit the intro budget', () => {
  expect(nameDurationMs(10)).toBe(605);
  // The whole intro, the last dots included, is over within 2 s.
  expect(OPENING.nameAtMs + nameDurationMs(10) + RESOLVE_MS).toBeLessThan(2000);
  expect(OPENING.nameAtMs).toBeGreaterThan(OPENING.denoiseMs); // the picture is finished first
});
