import { expect, test } from 'vitest';
import { barShown, nearTop } from '../../site/src/ui/topBar.ts';

const reading = { y: 900, near: false, focused: false, back: false };

test('the bar shows at the top of the page and is away while reading', () => {
  expect(barShown({ ...reading, y: 0 })).toBe(true);
  expect(barShown(reading)).toBe(false);
});

test('the mouse near the top, keyboard focus or scrolling back brings it back', () => {
  for (const why of ['near', 'focused', 'back'] as const) expect(barShown({ ...reading, [why]: true })).toBe(true);
});

test('it comes at 90 px and goes at 130 px, so it does not flicker on the edge', () => {
  expect(nearTop(false, 89)).toBe(true);
  expect(nearTop(false, 110)).toBe(false);
  expect(nearTop(true, 110)).toBe(true);
  expect(nearTop(true, 131)).toBe(false);
});
