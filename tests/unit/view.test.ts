import { beforeEach, expect, test, vi } from 'vitest';
import { onSkip, resetSkipForTests } from '../../site/src/core/skip.ts';
import { isOutput, mountView } from '../../site/src/ui/view.ts';

// jsdom has no View Transitions, so these also cover older browsers: the look changes at once.
beforeEach(() => {
  resetSkipForTests();
  document.body.innerHTML = '';
  document.documentElement.className = '';
  localStorage.clear();
});

const button = () => document.querySelector<HTMLButtonElement>('button.skip-btn')!;

test('the button finishes the writing and switches to the output at once', () => {
  let calls = 0;
  onSkip(() => calls++);
  mountView(() => null);
  expect(button().type).toBe('button');
  expect(button().textContent).toBe('Skip to the finished page');
  expect(isOutput()).toBe(false);
  button().click();
  expect(calls).toBe(1);
  expect(isOutput()).toBe(true);
  expect(button().textContent).toBe('Generate it again');
});

test('still switches when a skip subscriber throws', () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  onSkip(() => {
    throw new Error('boom');
  });
  mountView(() => null);
  button().click();
  log.mockRestore();
  expect(isOutput()).toBe(true);
  expect(button().textContent).toBe('Generate it again');
});

test('the choice is remembered, but printing is not a choice', () => {
  mountView(() => null);
  window.dispatchEvent(new Event('beforeprint'));
  expect(isOutput()).toBe(true);
  expect(localStorage.getItem('view')).toBeNull();

  document.documentElement.className = '';
  document.body.innerHTML = '';
  mountView(() => null);
  button().click();
  expect(localStorage.getItem('view')).toBe('output');
});
