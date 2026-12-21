import { createRng } from '../core/rng.ts';
import { prefersReducedMotion } from '../core/motion.ts';
import { isSkipped, onSkip } from '../core/skip.ts';
import type { DecodeParagraph, PassEvent } from '../decode/paragraph.ts';
import type { Candidate } from '../decode/candidates.ts';
import { passDurationMs } from '../decode/timing.ts';
import { FADE_MS, SWEEP_MS, WEIGHT_LAYERS, flashTimes, layerGlow } from './flash.ts';
import { SIZES, forward, layoutNodes, makeWeights } from './forward.ts';

const W_PX = 360;
const H_PX = 250;
/** Only the newest flashes matter once fast mode stacks them up. */
const MAX_FLASHES = 12;
const STAGES = ['0', '1', '2', 'out'] as const;
const AMBER = '255,176,0';
const INK = '233,231,226';
const DIM = '138,138,134';
const NEG = '150,150,146';

/** One token running through the net. */
type Flash = { at: number; acts: number[][] };

function label(tok: string): string {
  return tok.replace(/^ /, '␣');
}

export class NetPanel {
  private weights: number[][][];
  private seed: number;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null;
  private hud: HTMLElement;
  private strip: HTMLElement | null;
  private stripDots: HTMLElement[] = [];
  private stripTok: HTMLElement | null = null;
  private nodes = layoutNodes(SIZES, W_PX, H_PX);
  /** Activations of the newest token: what the net rests on between flashes. */
  private acts: number[][] = [];
  private flashes: Flash[] = [];
  private passMs = 1;
  private cands: Candidate[] = [];
  private passes = 0;
  /** Passes per paragraph, counted for every pulse (shown or not), so pass and tokens always agree. */
  private passCount = new WeakMap<DecodeParagraph, number>();
  private pulsed = false;
  private tokens = 0;
  private accepted = 0;
  private stage = 0;
  private lastPara: DecodeParagraph | null = null;
  private idle = true;
  private reduced = prefersReducedMotion();
  private mq: MediaQueryList | null = null;
  private mobile = false;
  private t0 = 0;
  private raf = 0;
  private offSkip: () => void;
  private onMq = () => this.setMobile(this.mq!.matches);

  constructor(root: HTMLElement, opts: { seed: number }) {
    this.seed = opts.seed;
    this.weights = makeWeights(createRng(opts.seed));
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'net-canvas';
    this.canvas.setAttribute('aria-hidden', 'true');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = W_PX * dpr;
    this.canvas.height = H_PX * dpr;
    this.canvas.style.width = `${W_PX}px`;
    this.canvas.style.height = `${H_PX}px`;
    this.ctx = this.canvas.getContext('2d');
    this.ctx?.scale(dpr, dpr);
    this.hud = document.createElement('div');
    this.hud.className = 'net-hud';
    root.append(this.canvas, this.hud);

    this.strip = document.querySelector<HTMLElement>('.net-strip');
    if (this.strip) {
      this.strip.textContent = '';
      for (let i = 0; i < 4; i++) {
        const d = document.createElement('span');
        d.className = 'net-dot';
        this.strip.append(d);
        this.stripDots.push(d);
      }
      this.stripTok = document.createElement('span');
      this.stripTok.className = 'net-strip-tok';
      this.strip.append(this.stripTok);
    }
    if (typeof matchMedia === 'function') {
      this.mq = matchMedia('(max-width: 819px)');
      this.mobile = this.mq.matches;
      this.mq.addEventListener?.('change', this.onMq);
    }
    this.offSkip = onSkip(() => this.freeze());
    this.renderHud();
    this.draw(1);
  }

  setIdle(idle: boolean): void {
    this.idle = idle;
    if (!this.raf) this.draw(1); // a running loop lets the last flash fade out by itself
  }

  pulse(e: PassEvent): void {
    const n = (e.indices[0] === 0 ? 0 : (this.passCount.get(e.para) ?? 0)) + 1;
    this.passCount.set(e.para, n);
    // Several paragraphs can generate at once; show one so the HUD's counts stay coherent.
    if (this.lastPara && e.para !== this.lastPara && this.lastPara.state === 'generating') return;
    this.lastPara = e.para;
    this.pulsed = true;
    this.passes = n;
    this.tokens = e.last + 1;
    this.accepted = e.count;
    this.cands = e.candidates;
    const tokenActs = e.indices.map((i) => {
      const r = createRng((this.seed + this.passes * 7919 + i * 104729) >>> 0);
      return forward(this.weights, Array.from({ length: SIZES[0] }, () => r()));
    });
    this.acts = tokenActs[tokenActs.length - 1];
    this.idle = false;
    if (this.reduced || isSkipped()) {
      this.stage = 3;
      this.renderHud();
      this.draw(1);
      return;
    }
    this.t0 = performance.now();
    this.passMs = passDurationMs({ start: e.indices[0], count: e.count, rejected: e.rejected }, e.mode);
    flashTimes(this.t0, e.count, this.passMs).forEach((at, j) => this.flashes.push({ at, acts: tokenActs[j] }));
    this.flashes = this.flashes.slice(-MAX_FLASHES);
    this.stage = 0;
    this.renderHud();
    this.startLoop();
  }

  destroy(): void {
    this.stopLoop();
    this.offSkip();
    this.mq?.removeEventListener?.('change', this.onMq);
    this.canvas.remove();
    this.hud.remove();
    this.strip?.replaceChildren();
  }

  private freeze(): void {
    this.stopLoop();
    this.flashes = [];
    this.stage = 3;
    this.renderHud();
    this.draw(1);
  }

  private setMobile(m: boolean): void {
    this.mobile = m;
    this.draw(1);
  }

  private startLoop(): void {
    if (this.raf) return;
    const tick = (now: number) => {
      // rAF's timestamp can precede the performance.now() taken in pulse(): clamp to [0, 1].
      const p = Math.max(0, Math.min(1, (now - this.t0) / this.passMs));
      const s = Math.min(3, Math.floor(p * 4));
      if (s !== this.stage) {
        this.stage = s;
        this.renderHud();
      }
      if (p >= 1) this.idle = true; // the strip's layer dots go dark between passes
      this.flashes = this.flashes.filter((f) => now - f.at < SWEEP_MS + FADE_MS);
      this.draw(p, now);
      this.raf = p < 1 || this.flashes.length > 0 ? requestAnimationFrame(tick) : 0;
    };
    this.raf = requestAnimationFrame(tick);
  }

  private stopLoop(): void {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  private renderHud(): void {
    if (!this.pulsed) {
      this.hud.textContent = 'forward pass · idle';
      return;
    }
    this.hud.textContent = `pass ${this.passes} · tokens ${this.tokens} · accepted ${this.accepted}/4 · layer ${STAGES[this.stage]}`;
  }

  private draw(p: number, now = 0): void {
    this.drawStrip(p);
    const ctx = this.ctx;
    if (!ctx || this.mobile) return;
    ctx.clearRect(0, 0, W_PX, H_PX);
    const base = this.idle && this.acts.length === 0 ? 0.5 : 1;
    const winner = this.cands[0];
    for (let l = 0; l < SIZES.length - 1; l++) {
      const lit = this.flashes.map((f) => ({ a: f.acts[l], glow: layerGlow(now - f.at, l) })).filter((f) => f.glow > 0);
      // Dots ride the layer each sweep is currently crossing.
      const riding = this.flashes
        .map((f) => ({ a: f.acts[l], t: ((now - f.at) / SWEEP_MS) * WEIGHT_LAYERS - l }))
        .filter((f) => f.t >= 0 && f.t <= 1);
      for (let i = 0; i < SIZES[l]; i++) {
        const [x0, y0] = this.nodes[l][i];
        const rest = this.acts[l] ? 0.08 + 0.08 * this.acts[l][i] : 0;
        const flash = lit.reduce((m, f) => Math.max(m, f.glow * (0.25 + 0.4 * f.a[i])), 0);
        for (let j = 0; j < SIZES[l + 1]; j++) {
          const w = this.weights[l][i][j];
          const [x1, y1] = this.nodes[l + 1][j];
          const col = w >= 0 ? AMBER : NEG;
          const boost = Math.abs(w) * Math.max(rest, flash);
          ctx.strokeStyle = `rgba(${col},${(0.05 + Math.abs(w) * 0.1 + boost) * base})`;
          ctx.lineWidth = 0.4 + Math.abs(w) * 1.1;
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x1, y1);
          ctx.stroke();
          for (const { a, t } of riding) {
            if (a[i] * Math.abs(w) <= 0.45) continue;
            ctx.fillStyle = `rgba(${AMBER},0.9)`;
            ctx.beginPath();
            ctx.arc(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, 1.6, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }
    ctx.font = '11px "JetBrains Mono Variable", monospace';
    ctx.textBaseline = 'middle';
    for (let l = 0; l < SIZES.length; l++) {
      for (let i = 0; i < SIZES[l]; i++) {
        const [x, y] = this.nodes[l][i];
        const a = l < 4 ? (this.acts[l]?.[i] ?? 0) : 0;
        const isWin = l === 4 && i === 0 && !!winner;
        ctx.fillStyle = `rgba(${isWin ? AMBER : INK},${isWin ? 1 : (0.25 + a * 0.6) * base})`;
        ctx.beginPath();
        ctx.arc(x, y, isWin ? 3.2 : 2.2, 0, Math.PI * 2);
        ctx.fill();
        if (l === 4) {
          const c = this.cands[i];
          if (!c) continue;
          const lx = x + 10;
          ctx.fillStyle = `rgba(${i === 0 ? AMBER : DIM},1)`;
          ctx.textAlign = 'left';
          ctx.fillText(`${label(c.token).slice(0, 8)} ${(c.p * 100).toFixed(0)}%`, lx, y);
          if (i === 0) {
            ctx.fillStyle = `rgba(${AMBER},0.9)`;
            ctx.fillRect(lx, y + 8, Math.max(2, 70 * c.p), 2);
          }
        }
      }
    }
  }

  private drawStrip(p: number): void {
    if (!this.strip) return;
    const front = p * 4;
    this.stripDots.forEach((d, i) => d.classList.toggle('on', !this.idle && front >= i));
    const w = this.cands[0];
    if (this.stripTok) {
      this.stripTok.textContent = w ? `${label(w.token)} ${(w.p * 100).toFixed(0)}%` : '';
    }
  }
}
