/** The portrait is drawn in a 100 × 112 box. */
export const PORTRAIT_W = 100;
export const PORTRAIT_H = 112;

/**
 * Rough drawn portrait: fluffy perm, square glasses. Alpha is brightness (it becomes dot size), so a
 * darker shape first erases what is under it. Swap this for a photo by drawing the photo here.
 */
export function drawPortrait(ctx: CanvasRenderingContext2D, x: number, y: number, width: number): void {
  const k = width / PORTRAIT_W;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k, k);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const paint = (value: number, draw: () => void) => {
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = ctx.strokeStyle = '#fff';
    draw();
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = ctx.strokeStyle = `rgba(255,255,255,${value})`;
    draw();
  };
  const fill = (value: number, path: () => void) =>
    paint(value, () => {
      ctx.beginPath();
      path();
      ctx.fill();
    });
  const line = (value: number, w: number, path: () => void) =>
    paint(value, () => {
      ctx.lineWidth = w;
      ctx.beginPath();
      path();
      ctx.stroke();
    });

  // Shoulders and crew-neck top
  fill(0.34, () => {
    ctx.moveTo(6, 112);
    ctx.bezierCurveTo(8, 97, 22, 94, 38, 89);
    ctx.lineTo(62, 89);
    ctx.bezierCurveTo(78, 94, 92, 97, 94, 112);
  });
  // Neck, shaded under the jaw
  fill(0.6, () => {
    ctx.moveTo(40, 74);
    ctx.lineTo(60, 74);
    ctx.lineTo(62, 91);
    ctx.quadraticCurveTo(50, 98, 38, 91);
  });
  // Ears
  fill(0.62, () => ctx.ellipse(26.5, 55, 3.6, 6.5, 0, 0, Math.PI * 2));
  fill(0.62, () => ctx.ellipse(73.5, 55, 3.6, 6.5, 0, 0, Math.PI * 2));
  // Face
  fill(0.92, () => {
    ctx.moveTo(28, 40);
    ctx.bezierCurveTo(27, 60, 29, 70, 38, 79);
    ctx.quadraticCurveTo(50, 88, 62, 79);
    ctx.bezierCurveTo(71, 70, 73, 60, 72, 40);
    ctx.quadraticCurveTo(50, 22, 28, 40);
  });
  // Brows, eyes, nose, mouth
  line(0.2, 1.8, () => { ctx.moveTo(33.5, 46.5); ctx.quadraticCurveTo(39, 44.6, 45, 46.4); });
  line(0.2, 1.8, () => { ctx.moveTo(66.5, 46.5); ctx.quadraticCurveTo(61, 44.6, 55, 46.4); });
  for (const ex of [39.5, 60.5]) {
    line(0.1, 1.5, () => { ctx.moveTo(ex - 4.6, 55); ctx.quadraticCurveTo(ex, 51.6, ex + 4.6, 55); });
    fill(0, () => ctx.arc(ex, 55.4, 2.1, 0, Math.PI * 2));
  }
  line(0.5, 1.6, () => { ctx.moveTo(47, 66); ctx.quadraticCurveTo(50, 67.8, 53, 66); });
  line(0.2, 1.8, () => { ctx.moveTo(43.5, 73.5); ctx.quadraticCurveTo(50, 76.6, 56.5, 73.5); });
  // Square glasses
  for (const gx of [31, 52.5]) line(0, 2.4, () => ctx.roundRect(gx, 49, 16.5, 12.5, 2));
  line(0, 2.2, () => { ctx.moveTo(47.5, 53); ctx.lineTo(52.5, 53); });
  line(0, 2, () => { ctx.moveTo(31, 52); ctx.lineTo(26.5, 51.5); });
  line(0, 2, () => { ctx.moveTo(69, 52); ctx.lineTo(73.5, 51.5); });

  // Perm: short sides, volume on top, loose S-waves from the crown ending in a curled fringe
  fill(0.1, () => {
    ctx.moveTo(26, 50);
    ctx.bezierCurveTo(21, 42, 20, 31, 24, 23);
    ctx.bezierCurveTo(29, 12, 41, 8, 52, 9);
    ctx.bezierCurveTo(66, 9, 76, 17, 77.5, 28);
    ctx.bezierCurveTo(79, 36, 78, 44, 74, 50);
    ctx.lineTo(71.5, 41);
    ctx.quadraticCurveTo(67, 45, 62, 42.5);
    ctx.quadraticCurveTo(58, 44.5, 54, 40.5);
    ctx.quadraticCurveTo(49, 44.5, 44, 42);
    ctx.quadraticCurveTo(39, 45, 34.5, 42);
    ctx.quadraticCurveTo(31, 43.5, 28.5, 41);
  });
  // One lock: crown → tip, swinging out then curling back under. `s` is the side it curls to.
  const lock = (x0: number, y0: number, x1: number, y1: number, s: number, value: number, w: number) =>
    line(value, w, () => {
      const dx = x1 - x0;
      const dy = y1 - y0;
      ctx.moveTo(x0, y0);
      ctx.bezierCurveTo(x0 + dx * 0.1 + s * 6, y0 + dy * 0.2, x0 + dx * 0.6 - s * 5, y0 + dy * 0.45, x0 + dx * 0.85 + s * 1.5, y0 + dy * 0.72);
      ctx.quadraticCurveTo(x1 + s * 4.5, y1 - 1, x1 - s * 0.5, y1);
    });
  const locks: [number, number, number, number, number][] = [
    // sides
    [36, 13, 24.5, 34, -1], [64, 12, 75.5, 35, 1], [31, 19, 26, 45, -1], [69, 18, 74, 46, 1],
    // top and fringe, falling either side of an off-centre part
    [44, 10.5, 30, 37, -1], [46, 11.5, 36, 41.5, -1], [48, 12, 43, 41, -1], [52, 12, 49.5, 41.5, 1],
    [54, 12, 57, 40.5, 1], [57, 11.5, 63.5, 41, 1], [60, 11, 70, 38.5, 1],
  ];
  for (const [x0, y0, x1, y1, s] of locks) {
    lock(x0, y0, x1, y1, s, 0.08, 6);
    lock(x0 - 0.6, y0, x1 - 0.6, y1, s, 0.52, 1.5);
  }
  ctx.restore();
}
