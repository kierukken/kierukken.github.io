import { parse } from 'node-html-parser';
import type { Plugin } from 'vite';
import { tokenizeText } from './tokenize.ts';

/** Attach `data-tokens` (JSON array of BPE pieces) to every `[data-decode]` element. */
export function transformHtml(html: string): string {
  const root = parse(html);
  for (const el of root.querySelectorAll('[data-decode]')) {
    if (el.childNodes.some(n => n.nodeType === 1)) {
      throw new Error('data-decode paragraphs must be plain text only');
    }
    el.setAttribute('data-tokens', JSON.stringify(tokenizeText(el.text.replace(/\s+/g, ' ').trim())));
  }
  return root.toString();
}

export function tokenizePlugin(): Plugin {
  return {
    name: 'portfolio-tokenize',
    transformIndexHtml: { order: 'pre', handler: transformHtml },
  };
}
