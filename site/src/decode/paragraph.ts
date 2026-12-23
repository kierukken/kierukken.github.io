import { createRng } from '../core/rng.ts';
import { makeCandidates, makeRejectedDraft, type Candidate } from './candidates.ts';
import { planPasses } from './schedule.ts';
import { T, passDurationMs, type DecodeMode, type Pass } from './timing.ts';

export type ParaState = 'idle' | 'generating' | 'done';

export type PassEvent = {
  para: DecodeParagraph;
  indices: number[];
  last: number;
  count: number;
  k: 4;
  rejected: boolean;
  mode: DecodeMode;
  candidates: Candidate[];
};

const SVG_NS = 'http://www.w3.org/2000/svg';
const STRIKE_DELAY_MS = 70;
const EXTRA_POOL = [' the', ' a', ' model', ' data', ' it', ' and', ' with', ' of'];

function normalizedTokens(el: HTMLElement): string[] {
  const raw = el.dataset.tokens;
  if (raw) {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.every((t) => typeof t === 'string')) return parsed;
    } catch {
      /* fall through to text split */
    }
  }
  const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
  return text.match(/ ?[^\s]+/g) ?? [];
}

function splitLead(tok: string): [string, string] {
  const m = /^\s*/.exec(tok)![0];
  return [m, tok.slice(m.length)];
}

export class DecodeParagraph {
  readonly el: HTMLElement;
  readonly tokens: string[];
  private _state: ParaState = 'idle';
  private layer: HTMLElement;
  private pool: string[];
  private seed: number;
  private tokEls: (HTMLElement | null)[];
  private listeners = new Set<(e: PassEvent) => void>();
  /** Reveal timers: flushed in order on hurry() so token order is preserved. */
  private reveals = new Map<number, () => void>();
  /** Cosmetic timers (box greying, rejection cleanup). */
  private cosmetic = new Set<number>();
  private mode: DecodeMode = 'full';
  private resolveGen: (() => void) | null = null;
  private runId = 0;
  private rejLive = new Set<HTMLElement>();
  private finishing = false;
  private shown = 0;

  constructor(el: HTMLElement, opts: { seed?: number; pool?: string[] } = {}) {
    this.el = el;
    this.tokens = normalizedTokens(el);
    const text = this.tokens.join('');
    this.seed = opts.seed ?? Math.floor(Math.random() * 2 ** 32);
    const own = [...new Set(this.tokens.map((t) => t.trim()).filter((t) => t.length >= 3))];
    this.pool = opts.pool ?? [...own, ...EXTRA_POOL];
    this.tokEls = this.tokens.map(() => null);

    el.textContent = '';
    const sr = document.createElement('span');
    sr.className = 'sr-text';
    sr.textContent = text;
    // Invisible copy sharing the layer's grid cell: reserves the final height so decoding never shifts
    // the page. Built from the same token spans as the layer so both wrap at exactly the same points.
    const sizer = document.createElement('span');
    sizer.className = 'decode-sizer';
    sizer.setAttribute('aria-hidden', 'true');
    for (const tok of this.tokens) {
      const [lead, word] = splitLead(tok);
      const t = document.createElement('span');
      t.className = 'tok is-instant';
      if (lead) t.append(lead);
      const w = document.createElement('span');
      w.className = 'tok-w';
      w.textContent = word;
      t.append(w);
      sizer.append(t);
    }
    this.layer = document.createElement('span');
    this.layer.className = 'decode-layer';
    this.layer.setAttribute('aria-hidden', 'true');
    this.layer.style.setProperty('--box-draw', `${T.boxDrawMs}ms`);
    this.layer.style.setProperty('--rej-fade', `${T.rejectFadeMs}ms`);
    this.layer.style.setProperty('--rej-collapse', `${T.rejectCollapseMs}ms`);
    el.classList.add('decode-para');
    el.append(sr, sizer, this.layer);
  }

  get state(): ParaState {
    return this._state;
  }

  /** Share of the text written so far, 0–1. */
  get progress(): number {
    if (this._state === 'done') return 1;
    return this.tokens.length ? this.shown / this.tokens.length : 1;
  }

  tokenEl(i: number): HTMLElement | null {
    return this.tokEls[i] ?? null;
  }

  onPass(cb: (e: PassEvent) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  generate(mode: DecodeMode): Promise<void> {
    this.cancelTimers();
    this.finishPending();
    this.clearLayer();
    this.runId++;
    this.finishing = false;
    this.setState('generating');
    this.mode = mode;
    const rng = createRng(this.seed);
    // A struck draft sits before its winner; only reject where that falls between words.
    const passes = planPasses(this.tokens.length, rng, mode, 4, (i) => /^\s/.test(this.tokens[i]));
    if (passes.length === 0) {
      this.setState('done');
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
      this.resolveGen = resolve;
      const run = this.runId;
      let cursor = 0;
      const next = () => {
        if (run !== this.runId) return;
        if (cursor >= this.tokens.length) {
          this.finishing = true;
          this.maybeFinish();
          return;
        }
        let pass: Pass;
        if (this.mode === 'fast') {
          const count = Math.min(T.fastChunk, this.tokens.length - cursor);
          pass = { start: cursor, count, rejected: false };
        } else {
          pass = passes.find((p) => p.start === cursor) ?? {
            start: cursor,
            count: Math.min(4, this.tokens.length - cursor),
            rejected: false,
          };
        }
        cursor = pass.start + pass.count;
        const mode = this.mode;
        this.runPass(pass, mode, rng);
        this.after(passDurationMs(pass, mode), next);
      };
      next();
    });
  }

  hurry(): void {
    if (this._state !== 'generating' || this.mode === 'fast') return;
    this.mode = 'fast';
    // Finish the in-flight pass's reveals now so later chunks append in order.
    const pending = [...this.reveals.entries()];
    this.reveals.clear();
    for (const [id, fn] of pending) {
      clearTimeout(id);
      fn();
    }
  }

  complete(): void {
    this.cancelTimers();
    this.runId++;
    this.clearLayer();
    this.tokens.forEach((_, i) => {
      const t = this.makeTok(i);
      t.classList.add('is-done', 'is-gone', 'is-instant');
      this.layer.append(t);
      this.tokEls[i] = t;
    });
    this.setState('done');
    this.finishPending();
  }

  // ---- internals -------------------------------------------------------

  /** `is-final`: the layer shows exactly the source text, so it (not the hidden copy) takes selection. */
  private setState(s: ParaState): void {
    this._state = s;
    this.el.classList.toggle('is-final', s === 'done');
  }

  private finishPending(): void {
    const r = this.resolveGen;
    this.resolveGen = null;
    r?.();
  }

  private cancelTimers(): void {
    for (const id of this.reveals.keys()) clearTimeout(id);
    this.reveals.clear();
    for (const id of this.cosmetic) clearTimeout(id);
    this.cosmetic.clear();
    this.rejLive.clear();
    this.finishing = false;
  }

  /** Done only once every struck draft has left the DOM. */
  private maybeFinish(): void {
    if (!this.finishing || this.rejLive.size > 0) return;
    this.finishing = false;
    this.setState('done');
    this.finishPending();
  }

  private clearLayer(): void {
    this.shown = 0;
    this.layer.textContent = '';
    this.tokEls = this.tokens.map(() => null);
  }

  private after(ms: number, fn: () => void): void {
    const id = window.setTimeout(() => {
      this.cosmetic.delete(id);
      fn();
    }, ms);
    this.cosmetic.add(id);
  }

  private reveal(ms: number, fn: () => void): void {
    const id = window.setTimeout(() => {
      this.reveals.delete(id);
      fn();
    }, ms);
    this.reveals.set(id, fn);
  }

  private makeTok(i: number): HTMLElement {
    const [lead, word] = splitLead(this.tokens[i]);
    const tok = document.createElement('span');
    tok.className = 'tok';
    if (lead) tok.append(document.createTextNode(lead));
    const w = document.createElement('span');
    w.className = 'tok-w';
    w.append(document.createTextNode(word));
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', 'tok-box');
    svg.setAttribute('viewBox', '0 0 100 100');
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('aria-hidden', 'true');
    const rect = document.createElementNS(SVG_NS, 'rect');
    rect.setAttribute('x', '0');
    rect.setAttribute('y', '0');
    rect.setAttribute('width', '100');
    rect.setAttribute('height', '100');
    rect.setAttribute('pathLength', '1');
    svg.append(rect);
    w.append(svg);
    tok.append(w);
    return tok;
  }

  private showToken(i: number, animate: boolean): void {
    const tok = this.makeTok(i);
    this.layer.append(tok);
    this.tokEls[i] = tok;
    this.shown++;
    if (!animate) {
      tok.classList.add('is-done', 'is-gone');
      return;
    }
    tok.classList.add('is-current');
    this.after(T.boxGreyAtMs, () => {
      tok.classList.remove('is-current');
      tok.classList.add('is-done');
    });
    this.after(T.boxGoneAtMs, () => tok.classList.add('is-gone'));
  }

  private showRejected(winner: string, rng: () => number): void {
    const [lead, word] = splitLead(makeRejectedDraft(winner, rng, this.pool));
    const rej = document.createElement('span');
    rej.className = 'tok-rej';
    rej.textContent = lead + word;
    this.layer.append(rej);
    this.rejLive.add(rej);
    this.after(STRIKE_DELAY_MS, () => rej.classList.add('is-struck'));
    this.after(T.rejectHoldMs, () => rej.classList.add('is-out'));
    this.after(T.rejectHoldMs + T.rejectFadeMs, () => rej.classList.add('is-shut'));
    this.after(T.rejectHoldMs + T.rejectCollapseMs, () => {
      rej.remove();
      this.rejLive.delete(rej);
      this.maybeFinish();
    });
  }

  private runPass(pass: Pass, mode: DecodeMode, rng: () => number): void {
    const indices = Array.from({ length: pass.count }, (_, j) => pass.start + j);
    const last = indices[indices.length - 1];
    const fast = mode === 'fast';
    const emit = () => {
      const ev: PassEvent = {
        para: this,
        indices,
        last,
        count: pass.count,
        k: 4,
        rejected: pass.rejected,
        mode,
        candidates: makeCandidates(this.tokens[last], rng, this.pool),
      };
      for (const cb of [...this.listeners]) cb(ev);
    };
    if (fast) {
      emit();
      for (const i of indices) this.showToken(i, false);
      return;
    }
    const base = T.layerMs * T.layers;
    this.reveal(base, () => {
      emit();
      indices.forEach((idx, j) => {
        const isRejSlot = pass.rejected && idx === last;
        const delay = j * T.staggerMs;
        if (!isRejSlot) {
          if (delay === 0) this.showToken(idx, true);
          else this.reveal(delay, () => this.showToken(idx, true));
          return;
        }
        const draft = () => {
          this.showRejected(this.tokens[idx], rng);
          this.reveal(T.replaceDelayMs, () => this.showToken(idx, true));
        };
        if (delay === 0) draft();
        else this.reveal(delay, draft);
      });
    });
  }
}
