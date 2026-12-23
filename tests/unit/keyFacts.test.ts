import { expect, test } from 'vitest';
import html from '../../site/index.html?raw';
import { KEY_FACTS, rangeOf } from '../../site/src/ui/keyFacts.ts';

test('finds a phrase split across token spans', () => {
  document.body.innerHTML = '<p><span>up</span><span>time <b>above</b></span><span> 99%.</span></p>';
  const p = document.querySelector('p')!;
  expect(rangeOf(p, 'uptime above 99%')!.toString()).toBe('uptime above 99%');
  expect(rangeOf(p, 'not here')).toBeNull();
});

test('every key fact is still in the page copy', () => {
  expect(KEY_FACTS).toHaveLength(5);
  for (const f of KEY_FACTS) expect(html).toContain(f);
});
