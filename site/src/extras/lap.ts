/** A lap of the page: scrolling drives a car round a circuit, with a time for each section. */

/** An invented circuit, drawn once in each place it appears. */
const TRACK =
  'M70 210 L250 210 Q300 210 296 168 Q292 132 330 128 L420 122 Q470 118 466 78 Q462 38 412 42 L300 50 Q262 54 250 88 Q236 126 196 116 L130 98 Q88 88 60 118 Q24 156 34 186 Q42 210 70 210 Z';
/** Nobody reads a section faster than this: they jumped past it. */
export const CUT_MS = 500;
const TICK_MS = 100;
/** A section is over once the next one reaches this far up the screen. */
const LINE = 0.5;

export function formatLap(ms: number): string {
  const tenths = Math.floor(ms / 100); // cut, not rounded, so 59.96 s never reads 0:60.0
  return `${Math.floor(tenths / 600)}:${String(Math.floor(tenths / 10) % 60).padStart(2, '0')}.${tenths % 10}`;
}

export function sectorText(ms: number | null): string {
  if (ms === null) return '–';
  return ms < CUT_MS ? 'cut the corner' : formatLap(ms);
}

/** Times only the moments the page is being looked at. */
export class LapClock {
  /** Time on the clock when each finished sector ended. */
  readonly ends: number[] = [];
  private elapsed = 0;
  private last: number | null = null;
  private wasVisible = true;

  constructor(readonly sectors: number) {}

  get started(): boolean {
    return this.last !== null;
  }
  get done(): boolean {
    return this.ends.length === this.sectors;
  }
  get time(): number {
    return this.done ? this.ends[this.sectors - 1] : this.elapsed;
  }

  start(now: number): void {
    this.last ??= now;
  }

  /** `passed`: how many sectors the reader is past. A finished sector stays finished when they scroll back. */
  tick(now: number, visible: boolean, passed: number): void {
    if (this.last === null || this.done) return;
    // Visible at both ends: a tab that slept through its ticks must not count the gap on waking.
    if (visible && this.wasVisible) this.elapsed += now - this.last;
    this.wasVisible = visible;
    this.last = now;
    while (this.ends.length < Math.min(passed, this.sectors)) this.ends.push(this.elapsed);
  }

  sector(i: number): number | null {
    return i < this.ends.length ? this.ends[i] - (this.ends[i - 1] ?? 0) : null;
  }
}

function drawTrack(host: HTMLElement): (share: number) => void {
  host.innerHTML = `<svg viewBox="20 24 460 204"><path class="lap-road" d="${TRACK}"/><path class="lap-done" d="${TRACK}"/><circle class="lap-car" r="10"/></svg>`;
  const line = host.querySelector<SVGPathElement>('.lap-done')!;
  const car = host.querySelector<SVGCircleElement>('.lap-car')!;
  const length = line.getTotalLength();
  return (share) => {
    line.style.strokeDasharray = `${share * length} ${length}`;
    const { x, y } = line.getPointAtLength(share * length);
    car.setAttribute('cx', String(x));
    car.setAttribute('cy', String(y));
  };
}

/** Sectors, in page order: each runs until the next one starts, and the last until this section. */
const SECTORS: readonly [id: string, name: string][] = [
  ['about', 'About'],
  ['research', 'Research'],
  ['next', 'Projects'],
  ['skills', 'Skills'],
  ['contact', 'Contact'],
];

export function mountLap(section: HTMLElement): void {
  const ends = [...SECTORS.slice(1).map(([id]) => document.getElementById(id)!), section];
  section.hidden = false; // before measuring: not every browser measures a line that isn't on the page
  const drawBig = drawTrack(section.querySelector<HTMLElement>('.lap-track')!);
  const corner = document.createElement('div');
  corner.className = 'lap-corner';
  corner.setAttribute('aria-hidden', 'true'); // the table at the end says it all
  document.body.append(corner);
  const drawSmall = drawTrack(corner);
  const running = document.createElement('span');
  corner.append(running);
  const total = section.querySelector<HTMLElement>('.lap-total')!;
  const cells = SECTORS.map(([, name]) => {
    const row = section.querySelector('tbody')!.insertRow();
    const th = document.createElement('th');
    th.scope = 'row';
    th.textContent = name;
    row.append(th);
    return row.insertCell();
  });

  const clock = new LapClock(SECTORS.length);
  const put = (el: HTMLElement, text: string) => el.textContent !== text && (el.textContent = text);
  const update = () => {
    const max = document.documentElement.scrollHeight - innerHeight;
    const share = max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0;
    const passed = share > 0.995 ? ends.length : ends.filter((e) => e.getBoundingClientRect().top < innerHeight * LINE).length;
    clock.tick(performance.now(), !document.hidden, passed);
    drawBig(share);
    drawSmall(share);
    put(running, formatLap(clock.time));
    put(total, clock.done ? formatLap(clock.time) : 'Still racing');
    cells.forEach((c, i) => put(c, sectorText(clock.sector(i))));
  };
  let timer = 0;
  let frame = 0;
  const onScroll = () => {
    if (!clock.started) {
      clock.start(performance.now());
      corner.classList.add('is-on');
      timer = window.setInterval(() => {
        update();
        if (clock.done) clearInterval(timer);
      }, TICK_MS);
    }
    frame ||= requestAnimationFrame(() => {
      frame = 0;
      update();
    });
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  document.addEventListener('visibilitychange', update); // so time away is never counted
  update();
}
