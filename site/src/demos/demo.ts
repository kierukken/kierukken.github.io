/** What a demo draws with. Sizes are CSS pixels; colours follow the page's look. */
export type Pen = {
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
  ink: string;
  faint: string;
  acc: string;
  fail: string;
};

/** A small animation of how a project really works. Rules live in these objects; stage.ts puts them on the page. */
export type Demo = {
  /** Describes the picture for screen readers. */
  readonly label: string;
  /** Says what is real, or simplified, about it. */
  readonly note: string;
  button(): string;
  status(): string;
  /** The button was pressed. */
  act(): void;
  /** Time passes, in seconds. */
  step(dt: number): void;
  /** Reduced motion: go straight to where the last press leads. */
  settle(): void;
  draw(pen: Pen): void;
  /** Is this point something to press? */
  hits?(x: number, y: number): boolean;
};

export function dot(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, colour: string): void {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}
