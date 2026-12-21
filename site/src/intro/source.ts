import { PORTRAIT_H, PORTRAIT_W, drawPortrait } from './portrait.ts';

export type Grid = { cols: number; rows: number; gap: number };
export type Pixels = { width: number; height: number; data: Uint8ClampedArray };
export type Box = { left: number; right: number; top: number; bottom: number };

/** Dot grid over the whole window; finer on phones, where the portrait is smaller. */
export function makeGrid(w: number, h: number): Grid {
  const gap = w < 820 ? 4 : 5;
  return { cols: Math.floor(w / gap), rows: Math.floor(h / gap), gap };
}

/** Mean alpha (0..1) of the pixels under each dot, row by row. */
export function sampleTargets(px: Pixels, grid: Grid): Float32Array {
  const { cols, rows, gap } = grid;
  const out = new Float32Array(cols * rows);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      let sum = 0;
      for (let y = r * gap; y < (r + 1) * gap; y++) {
        for (let x = c * gap; x < (c + 1) * gap; x++) sum += px.data[(y * px.width + x) * 4 + 3];
      }
      out[r * cols + c] = sum / (gap * gap * 255);
    }
  }
  return out;
}

/** Index of the letter whose box holds each dot's centre, else -1. */
export function letterOf(grid: Grid, boxes: Box[]): Float32Array {
  const { cols, rows, gap } = grid;
  const out = new Float32Array(cols * rows).fill(-1);
  boxes.forEach((b, i) => {
    for (let r = 0; r < rows; r++) {
      const y = (r + 0.5) * gap;
      if (y < b.top || y >= b.bottom) continue;
      for (let c = 0; c < cols; c++) {
        const x = (c + 0.5) * gap;
        if (x >= b.left && x < b.right) out[r * cols + c] = i;
      }
    }
  });
  return out;
}

/** Height not covered by the phone's bottom bars (28 px strip + 48 px buttons, see ui.css). */
export function usableHeight(w: number, h: number): number {
  return w < 820 ? h - 76 : h;
}

/** Portrait centred on screen with the name centred beneath it. */
export function introLayout(w: number, h: number, nameW: number, nameH: number) {
  const margin = h * 0.06;
  const space = h * 0.02;
  const height = Math.max(0, Math.min(h - 2 * margin - space - nameH, (w * 0.8 * PORTRAIT_H) / PORTRAIT_W));
  const width = (height * PORTRAIT_W) / PORTRAIT_H;
  const y = (h - height - space - nameH) / 2;
  return {
    portrait: { x: (w - width) / 2, y, width, height },
    name: { x: (w - nameW) / 2, y: y + height + space },
  };
}

export type IntroImage = {
  px: Pixels;
  /** Each letter's box in the image. */
  boxes: Box[];
  /** Translation from the name in the image to the real heading. */
  shift: { x: number; y: number };
};

/** The one picture the dots settle into. Null without a 2D context or layout. */
export function introImage(
  h1: HTMLElement,
  letters: { char: string }[],
  rects: (DOMRect | null)[],
  w: number,
  h: number,
): IntroImage | null {
  if (rects.length === 0 || rects.some((r) => !r || r.width === 0)) return null;
  const rs = rects as DOMRect[];
  const left = Math.min(...rs.map((r) => r.left));
  const top = Math.min(...rs.map((r) => r.top));
  const nameW = Math.max(...rs.map((r) => r.right)) - left;
  const nameH = Math.max(...rs.map((r) => r.bottom)) - top;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  const at = introLayout(w, usableHeight(w, h), nameW, nameH);
  drawPortrait(ctx, at.portrait.x, at.portrait.y, at.portrait.width);

  const shift = { x: left - at.name.x, y: top - at.name.y };
  const cs = getComputedStyle(h1);
  ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  ctx.fillStyle = '#fff';
  ctx.textBaseline = 'alphabetic';
  const boxes = rs.map((r, i) => {
    const x = r.left - shift.x;
    const y = r.top - shift.y;
    const m = ctx.measureText(letters[i].char);
    ctx.save();
    // Canvas has no dependable font-stretch: squeeze each glyph to the width it has on the page.
    ctx.translate(x, y + (r.height - m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 + m.fontBoundingBoxAscent);
    ctx.scale(r.width / m.width, 1);
    ctx.fillText(letters[i].char, 0, 0);
    ctx.restore();
    return { left: x, right: x + r.width, top: y, bottom: y + r.height };
  });
  return { px: ctx.getImageData(0, 0, w, h), boxes, shift };
}
