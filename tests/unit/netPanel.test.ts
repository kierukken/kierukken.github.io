import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { NetPanel } from '../../site/src/net/netPanel.ts';
import type { DecodeParagraph, PassEvent } from '../../site/src/decode/paragraph.ts';
import { resetSkipForTests } from '../../site/src/core/skip.ts';

beforeEach(() => {
  resetSkipForTests();
  document.body.innerHTML = '<div class="net-panel"></div><div class="net-strip"></div>';
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  vi.stubGlobal('requestAnimationFrame', () => 1);
  vi.stubGlobal('cancelAnimationFrame', () => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const para = (state: string) => ({ state }) as unknown as DecodeParagraph;
const ev = (p: DecodeParagraph, last: number, count = 4): PassEvent => ({
  mode: 'full',
  para: p,
  indices: [],
  last,
  count,
  k: 4,
  rejected: false,
  candidates: [{ token: ' x', p: 0.6 }],
});
const hud = () => document.querySelector('.net-hud')!.textContent;

test('the HUD shows the pass as soon as it pulses (not one stage late)', () => {
  const panel = new NetPanel(document.querySelector('.net-panel')!, { seed: 7 });
  panel.pulse(ev(para('generating'), 7));
  expect(hud()).toBe('pass 1 · tokens 8 · accepted 4/4 · layer 0');
});

test('follows one paragraph at a time: pulses from another are ignored while it is generating', () => {
  const panel = new NetPanel(document.querySelector('.net-panel')!, { seed: 7 });
  const a = para('generating');
  const b = para('generating');
  panel.pulse(ev(a, 3));
  panel.pulse(ev(b, 3));
  panel.pulse(ev(a, 7));
  expect(hud()).toBe('pass 2 · tokens 8 · accepted 4/4 · layer 0');
  (a as { state: string }).state = 'done';
  panel.pulse(ev(b, 11, 3));
  expect(hud()).toBe('pass 1 · tokens 12 · accepted 3/4 · layer 0');
});
