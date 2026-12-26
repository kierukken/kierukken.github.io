import { expect, test } from 'vitest';
import html from '../../site/index.html?raw';
import { STARTS, lengthFor, mailLink, mountCoop, termName } from '../../site/src/extras/coop.ts';
import { CUT_MS, LapClock, formatLap, sectorText } from '../../site/src/extras/lap.ts';
import { SLIPS, planPasses } from '../../site/src/extras/race.ts';

const [may, sept] = STARTS;

test('co-op: May allows 4 to 16 months, September 8 or 12', () => {
  expect(may.lengths.map((n) => termName(may, n))).toEqual(['May 2027 to Aug 2027', 'May 2027 to Dec 2027', 'May 2027 to Apr 2028', 'May 2027 to Aug 2028']);
  expect(sept.lengths.map((n) => termName(sept, n))).toEqual(['Sept 2027 to Apr 2028', 'Sept 2027 to Aug 2028']);
  expect([4, 8, 12, 16].map((n) => lengthFor(sept, n))).toEqual([8, 8, 12, 8]);
  expect(mailLink('a@b.c', sept, 8)).toBe('mailto:a@b.c?subject=8-month%20co-op%2C%20Sept%202027%20to%20Apr%202028');
});

test('co-op: the paragraph says what the picker offers', () => {
  expect(html).toContain('May 2027 (4 to 16 months) or September 2027 (8 or 12 months)');
});

test('co-op: picking lights the right months and hides lengths a start does not allow', () => {
  const host = document.createElement('div');
  host.hidden = true;
  host.dataset.email = 'a@b.c';
  mountCoop(host);
  const press = (t: string) => [...host.querySelectorAll('button')].find((b) => b.textContent === t)!.click();
  const state = () => [host.querySelector('.coop-result')!.textContent, host.querySelectorAll('i.on').length, [...host.querySelectorAll('button')].filter((b) => !b.hidden && b.ariaPressed !== null).length];
  expect(host.hidden).toBe(false);
  expect(state()).toEqual(['May 2027 to Dec 2027 8 months', 8, 6]);
  press('16 months');
  expect(state()).toEqual(['May 2027 to Aug 2028 16 months', 16, 6]);
  press('September 2027');
  expect(state()).toEqual(['Sept 2027 to Apr 2028 8 months', 8, 4]);
});

test('race: the page shows the step counts the method really gives', () => {
  const page = new DOMParser().parseFromString(html, 'text/html');
  const words = page.querySelector('.race-text')!.textContent!.trim().split(/\s+/);
  const passes = planPasses(words.length, new Set(Object.keys(SLIPS).map(Number)));
  expect([...page.querySelectorAll('.race-steps b')].map((b) => b.textContent)).toEqual([String(words.length), String(passes.length)]);
  for (const i of Object.keys(SLIPS)) expect(words[+i]).not.toBe(SLIPS[+i]);
});

test('race: a perfect guesser writes five words a step, a hopeless one writes one', () => {
  expect(planPasses(10, new Set())).toEqual([{ from: 0, to: 4, ok: 4 }, { from: 5, to: 9, ok: 9 }]);
  expect(planPasses(3, new Set([0, 1, 2])).map((p) => p.ok)).toEqual([0, 1, 2]);
});

test('lap: times are cut to tenths, and a jump is called one', () => {
  expect([0, 4500, 59960, 60000, 754321].map(formatLap)).toEqual(['0:00.0', '0:04.5', '0:59.9', '1:00.0', '12:34.3']);
  expect([null, 0, CUT_MS - 1, CUT_MS].map(sectorText)).toEqual(['–', 'cut the corner', 'cut the corner', '0:00.5']);
});

test('lap: the clock waits for the first scroll, stops at the end, and skips time in a hidden tab', () => {
  const c = new LapClock(2);
  c.tick(900, true, 0);
  expect(c.time).toBe(0);
  c.start(1000);
  c.tick(3000, true, 0);
  c.tick(3100, false, 0); // hidden
  c.tick(63100, true, 0); // back a minute later, no ticks between
  c.tick(64100, true, 1);
  expect([c.time, c.sector(0), c.sector(1), c.done]).toEqual([3000, 3000, null, false]);
  c.tick(65100, true, 0); // scrolled back up: still finished
  c.tick(66100, true, 2);
  c.tick(99999, true, 2);
  expect([c.time, c.sector(1), c.done]).toEqual([5000, 2000, true]);
});
