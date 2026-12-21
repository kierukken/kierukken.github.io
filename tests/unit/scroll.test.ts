import { expect, test } from 'vitest';
import { createVelocityTracker } from '../../site/src/core/scroll.ts';

function run(step: number, dir = 1) {
  const tr = createVelocityTracker(0, 0);
  let t = 0;
  while (t < 500) {
    t += step;
    tr.sample(dir * 6000 * (t / 1000), t);
  }
  return tr.value(t);
}

test('3000px over 0.5s reads ~6000 px/s regardless of frame spacing', () => {
  expect(run(8)).toBeCloseTo(6000, -2);
  expect(run(16)).toBeCloseTo(6000, -2);
});
test('upward scroll is negative', () => {
  expect(run(16, -1)).toBeCloseTo(-6000, -2);
});
test('samples under 4ms are ignored/accumulated', () => {
  const tr = createVelocityTracker(0, 0);
  tr.sample(100, 2);
  expect(tr.value(2)).toBe(0);
});
test('decays to 0 when idle', () => {
  const tr = createVelocityTracker(0, 0);
  for (let t = 16; t <= 160; t += 16) tr.sample(t * 4, t);
  expect(tr.value(160)).toBeGreaterThan(1000);
  expect(tr.value(400)).toBe(0);
});

test('stale speed does not leak across a pause', () => {
  const tr = createVelocityTracker(0, 0);
  let t = 0;
  let y = 0;
  for (; t < 320; ) {
    t += 16;
    y += 96; // 6000 px/s
    tr.sample(y, t);
  }
  expect(tr.value(t)).toBeGreaterThan(5000);
  t += 1000; // pause
  const after: number[] = [];
  for (let i = 0; i < 5; i++) {
    t += 16;
    y += 1.6; // 100 px/s
    tr.sample(y, t);
    after.push(Math.abs(tr.value(t)));
  }
  for (const v of after) expect(v).toBeLessThan(500);
});
