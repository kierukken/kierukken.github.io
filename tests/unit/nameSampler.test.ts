import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { NameSampler } from '../../site/src/intro/nameSampler.ts';

let h1: HTMLElement;
beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = '<h1>Charlie Qiu</h1>';
  h1 = document.querySelector('h1')!;
});
afterEach(() => vi.useRealTimers());

const readable = () => {
  expect(h1.querySelector('.sr-text')!.textContent).toBe('Charlie Qiu');
  for (const c of h1.children) if (!c.matches('.sr-text')) expect(c.getAttribute('aria-hidden')).toBe('true');
};
const layer = () => h1.querySelector('.name-layer')!.textContent;

test('samples every letter in order, and is readable to assistive tech throughout', async () => {
  const n = new NameSampler(h1, { seed: 3 });
  readable();
  expect(layer()).toBe('');
  const sampled: number[] = [];
  n.onSample((i) => sampled.push(i));
  let done = false;
  void n.play().then(() => (done = true));
  await vi.advanceTimersByTimeAsync(400);
  readable();
  expect(sampled).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]); // one every 45 ms
  expect(h1.querySelectorAll('.name-bars').length).toBeGreaterThan(0);
  expect(done).toBe(false);
  await vi.advanceTimersByTimeAsync(205);
  expect(done).toBe(true);
  expect(sampled).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  await vi.advanceTimersByTimeAsync(300);
  expect(layer()).toBe('Charlie Qiu');
  expect(h1.querySelector('.name-bars')).toBeNull();
  readable();
});
test('completing midway gives the same final name and nothing changes it later', async () => {
  const n = new NameSampler(h1, { seed: 3 });
  let done = false;
  void n.play().then(() => (done = true));
  await vi.advanceTimersByTimeAsync(300);
  n.complete();
  const html = h1.innerHTML;
  await vi.advanceTimersByTimeAsync(2000);
  expect(done).toBe(true);
  expect(layer()).toBe('Charlie Qiu');
  expect(h1.innerHTML).toBe(html);
});
test('completing first, or twice, is safe', async () => {
  const n = new NameSampler(h1, { seed: 3 });
  n.complete();
  n.complete();
  await n.play();
  expect(layer()).toBe('Charlie Qiu');
});
