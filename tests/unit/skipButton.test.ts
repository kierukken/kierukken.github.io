import { beforeEach, expect, test } from 'vitest';
import { isSkipped, onSkip, resetSkipForTests } from '../../site/src/core/skip.ts';
import { mountSkipButton } from '../../site/src/ui/skipButton.ts';

beforeEach(() => {
  resetSkipForTests();
  document.body.innerHTML = '';
});

test('mounts a "Skip to output" button that triggers skip once, then reads "Output rendered" and disables', () => {
  let calls = 0;
  onSkip(() => calls++);
  mountSkipButton(document.body);
  const btn = document.querySelector<HTMLButtonElement>('button.skip-btn')!;
  expect(btn.textContent).toBe('Skip to output');
  expect(btn.type).toBe('button');
  expect(btn.disabled).toBe(false);
  btn.click();
  expect(isSkipped()).toBe(true);
  expect(calls).toBe(1);
  expect(btn.textContent).toBe('Output rendered');
  expect(btn.disabled).toBe(true);
});

test('flips to "Output rendered" even when a skip subscriber throws', () => {
  onSkip(() => {
    throw new Error('boom');
  });
  mountSkipButton(document.body);
  const btn = document.querySelector<HTMLButtonElement>('button.skip-btn')!;
  const orig = console.error;
  console.error = () => {};
  try {
    btn.click();
  } finally {
    console.error = orig;
  }
  expect(btn.textContent).toBe('Output rendered');
  expect(btn.disabled).toBe(true);
});

test('a button mounted after skip already starts in the rendered state', () => {
  onSkip(() => {});
  mountSkipButton(document.body);
  document.querySelector<HTMLButtonElement>('button.skip-btn')!.click();
  mountSkipButton(document.body);
  const second = document.querySelectorAll<HTMLButtonElement>('button.skip-btn')[1];
  expect(second.textContent).toBe('Output rendered');
  expect(second.disabled).toBe(true);
});
