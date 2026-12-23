export type Grid = { cols: number; rows: number; gap: number };
export type Pixels = { width: number; height: number; data: Uint8ClampedArray };
export type Box = { left: number; right: number; top: number; bottom: number };

/** Dot grid over the whole window; finer on phones, where the portrait is smaller. The still portrait uses the same one. */
export function makeGrid(w: number, h: number): Grid {
  const gap = w < 820 ? 4 : 6;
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

export type IntroImage = {
  px: Pixels;
  /** Each letter's box in the image. */
  boxes: Box[];
};

/** The name exactly where it is on the page, for the dots to settle into. Null without a 2D context or layout. */
export function introImage(
  h1: HTMLElement,
  letters: { char: string }[],
  rects: (DOMRect | null)[],
  w: number,
  h: number,
): IntroImage | null {
  if (rects.length === 0 || rects.some((r) => !r || r.width === 0)) return null;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  const cs = getComputedStyle(h1);
  ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  ctx.fillStyle = '#fff';
  ctx.textBaseline = 'alphabetic';
  const boxes = (rects as DOMRect[]).map((r, i) => {
    const m = ctx.measureText(letters[i].char);
    const baseline = r.top + (r.height - m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 + m.fontBoundingBoxAscent;
    ctx.save();
    // Canvas has no dependable font-stretch: squeeze each glyph to the width it has on the page.
    ctx.translate(r.left, baseline);
    ctx.scale(r.width / m.width, 1);
    ctx.fillText(letters[i].char, 0, 0);
    ctx.restore();
    // The ink's height, not the line's: the two lines of the name overlap otherwise.
    return { left: r.left, right: r.right, top: baseline - m.actualBoundingBoxAscent, bottom: baseline + m.actualBoundingBoxDescent };
  });
  return { px: ctx.getImageData(0, 0, w, h), boxes };
}
