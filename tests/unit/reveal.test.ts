import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { REVEAL_MS, Reveal } from '../../site/src/ui/reveal.ts';
import { resetSkipForTests, triggerSkip } from '../../site/src/core/skip.ts';

beforeEach(() => {
  resetSkipForTests();
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

const make = () => {
  const el = document.createElement('div');
  el.innerHTML = '<a href="#x">link</a>';
  document.body.replaceChildren(el);
  return new Reveal(el);
};

test('hidden until played, and holds the queue until it has finished', () => {
  const r = make();
  expect(r.el.classList.contains('is-waiting')).toBe(true);
  r.play();
  expect(r.el.classList.contains('is-waiting')).toBe(false);
  expect(r.state).toBe('generating');
  vi.advanceTimersByTime(REVEAL_MS);
  expect(r.state).toBe('done');
});
test('skip shows it at once, waiting or half-way', () => {
  const waiting = make();
  const playing = make();
  playing.play();
  triggerSkip();
  for (const r of [waiting, playing]) {
    expect(r.state).toBe('done');
    expect(r.el.classList.contains('is-waiting')).toBe(false);
    expect(r.el.classList.contains('is-instant')).toBe(true);
  }
});
test('keyboard focus inside shows it', () => {
  const r = make();
  r.el.querySelector('a')!.focus();
  expect(r.state).toBe('done');
});
