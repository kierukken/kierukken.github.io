import { createRng } from '../core/rng.ts';
import { prefersReducedMotion } from '../core/motion.ts';
import { isSkipped, onSkip } from '../core/skip.ts';
import type { DecodeParagraph, PassEvent } from '../decode/paragraph.ts';
import { attend, headsFor, isAbove } from './attend.ts';
import { arcCurve, type Box, type Curve } from './arcGeometry.ts';

const LIFETIME_MS = 600;
const ACCENT = '#FFB000';

type Live = { para: DecodeParagraph; from: number; to: number; w: number; above: boolean; born: number };

/** The word's box. A token that starts a line keeps its leading space on the previous line, so
 *  the .tok span's rect is a two-line union; the .tok-w child is the word alone. */
function boxOf(el: HTMLElement): Box {
  const r = (el.querySelector<HTMLElement>('.tok-w') ?? el).getBoundingClientRect();
  return { x: r.left, y: r.top, w: r.width, h: r.height };
}

export class ArcsOverlay {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null = null;
  private arcs: Live[] = [];
  private rng = createRng(0xa77e);
  private unsubs: (() => void)[] = [];
  private raf = 0;
  private dpr = 1;
  private onResize = () => this.resize();

  constructor() {
    const c = document.createElement('canvas');
    c.setAttribute('aria-hidden', 'true');
    c.style.cssText = 'position:fixed;top:0;left:0;pointer-events:none;z-index:5';
    document.body.appendChild(c);
    this.canvas = c;
    this.resize();
    this.unsubs.push(onSkip(() => this.clear()));
    window.addEventListener('resize', this.onResize);
  }

  attach(p: DecodeParagraph): void {
    this.unsubs.push(p.onPass((e) => this.onPass(e)));
  }

  /** Curve between two tokens from live rects, or null if either element is gone (rewind). */
  endpoints(p: DecodeParagraph, from: number, to: number, above = true): Curve | null {
    const a = p.tokenEl(from);
    const b = p.tokenEl(to);
    if (!a || !b) return null;
    return arcCurve(boxOf(a), boxOf(b), above);
  }

  destroy(): void {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.arcs = [];
    this.unsubs.forEach((u) => u());
    this.unsubs = [];
    window.removeEventListener('resize', this.onResize);
    this.canvas.remove();
  }

  private onPass(e: PassEvent): void {
    if (e.mode === 'fast' || isSkipped() || prefersReducedMotion()) return; // no arcs on regeneration
    const t = e.last;
    const tokens = e.para.tokens;
    if (t <= 0 || t >= tokens.length) return;
    const born = performance.now();
    for (const head of headsFor(window.innerWidth)) {
      for (const a of attend(head, t, tokens, this.rng)) {
        this.arcs.push({ para: e.para, from: t, to: a.j, w: a.w, above: isAbove(head), born });
      }
    }
    if (!this.raf) this.raf = requestAnimationFrame((n) => this.frame(n));
  }

  private clear(): void {
    this.arcs = [];
    this.ctx?.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  private resize(): void {
    this.dpr = window.devicePixelRatio || 1;
    this.canvas.style.width = `${window.innerWidth}px`;
    this.canvas.style.height = `${window.innerHeight}px`;
    this.canvas.width = Math.round(window.innerWidth * this.dpr);
    this.canvas.height = Math.round(window.innerHeight * this.dpr);
  }

  private frame(now: number): void {
    this.raf = 0;
    if (!this.ctx) {
      this.ctx = this.canvas.getContext('2d');
    }
    const ctx = this.ctx;
    if (!ctx) return;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    this.arcs = this.arcs.filter((a) => now - a.born < LIFETIME_MS);
    ctx.strokeStyle = ctx.fillStyle = ACCENT;
    for (const a of this.arcs) {
      const c = this.endpoints(a.para, a.from, a.to, a.above);
      if (!c) continue;
      const fade = 1 - Math.max(0, now - a.born) / LIFETIME_MS;
      ctx.globalAlpha = (0.25 + 0.5 * a.w) * fade;
      ctx.lineWidth = 0.6 + 0.6 * a.w;
      ctx.beginPath();
      ctx.moveTo(c[0], c[1]);
      ctx.bezierCurveTo(c[2], c[3], c[4], c[5], c[6], c[7]);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(c[6], c[7], 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (this.arcs.length) this.raf = requestAnimationFrame((n) => this.frame(n));
  }
}
