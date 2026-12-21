import { expect, test } from 'vitest';
import { parse } from 'node-html-parser';
import { tokenizeText } from '../../build/tokenize.ts';
import { transformHtml } from '../../build/tokenizePlugin.ts';

test('tokens join back to the exact text', () => {
  const t = "Lately that means distilling a 7B model into a 125M student.";
  expect(tokenizeText(t).join('')).toBe(t);
});
test('splits are real BPE pieces, leading spaces attached', () => {
  const toks = tokenizeText('into a 125M student');
  expect(toks[0]).toBe('into');
  expect(toks.slice(1).every(s => s.startsWith(' ') || /^[0-9A-Za-z]/.test(s))).toBe(true);
  expect(toks.length).toBeGreaterThan(4);
});
test('plugin annotates data-decode paragraphs only', () => {
  const html = '<p data-decode>I build models.</p><p>plain</p>';
  const out = transformHtml(html);
  expect(out).toContain('data-tokens=');
  expect(out).toContain('<p>plain</p>');
});
test('non-ASCII and entities round-trip', () => {
  const out = transformHtml('<p data-decode>English &amp; 中文</p>');
  const tokens = JSON.parse(parse(out).querySelector('p')!.getAttribute('data-tokens')!);
  expect(tokens.join('')).toBe('English & 中文');
});
test('quotes and apostrophes survive attribute escaping', () => {
  const text = `I'm "quoted" & <fine>`;
  const out = transformHtml('<p data-decode>I&#39;m &quot;quoted&quot; &amp; &lt;fine&gt;</p>');
  const tokens = JSON.parse(parse(out).querySelector('p')!.getAttribute('data-tokens')!);
  expect(tokens.join('')).toBe(text);
});
test('build fails loudly on markup inside a decode paragraph', () => {
  expect(() => transformHtml('<p data-decode>see <a href="#">this</a></p>')).toThrow(/plain text only/);
});
test('multi-byte characters split by BPE round-trip exactly', () => {
  const t = 'Nice 👍🏽 work 🙂 中文 é';
  expect(tokenizeText(t).join('')).toBe(t);
});
test('literal U+FFFD never yields a lossy result', () => {
  const t = 'bad \uFFFD char then a long tail of text';
  let toks: string[] | undefined;
  try { toks = tokenizeText(t); } catch { /* throwing is acceptable */ }
  if (toks) expect(toks.join('')).toBe(t);
});
test('whitespace is normalized before tokenizing', () => {
  const out = transformHtml('<p data-decode>\n    I build\n    models.\n  </p>');
  const tokens = JSON.parse(parse(out).querySelector('p')!.getAttribute('data-tokens')!);
  expect(tokens.join('')).toBe('I build models.');
});
