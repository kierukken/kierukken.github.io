import { createRng } from '../core/rng.ts';
import { planLetters, type LetterPlan } from './letters.ts';
import { OPENING } from './timing.ts';

const BARS_FADE_MS = 200;

function hidden(cls: string, text = ''): HTMLElement {
  const e = document.createElement('span');
  e.className = cls;
  e.setAttribute('aria-hidden', 'true');
  e.textContent = text;
  return e;
}

/** The name, sampled letter by letter in place. Its real text stays readable to assistive tech throughout. */
export class NameSampler {
  readonly el: HTMLElement;
  readonly letters: LetterPlan[];
  private text: string;
  private sizer: HTMLElement;
  private layer: HTMLElement;
  private timers = new Set<number>();
  private sampleCbs: ((letter: number) => void)[] = [];
  private finished = false;
  private resolve: (() => void) | null = null;

  constructor(el: HTMLElement, opts: { seed: number }) {
    this.el = el;
    this.text = (el.textContent ?? '').trim();
    this.letters = planLetters(this.text, createRng(opts.seed));
    const sr = document.createElement('span');
    sr.className = 'sr-text';
    sr.textContent = this.text;
    // Invisible copy that reserves the final layout and tells us where each glyph goes.
    this.sizer = hidden('name-sizer', this.text);
    this.layer = hidden('name-layer');
    el.classList.add('name-line');
    el.replaceChildren(sr, this.sizer, this.layer, hidden('name-temp', 'temperature 0.7'));
  }

  /** Viewport rectangles of the sampled letters' glyphs, in order. Null where layout is unavailable. */
  letterRects(): (DOMRect | null)[] {
    const node = this.sizer.firstChild;
    return this.letters.map((l) => {
      if (!node) return null;
      const r = document.createRange();
      r.setStart(node, l.index);
      r.setEnd(node, l.index + 1);
      return r.getBoundingClientRect?.() ?? null;
    });
  }

  /** Called as each letter starts to be sampled. */
  onSample(cb: (letter: number) => void): void {
    this.sampleCbs.push(cb);
  }

  /** Resolves when the last letter locks. */
  play(): Promise<void> {
    if (this.finished) return Promise.resolve();
    const promise = new Promise<void>((r) => (this.resolve = r));
    const host = this.layer.getBoundingClientRect();
    const rects = this.letterRects();
    this.letters.forEach((l, i) => this.at(l.at, () => this.sample(l, i, rects[i], host)));
    const end = this.letters.length ? this.letters[this.letters.length - 1].at + OPENING.letterMs : 0;
    this.at(end, () => this.resolve?.());
    this.at(end + BARS_FADE_MS, () => this.complete());
    return promise;
  }

  /** Final state instantly. Safe at any moment, any number of times. */
  complete(): void {
    if (this.finished) return;
    this.finished = true;
    this.timers.forEach((t) => clearTimeout(t));
    this.timers.clear();
    this.layer.textContent = this.text;
    this.el.classList.add('is-complete');
    this.resolve?.();
  }

  private at(ms: number, fn: () => void): void {
    const id = window.setTimeout(() => {
      this.timers.delete(id);
      fn();
    }, ms);
    this.timers.add(id);
  }

  private sample(l: LetterPlan, i: number, rect: DOMRect | null, host: DOMRect): void {
    const slot = document.createElement('span');
    slot.className = 'name-letter';
    if (rect) {
      slot.style.left = `${rect.left - host.left}px`;
      slot.style.top = `${rect.top - host.top}px`;
      slot.style.width = `${rect.width}px`;
      slot.style.lineHeight = `${rect.height}px`;
    }
    const glyph = document.createElement('span');
    const bars = document.createElement('span');
    bars.className = 'name-bars';
    for (const c of l.candidates) {
      const b = document.createElement('span');
      b.style.width = `${c.p * 100}%`;
      bars.append(b);
    }
    slot.append(glyph, bars);
    this.layer.append(slot);
    glyph.textContent = l.frames[0];
    const frameMs = OPENING.letterMs / l.frames.length;
    l.frames.slice(1).forEach((f, k) => this.at((k + 1) * frameMs, () => (glyph.textContent = f)));
    this.at(OPENING.letterMs, () => slot.classList.add('is-locked'));
    for (const cb of this.sampleCbs) cb(i);
  }
}
