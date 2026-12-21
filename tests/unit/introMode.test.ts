import { afterEach, expect, test, vi } from 'vitest';
import { introSeen, markIntroSeen, openingMode } from '../../site/src/intro/mode.ts';

afterEach(() => {
  vi.unstubAllGlobals();
  sessionStorage.clear();
});
const base = { reduced: false, skipped: false, hash: '', nameVisible: true, seen: false };

test('first load plays everything; later loads start at the name', () => {
  expect(openingMode(base)).toBe('full');
  expect(openingMode({ ...base, hash: '#' })).toBe('full');
  expect(openingMode({ ...base, seen: true })).toBe('name');
});
test.each([{ reduced: true }, { skipped: true }, { hash: '#about' }, { nameVisible: false }])(
  '%o renders the name at once',
  (o) => expect(openingMode({ ...base, ...o })).toBe('none'),
);
test('the intro is remembered for the session', () => {
  expect(introSeen()).toBe(false);
  markIntroSeen();
  expect(introSeen()).toBe(true);
});
test('blocked sessionStorage reads as not seen and never throws', () => {
  const deny = () => { throw new Error('denied'); };
  vi.stubGlobal('sessionStorage', { getItem: deny, setItem: deny, clear() {} });
  expect(introSeen()).toBe(false);
  expect(() => markIntroSeen()).not.toThrow();
});
