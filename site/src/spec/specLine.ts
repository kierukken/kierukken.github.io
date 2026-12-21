import { isSkipped, onSkip } from '../core/skip.ts';
import { prefersReducedMotion } from '../core/motion.ts';
import { SpecHud } from './hud.ts';
import { ghostsFor, type SpecScript } from './script.ts';
import { buildTimeline, TL, type SpecEvent } from './timeline.ts';

const GHOST_OPACITY = [0.22, 0.12, 0.06];
const REPLACE_AFTER_STRIKE_MS = TL.replaceDelayMs;
const SETTLE_AFTER_ACCEPT_MS = 700;

function tokSpan(cls: string, text: string): HTMLElement {
  const e = document.createElement('span');
  e.className = `spec-tok ${cls}`;
  e.textContent = text;
  return e;
}

export class SpecLine {
  readonly el: HTMLElement;
  private script: SpecScript;
  private layer: HTMLElement;
  private hud: SpecHud;
  private timers = new Set<number>();
  private toks: HTMLElement[][];
  private running = false;
  private finished = false;
  private resolve: (() => void) | null = null;
  private acc = 0;
  private prop = 0;
  private unsub: () => void;
  private onVis = (): void => {
    if (document.hidden && this.running) this.complete();
  };

  constructor(el: HTMLElement, script: SpecScript) {
    this.el = el;
    this.script = script;
    this.toks = script.passes.map(() => []);
    const text = script.final;
    el.textContent = '';
    el.classList.add('spec-line');
    if (/^H[1-6]$/.test(el.tagName)) el.classList.add('spec-heading');
    const sr = document.createElement('span');
    sr.className = 'sr-text';
    sr.textContent = text;
    // Invisible copy that reserves the final layout so the animation never shifts the page.
    const sizer = document.createElement('span');
    sizer.className = 'spec-sizer';
    sizer.setAttribute('aria-hidden', 'true');
    sizer.textContent = text;
    this.layer = document.createElement('span');
    this.layer.className = 'spec-layer';
    this.layer.setAttribute('aria-hidden', 'true');
    el.append(sr, sizer, this.layer);
    this.hud = new SpecHud(el);
    this.hud.reserve(script);
    this.unsub = onSkip(() => this.complete());
  }

  get state(): 'idle' | 'generating' | 'done' {
    return this.finished ? 'done' : this.running ? 'generating' : 'idle';
  }

  play(): Promise<void> {
    if (this.finished) return Promise.resolve();
    if (isSkipped() || prefersReducedMotion()) {
      this.complete();
      return Promise.resolve();
    }
    if (this.running) return new Promise((r) => (this.resolve = r));
    this.running = true;
    document.addEventListener('visibilitychange', this.onVis);
    const tl = buildTimeline(this.script);
    const promise = new Promise<void>((r) => (this.resolve = r));
    let end = 0;
    for (const e of tl) {
      end = Math.max(end, e.at + this.endPad(e));
      this.at(e.at, () => this.handle(e));
    }
    // Sequencing waits for the timeline; the final swap waits for the last colour settle.
    this.at(end + 1, () => {
      this.markTextFinal();
      this.resolve?.();
    });
    this.at(end + SETTLE_AFTER_ACCEPT_MS + 1, () => this.complete());
    return promise;
  }

  /** Final state instantly. Safe to call at any moment, any number of times. */
  complete(): void {
    if (this.finished) return;
    this.finished = true;
    this.running = false;
    document.removeEventListener('visibilitychange', this.onVis);
    this.unsub();
    this.timers.forEach((t) => clearTimeout(t));
    this.timers.clear();
    const frag = document.createDocumentFragment();
    let acc = 0;
    let prop = 0;
    for (const p of this.script.passes) {
      acc += p.accept;
      prop += p.drafts.length;
      p.drafts.slice(0, p.accept).forEach((d) => frag.append(tokSpan('is-settled', d)));
      if (p.accept < p.drafts.length && p.correction !== undefined) frag.append(tokSpan('is-settled is-corrected', p.correction));
    }
    this.layer.replaceChildren(frag);
    this.hud.update(acc, prop, this.script);
    this.markTextFinal();
    this.el.classList.add('is-complete');
    this.resolve?.();
    this.resolve = null;
  }

  /** Signal: the visible layer shows exactly the final text (no draft/struck/ghost left);
   *  `is-complete` follows after the accepted-colour settle. */
  private markTextFinal(): void {
    this.el.setAttribute('data-text-final', '');
  }

  private endPad(e: SpecEvent): number {
    const p = this.script.passes[e.pass];
    if (e.kind === 'reject') return TL.rejectMs + (p.story ? TL.storyHoldMs : 0);
    if (e.kind === 'scan') return TL.scanMs;
    if (e.kind === 'dissolve') return TL.dissolveMs;
    return 0;
  }

  private at(ms: number, fn: () => void): void {
    const id = window.setTimeout(() => {
      this.timers.delete(id);
      if (!this.finished) fn();
    }, ms);
    this.timers.add(id);
  }

  private handle(e: SpecEvent): void {
    const p = this.script.passes[e.pass];
    const tok = e.index !== undefined ? this.toks[e.pass][e.index] : undefined;
    switch (e.kind) {
      case 'draft': {
        const t = tokSpan('is-draft', e.text ?? '');
        this.toks[e.pass][e.index!] = t;
        this.layer.append(t);
        break;
      }
      case 'ghosts': {
        if (!tok) break;
        const box = document.createElement('span');
        box.className = 'spec-ghosts';
        ghostsFor(p)
          .flat()
          .slice(0, GHOST_OPACITY.length)
          .forEach((g, j) => {
            const line = document.createElement('span');
            line.className = 'spec-ghost';
            line.style.opacity = String(GHOST_OPACITY[j]);
            line.style.bottom = `${(j + 1) * 1.1}em`;
            line.textContent = g;
            box.append(line);
          });
        tok.append(box);
        break;
      }
      case 'scan':
        this.scan(e.pass);
        break;
      case 'accept': {
        if (!tok) break;
        tok.querySelector('.spec-ghosts')?.remove();
        tok.classList.replace('is-draft', 'is-accepted');
        this.at(SETTLE_AFTER_ACCEPT_MS, () => tok.classList.add('is-settled'));
        break;
      }
      case 'hud':
        this.acc += p.accept;
        this.prop += p.drafts.length;
        this.hud.update(this.acc, this.prop, this.script);
        break;
      case 'reject':
        if (tok) this.reject(tok, e, p.correction ?? '', p.story ? TL.storyHoldMs : 0);
        break;
      case 'dissolve':
        if (tok) this.dissolve(tok);
        break;
    }
  }

  private scan(pass: number): void {
    const toks = this.toks[pass].filter(Boolean);
    const host = this.layer.getBoundingClientRect();
    const rects = toks.map((t) => t.getBoundingClientRect());
    const x0 = Math.min(...rects.map((r) => r.left)) - host.left;
    const x1 = Math.max(...rects.map((r) => r.right)) - host.left;
    const top = rects[0].top - host.top;
    const scan = document.createElement('span');
    scan.className = 'spec-scan';
    scan.style.left = `${Number.isFinite(x0) ? x0 : 0}px`;
    scan.style.top = `${top}px`;
    scan.style.height = `${rects[0].height || 0}px`;
    scan.style.setProperty('--scan-w', `${Number.isFinite(x1 - x0) ? x1 - x0 : 0}px`);
    scan.style.setProperty('--scan-ms', `${TL.scanMs}ms`);
    this.layer.append(scan);
    void scan.offsetWidth; // commit start position before transitioning
    scan.classList.add('is-sweeping');
    this.at(TL.scanMs, () => {
      scan.classList.add('is-done');
      this.at(160, () => scan.remove());
    });
  }

  private reject(tok: HTMLElement, e: SpecEvent, correction: string, hold: number): void {
    tok.querySelector('.spec-ghosts')?.remove();
    tok.classList.replace('is-draft', 'is-struck');
    this.at(hold + REPLACE_AFTER_STRIKE_MS, () => {
      const c = tokSpan('is-accepted is-corrected', correction);
      // Lift the struck word out of flow where it stands before the correction lands, so the two
      // never share the line (at ~360 px "Selected work projects" would wrap onto the HUD).
      tok.style.left = `${tok.offsetLeft}px`;
      tok.style.top = `${tok.offsetTop}px`;
      tok.after(c);
      tok.classList.add('is-shut');
      this.at(SETTLE_AFTER_ACCEPT_MS, () => c.classList.add('is-settled'));
    });
    this.at(hold + TL.rejectMs, () => tok.remove());
  }

  private dissolve(tok: HTMLElement): void {
    // Take it out of flow where it stands so the next round of drafts isn't pushed around.
    tok.style.left = `${tok.offsetLeft}px`;
    tok.style.top = `${tok.offsetTop}px`;
    tok.classList.add('is-dissolving');
    this.at(TL.dissolveMs, () => tok.remove());
  }
}
