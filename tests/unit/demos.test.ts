import { expect, test } from 'vitest';
import { BloonsDemo, SPEEDS } from '../../site/src/demos/bloons.ts';
import { CHECK_S, MinecraftDemo } from '../../site/src/demos/minecraft.ts';
import { ITEMS, ScavengerDemo } from '../../site/src/demos/scavenger.ts';

test('bloons: the speeds are the ones in Bloon.java', () => {
  expect(SPEEDS).toEqual([2, 3, 4, 6, 7, 4, 4, 2, 4, 4, 4, 4, 4, 4]);
});

test('bloons: every hit drops one tier, the tier sets the speed, and below tier 0 it pops', () => {
  const d = new BloonsDemo();
  for (let tier = 13; tier > 0; tier--) {
    expect(d.status()).toBe(`tier ${tier} · speed ${SPEEDS[tier]}`);
    const from = d.distance;
    d.step(1);
    expect(d.distance - from).toBeCloseTo(SPEEDS[tier] * 18);
    d.act();
  }
  expect(d.status()).toBe('tier 0 · speed 2');
  d.act();
  expect(d.status()).toBe('popped');
  d.act(); // nothing there to hit
  expect(d.status()).toBe('popped');
  d.step(1);
  expect(d.status()).toBe('tier 13 · speed 4');
});

test('bloons: with reduced motion a pop leaves a new balloon that can be hit', () => {
  const d = new BloonsDemo();
  for (let i = 0; i < 14; i++) { d.act(); d.settle(); }
  expect(d.status()).toBe('popped');
  d.act();
  expect(d.status()).toBe('tier 12 · speed 4');
});

test('minecraft: a crash is caught by the next check, then restarted, then up', () => {
  const d = new MinecraftDemo();
  d.step(CHECK_S * 3);
  expect(d.status()).toBe('server up');
  d.act();
  expect(d.status()).toBe('server down');
  const seen: string[] = [];
  for (let i = 0; i < 3; i++) { d.step(CHECK_S); d.act(); seen.push(`${d.checks.at(-1)}: ${d.status()}`); if (i === 1) expect(d.checks.at(-2)).toBe('failed'); }
  expect(seen.slice(0, 2)).toEqual(['failed: check failed, restarting', 'restarting: check failed, restarting']);
  expect(d.checks.slice(-3)).toEqual(['failed', 'restarting', 'up']);
  expect(d.checks).toHaveLength(24);
});

test('minecraft: with reduced motion a crash goes straight to the recovered server', () => {
  const d = new MinecraftDemo();
  d.act();
  d.settle();
  expect(d.checks.slice(-3)).toEqual(['failed', 'restarting', 'up']);
  expect(d.status()).toBe('server up again');
});

test('scavenger: each code unlocks the next riddle, and three finish the hunt', () => {
  const d = new ScavengerDemo();
  expect(d.status()).toBe('riddle 1 of 3');
  const seen: string[] = [];
  for (let i = 0; i < ITEMS; i++) {
    d.act();
    d.act(); // already on the way
    expect(d.status()).toBe('following the riddle');
    d.step(2);
    seen.push(d.status());
  }
  expect(seen).toEqual(['code accepted · riddle 2 of 3', 'code accepted · riddle 3 of 3', 'hunt finished']);
  expect(d.button()).toBe('Start again');
  d.act();
  expect(d.status()).toBe('riddle 1 of 3');
});
