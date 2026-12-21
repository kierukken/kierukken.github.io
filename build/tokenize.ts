import { getEncoding, type Tiktoken } from 'js-tiktoken';

let enc: Tiktoken | undefined;

/** Split text into cl100k_base BPE pieces; the pieces concatenate back to `text`. */
export function tokenizeText(text: string): string[] {
  enc ??= getEncoding('cl100k_base');
  const e = enc;
  const ids = e.encode(text);
  // Decode cumulatively so tokens that split a multi-byte character stay lossless.
  const out: string[] = [];
  let start = 0;
  for (let i = 0; i < ids.length; i++) {
    const cur = e.decode(ids.slice(start, i + 1));
    if (cur.includes('\uFFFD')) continue; // incomplete UTF-8 sequence; extend the piece
    out.push(cur);
    start = i + 1;
  }
  return out;
}
