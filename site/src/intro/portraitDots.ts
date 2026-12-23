import photoUrl from '../assets/portrait.webp';
import { makeGrid, type Grid, type Pixels } from './source.ts';

/** The picture's proportions. */
const PORTRAIT_W = 100;
const PORTRAIT_H = 112;

/** Dot diameter at full brightness, relative to the grid gap. The intro's shader uses it too. */
export const DOT_SCALE = 1.12;
/** A dot's visible radius, relative to its diameter: leaves room for a soft edge in the shader. */
export const DOT_RADIUS = 0.44;
/** Dots smaller than this are not drawn (px, diameter). */
export const DOT_MIN = 0.3;
/** On light pages with the portrait on top, the section links sit across the top of the header (see output.css). */
const LINKS_H = 56;

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/** Too little room above the name for a face to be recognisable (px). */
const MIN_BAND = 110;

/** Portrait above the text instead of beside it. The media query in base.css, so pass the window's inner size,
 *  which counts the scrollbar as media queries do. */
export function isStacked(w: number, h: number): boolean {
  return w < 820 || w < h;
}

export type Place = {
  x: number;
  y: number;
  width: number;
  height: number;
  /** 0..1: how strongly the dots show at a point, so they thin out before reaching the text. */
  fade(x: number, y: number): number;
};

/** Where the portrait goes in a header of this size: in the free band above the name, or beside the text (null). */
export function placePortrait(w: number, h: number, band: { top: number; bottom: number } | null): Place {
  if (band) {
    const height = Math.max(0, band.bottom - band.top) * 1.18;
    const width = (height * PORTRAIT_W) / PORTRAIT_H;
    return {
      x: (w - width) / 2,
      y: band.bottom - height * 0.92,
      width,
      height,
      fade: (_x, y) => clamp01((band.bottom - height * 0.02 - y) / (height * 0.18)),
    };
  }
  const width = Math.min((h * 1.22 * PORTRAIT_W) / PORTRAIT_H, w * 0.7);
  const height = (width * PORTRAIT_H) / PORTRAIT_W;
  return {
    x: w * 0.72 - width / 2,
    y: Math.max(-h * 0.04, h - height),
    width,
    height,
    fade: (x) => clamp01((x / w - 0.42) / 0.24),
  };
}

/**
 * The picture: 600×672, cut out. Grey is brightness; alpha is the person's outline, thinning out where
 * the shoulders meet the edges. Made from Charlie's photo; the original is not in the repo.
 */
const photo = new Image();
/** Resolves once the picture can be drawn; false if it can't be loaded. */
export const portraitReady: Promise<boolean> = new Promise((resolve) => {
  photo.onload = () => resolve(true);
  photo.onerror = () => resolve(false);
  photo.src = photoUrl;
});

/** Null until loaded. */
export function portraitImage(): HTMLImageElement | null {
  return photo.complete && photo.naturalWidth > 0 ? photo : null;
}

/** Dot value per cell. Bright parts get big dots on the dark page, and small ones on paper. */
export function cellsOf(px: Pixels, grid: Grid, light: boolean): Float32Array {
  const { cols, rows, gap } = grid;
  const out = new Float32Array(cols * rows);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      let tone = 0;
      let cover = 0;
      for (let y = r * gap; y < (r + 1) * gap; y++) {
        for (let x = c * gap; x < (c + 1) * gap; x++) {
          const i = (y * px.width + x) * 4;
          const a = px.data[i + 3];
          tone += px.data[i] * a;
          cover += a;
        }
      }
      tone /= gap * gap * 255 * 255;
      cover /= gap * gap * 255;
      out[r * cols + c] = light ? cover - tone * 0.95 : tone;
    }
  }
  return out;
}

/** Where the portrait is in the full header. Null when there is no room for a face. */
function fullPlace(hero: HTMLElement, light: boolean): Place | null {
  const { clientWidth: w, clientHeight: h } = hero;
  if (!isStacked(window.innerWidth, window.innerHeight)) return placePortrait(w, h, null);
  const name = hero.querySelector('h1')!;
  const band = { top: light ? LINKS_H : 0, bottom: name.getBoundingClientRect().top - hero.getBoundingClientRect().top };
  return band.bottom - band.top < MIN_BAND ? null : placePortrait(w, h, band);
}

/** The header's portrait on `grid`, whose origin is `scrollY` below the header's top. Null without canvas or layout. */
export function portraitCells(hero: HTMLElement, grid: Grid, light: boolean, scrollY = 0): Float32Array | null {
  const { clientWidth: w, clientHeight: h } = hero;
  const name = hero.querySelector('h1');
  const img = portraitImage();
  if (!w || !h || !name || !img || !grid.cols || !grid.rows) return null;
  const canvas = document.createElement('canvas');
  canvas.width = grid.cols * grid.gap;
  canvas.height = grid.rows * grid.gap;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  const at = fullPlace(hero, light);
  if (!at) return new Float32Array(grid.cols * grid.rows);
  ctx.drawImage(img, at.x, at.y - scrollY, at.width, at.height);
  const cells = cellsOf(ctx.getImageData(0, 0, canvas.width, canvas.height), grid, light);
  for (let i = 0; i < cells.length; i++) {
    if (cells[i] === 0) continue;
    const y = (Math.floor(i / grid.cols) + 0.5) * grid.gap + scrollY;
    cells[i] = y > h ? 0 : cells[i] * at.fade(((i % grid.cols) + 0.5) * grid.gap, y);
  }
  return cells;
}

/** A face with its own grid of dots, whose first dot is `off` gaps up and left of the picture's corner. */
type Face = Place & {
  gap: number;
  offX: number;
  offY: number;
  /** Below 1 brightens the darker parts, which are lost when the face is tiny. */
  gamma: number;
};

/** Dot spacing in the slim bar (px). */
const BAR_GAP = 2;
const BAR_GAMMA = 0.72;
/** The bar shows the head only: this share of the picture's width, from this corner (shares of its size). */
const BAR_CROP = { share: 0.66, x: 0.17, y: 0.03 };

/** The face in the bar, given the box it shows through. */
function barFace(box: { left: number; top: number; width: number; height: number }): Face {
  const width = box.width / BAR_CROP.share;
  const height = (width * PORTRAIT_H) / PORTRAIT_W;
  const inside = (x: number, y: number) =>
    x >= box.left && x <= box.left + box.width && y >= box.top && y <= box.top + box.height;
  return {
    x: box.left - BAR_CROP.x * width,
    y: box.top - BAR_CROP.y * height,
    width,
    height,
    gap: BAR_GAP,
    offX: 0,
    offY: 0,
    gamma: BAR_GAMMA,
    fade: (x, y) => (inside(x, y) ? 1 : 0),
  };
}

/** Draw a face cell by cell; one pixel of a tiny copy of the picture is one dot. */
function paintFace(ctx: CanvasRenderingContext2D, f: Face): void {
  const img = portraitImage();
  if (!img) return;
  const x0 = f.x - f.offX * f.gap;
  const y0 = f.y - f.offY * f.gap;
  const cols = Math.ceil(f.width / f.gap) + 2;
  const rows = Math.ceil(f.height / f.gap) + 2;
  const tiny = Object.assign(document.createElement('canvas'), { width: cols, height: rows });
  const t = tiny.getContext('2d', { willReadFrequently: true });
  if (!t) return;
  t.imageSmoothingQuality = 'high';
  t.drawImage(img, f.offX, f.offY, f.width / f.gap, f.height / f.gap);
  const d = t.getImageData(0, 0, cols, rows).data;
  ctx.beginPath();
  for (let i = 0; i < cols * rows; i++) {
    const x = x0 + ((i % cols) + 0.5) * f.gap;
    const y = y0 + (Math.floor(i / cols) + 0.5) * f.gap;
    const size = f.gap * DOT_SCALE * Math.sqrt((d[i * 4] / 255) ** f.gamma * (d[i * 4 + 3] / 255) * f.fade(x, y));
    if (size < DOT_MIN) continue;
    ctx.moveTo(x + size * DOT_RADIUS, y);
    ctx.arc(x, y, size * DOT_RADIUS, 0, Math.PI * 2);
  }
  ctx.fill();
}

export type Portrait = {
  /** Redraw for the header as it is now: full, or the slim bar's small face. */
  draw(): void;
  /** Where the full header's face is on screen. */
  place(): Face | null;
  /** Move the face from there to its place in the bar. Returns a stop, which shows the still one. */
  travel(from: Face | null, ms: number): () => void;
};

/** The still portrait: what the intro's dots hand over to, and all there is when no intro plays. */
export function mountPortrait(hero: HTMLElement): Portrait {
  const canvas = document.createElement('canvas');
  canvas.className = 'portrait';
  canvas.setAttribute('aria-hidden', 'true');
  hero.prepend(canvas);

  const size = (c: HTMLCanvasElement, w: number, h: number) => {
    const ctx = c.getContext('2d');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
    if (!ctx) return null;
    ctx.scale(dpr, dpr);
    ctx.fillStyle = getComputedStyle(canvas).color;
    return ctx;
  };
  const drawBar = () => {
    const { clientWidth: width, clientHeight: height } = canvas;
    const ctx = width ? size(canvas, width, height) : null;
    if (ctx) paintFace(ctx, barFace({ left: 0, top: 0, width, height }));
  };

  const draw = () => {
    if (document.documentElement.classList.contains('small')) return drawBar();
    const { clientWidth: w, clientHeight: h } = hero;
    const grid = makeGrid(w, h);
    const cells = portraitCells(hero, grid, document.documentElement.classList.contains('output'));
    const ctx = cells && size(canvas, w, h);
    if (!ctx) return;
    ctx.beginPath();
    cells.forEach((v, i) => {
      const size = grid.gap * DOT_SCALE * Math.sqrt(v);
      if (size < DOT_MIN) return;
      const r = size * DOT_RADIUS;
      const x = ((i % grid.cols) + 0.5) * grid.gap;
      const y = (Math.floor(i / grid.cols) + 0.5) * grid.gap;
      ctx.moveTo(x + r, y);
      ctx.arc(x, y, r, 0, Math.PI * 2);
    });
    ctx.fill();
  };
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(draw).observe(hero);
  void portraitReady.then(draw);
  void document.fonts?.ready.then(draw); // the name's place, and so the portrait's, depends on the font

  const place = (): Face | null => {
    const at = fullPlace(hero, false);
    if (!at) return null;
    const { gap } = makeGrid(hero.clientWidth, hero.clientHeight);
    const top = hero.getBoundingClientRect().top;
    const off = (v: number) => (((v % gap) + gap) % gap) / gap; // the full header's grid starts at its corner
    return { ...at, y: at.y + top, gap, offX: off(at.x), offY: off(at.y), gamma: 1, fade: (x, y) => at.fade(x, y - top) };
  };

  const travel = (from: Face | null, ms: number) => {
    const sheet = document.createElement('canvas');
    const [w, h] = [document.documentElement.clientWidth, window.innerHeight];
    const ctx = from && size(sheet, w, h);
    if (!from || !ctx) return () => {};
    sheet.className = 'portrait-move';
    sheet.setAttribute('aria-hidden', 'true');
    const to = barFace(canvas.getBoundingClientRect());
    canvas.style.visibility = 'hidden';
    hero.prepend(sheet);
    const t0 = performance.now();
    let raf = 0;
    const tick = () => {
      const p = clamp01((performance.now() - t0) / ms);
      const e = p < 0.5 ? 4 * p ** 3 : 1 - (2 - 2 * p) ** 3 / 2;
      const mix = (a: number, b: number) => a + (b - a) * e;
      ctx.clearRect(0, 0, w, h);
      const [x0, y0] = [mix(from.x, to.x), mix(from.y, to.y)];
      const [width, height] = [mix(from.width, to.width), mix(from.height, to.height)];
      // How strongly a point of the picture shows where the face sets off, and where it lands.
      const shows = (f: Face, u: number, v: number) => f.fade(f.x + u * f.width, f.y + v * f.height);
      const dim = 1 - 0.6 * Math.sin(Math.PI * e); // it passes behind the name and the buttons
      paintFace(ctx, {
        x: x0,
        y: y0,
        width,
        height,
        gap: mix(from.gap, to.gap),
        offX: mix(from.offX, 0),
        offY: mix(from.offY, 0),
        gamma: mix(from.gamma, to.gamma),
        fade: (x, y) => {
          const [u, v] = [(x - x0) / width, (y - y0) / height];
          return dim * mix(shows(from, u, v), shows(to, u, v));
        },
      });
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    tick();
    return () => {
      cancelAnimationFrame(raf);
      sheet.remove();
      canvas.style.visibility = '';
    };
  };
  return { draw, place, travel };
}
