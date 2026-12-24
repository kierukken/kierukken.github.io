import { dot, type Demo, type Pen } from './demo.ts';

/** Speed of each tier, copied from Bloon.java. The tier is the balloon's hp. */
export const SPEEDS = [2, 3, 4, 6, 7, 4, 4, 2, 4, 4, 4, 4, 4, 4] as const;
export const TOP_TIER = SPEEDS.length - 1;
/** Pixels per second for one unit of speed. */
const PACE = 18;
const BURST_S = 0.6;
const MARGIN = 30;

type Leg = { from: number; length: number; a: [number, number]; b: [number, number] };

/** The track winds down the stage in three rows. */
function makeTrack(w: number, h: number): { length: number; at(d: number): [number, number] } {
  const [top, mid, low] = [h * 0.2, h * 0.5, h * 0.8];
  const points: [number, number][] = [[0, top], [w - MARGIN, top], [w - MARGIN, mid], [MARGIN, mid], [MARGIN, low], [w, low]];
  const legs: Leg[] = [];
  let length = 0;
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    legs.push({ from: length, length: l, a, b });
    length += l;
  }
  return {
    length,
    at(d) {
      const leg = legs.find((l) => d <= l.from + l.length) ?? legs[legs.length - 1];
      const t = Math.min(1, (d - leg.from) / leg.length);
      return [leg.a[0] + (leg.b[0] - leg.a[0]) * t, leg.a[1] + (leg.b[1] - leg.a[1]) * t];
    },
  };
}

export class BloonsDemo implements Demo {
  readonly label = 'A balloon made of dots follows a winding track. Each hit lowers its tier and changes its speed.';
  readonly note = "The speeds come from the game's code.";
  tier = TOP_TIER;
  distance = 150;
  private popped = false;
  private burst = 0;
  private x = 0;
  private y = 0;

  button = () => 'Hit it';
  status = () => (this.popped ? 'popped' : `tier ${this.tier} · speed ${SPEEDS[this.tier]}`);

  act(): void {
    if (this.burst > 0) return;
    this.popped = this.tier === 0;
    if (this.popped) this.burst = BURST_S;
    else this.tier--;
  }

  step(dt: number): void {
    if (this.burst > 0) {
      this.burst -= dt;
      if (this.burst <= 0) {
        this.next();
        this.popped = false;
        this.distance = 0;
      }
    } else this.distance += SPEEDS[this.tier] * PACE * dt;
  }

  settle(): void {
    if (this.burst > 0) this.next(); // still says "popped" until the next hit
  }

  private next(): void {
    this.burst = 0;
    this.tier = TOP_TIER;
  }

  private radius = () => 9 + this.tier * 0.8;

  hits(x: number, y: number): boolean {
    return Math.hypot(x - this.x, y - this.y) <= this.radius() + 10;
  }

  draw({ ctx, w, h, faint, acc }: Pen): void {
    const track = makeTrack(w, h);
    if (this.distance > track.length) this.distance = 0; // it got through: the next one starts
    for (let d = 0; d < track.length; d += 9) dot(ctx, ...track.at(d), 1.2, faint);
    if (this.burst > 0) {
      const r = (BURST_S - this.burst) * 60 + 4;
      for (let i = 0; i < 14; i++) dot(ctx, this.x + Math.cos((i / 14) * Math.PI * 2) * r, this.y + Math.sin((i / 14) * Math.PI * 2) * r, 2, acc);
      return;
    }
    [this.x, this.y] = track.at(this.distance);
    const r = this.radius();
    const n = Math.floor(r / 4);
    for (let i = -n; i <= n; i++)
      for (let j = -n; j <= n; j++) if (Math.hypot(i, j) * 4 <= r) dot(ctx, this.x + i * 4, this.y + j * 4, 1.6, acc);
  }
}
