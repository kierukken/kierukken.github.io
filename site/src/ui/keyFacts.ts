/** Facts marked with the highlighter in the output. Each must match the page copy word for word. */
export const KEY_FACTS: readonly string[] = [
  '2027 co-op.',
  'Flag rates ranged from 18% to 38% depending on the group.',
  'which has kept uptime above 99%.',
  'we shipped a game with 3 towers, 14 enemy tiers and 40 rounds in 6 weeks.',
  'I fine-tuned Qwen 4B on 500K messages',
];

/** The phrase inside `host`, however many token spans it is split across. */
export function rangeOf(host: Element, phrase: string): Range | null {
  const from = (host.textContent ?? '').indexOf(phrase);
  if (from < 0) return null;
  const to = from + phrase.length;
  const range = document.createRange();
  const walk = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
  let at = 0;
  while (walk.nextNode()) {
    const n = walk.currentNode as Text;
    const end = at + n.length;
    if (from >= at && from < end) range.setStart(n, from - at);
    if (to > at && to <= end) {
      range.setEnd(n, to - at);
      return range;
    }
    at = end;
  }
  return null;
}

/** Highlights are ranges, not elements, so the decoder's own markup stays as it is. Call once text is final. */
export function markFacts(): void {
  if (typeof CSS === 'undefined' || !('highlights' in CSS)) return; // older browsers: plain text
  const layers = [...document.querySelectorAll('.decode-layer, .hero .spec-layer')];
  const ranges = KEY_FACTS.flatMap((fact) => layers.map((l) => rangeOf(l, fact)).find((r) => r !== null) ?? []);
  CSS.highlights.set('key-fact', new Highlight(...ranges));
}
