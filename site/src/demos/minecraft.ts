import { dot, type Demo, type Pen } from './demo.ts';

export type Check = 'up' | 'failed' | 'restarting';
/** Seconds here between two checks; on the server it is 10. */
export const CHECK_S = 0.6;
const SHOWN = 24;
/** Dots stacked for each result: the height tells them apart, not only the colour. */
const DOTS: Record<Check, number> = { up: 10, failed: 1, restarting: 5 };

export class MinecraftDemo implements Demo {
  readonly label = 'A row of server health checks, one bar each. A failed check is short, and the bars return to full height after a restart.';
  readonly note = 'Sped up: each bar is one 10-second check.';
  checks: Check[] = Array.from({ length: SHOWN }, () => 'up');
  private crashed = false;
  private text = 'server up';
  private clock = 0;

  button = () => 'Crash it';
  status = () => this.text;

  act(): void {
    if (this.crashed || this.last() !== 'up') return;
    this.crashed = true;
    this.text = 'server down';
  }

  step(dt: number): void {
    this.clock += dt;
    while (this.clock >= CHECK_S) {
      this.clock -= CHECK_S;
      this.check();
    }
  }

  settle(): void {
    while (this.crashed || this.last() !== 'up') this.check();
  }

  private last = () => this.checks[this.checks.length - 1];

  private check(): void {
    let result: Check = 'up';
    if (this.crashed) {
      result = 'failed';
      this.crashed = false;
      this.text = 'check failed, restarting';
    } else if (this.last() === 'failed') result = 'restarting';
    else if (this.last() === 'restarting') this.text = 'server up again';
    this.checks = [...this.checks.slice(1), result];
  }

  draw({ ctx, w, h, ink, acc, fail }: Pen): void {
    const gap = w / SHOWN;
    const rise = (h - 40) / DOTS.up;
    this.checks.forEach((c, i) => {
      const colour = c === 'failed' ? fail : c === 'restarting' || i === SHOWN - 1 ? acc : ink;
      for (let j = 0; j < DOTS[c]; j++) dot(ctx, (i + 0.5) * gap, h - 20 - j * rise, c === 'failed' ? 4 : 2.6, colour);
    });
  }
}
