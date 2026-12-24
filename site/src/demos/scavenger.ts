import { dot, type Demo, type Pen } from './demo.ts';

/** Items in one hunt, as in the app's create-game form. */
export const ITEMS = 3;
/** Where the player starts, then the items, as shares of the stage. */
const PLACES: readonly [number, number][] = [[0.08, 0.8], [0.34, 0.24], [0.62, 0.72], [0.9, 0.28]];
const WALK_S = 1.1;

export class ScavengerDemo implements Demo {
  readonly label = 'A player walks between three hidden items. Finding one and entering its code unlocks the next riddle.';
  readonly note = 'Three items per hunt, as in the app.';
  found = 0;
  private walk = 0;

  button = () => (this.found === ITEMS ? 'Start again' : 'Find the item');

  status(): string {
    if (this.walk > 0) return 'following the riddle';
    if (this.found === ITEMS) return 'hunt finished';
    return this.found === 0 ? `riddle 1 of ${ITEMS}` : `code accepted · riddle ${this.found + 1} of ${ITEMS}`;
  }

  act(): void {
    if (this.walk > 0) return;
    if (this.found === ITEMS) this.found = 0;
    else this.walk = WALK_S;
  }

  step(dt: number): void {
    if (this.walk <= 0) return;
    this.walk -= dt;
    if (this.walk <= 0) this.settleWalk();
  }

  settle(): void {
    if (this.walk > 0) this.settleWalk();
  }

  private settleWalk(): void {
    this.walk = 0;
    this.found++;
  }

  draw({ ctx, w, h, ink, faint, acc }: Pen): void {
    const at = ([x, y]: readonly [number, number]): [number, number] => [x * w, y * h];
    for (let i = 0; i < ITEMS; i++) {
      const [a, b] = [at(PLACES[i]), at(PLACES[i + 1])];
      const n = Math.floor(Math.hypot(b[0] - a[0], b[1] - a[1]) / 10);
      for (let j = 1; j < n; j++) dot(ctx, a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n, 1.2, i < this.found ? acc : faint);
    }
    // Items: a ring of dots, filled in once found.
    for (let i = 1; i <= ITEMS; i++) {
      const [x, y] = at(PLACES[i]);
      const got = i <= this.found;
      for (let k = 0; k < 12; k++) dot(ctx, x + Math.cos((k / 12) * Math.PI * 2) * 13, y + Math.sin((k / 12) * Math.PI * 2) * 13, 1.6, got ? acc : ink);
      if (got) for (const [p, q] of [[0, 0], [5, 0], [-5, 0], [0, 5], [0, -5]]) dot(ctx, x + p, y + q, 1.6, acc);
    }
    const a = at(PLACES[this.found]);
    const b = at(PLACES[Math.min(this.found + 1, ITEMS)]);
    const t = this.walk > 0 ? 1 - this.walk / WALK_S : 0;
    dot(ctx, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, 5, ink);
  }
}
