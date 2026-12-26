/** The co-op picker in Contact: pick a start and a length, see the months, email me about them. */

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'June', 'July', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec'] as const;
const YEARS = [2027, 2028] as const;
/** Months are counted from January of year 0, so a term is just a run of numbers. */
const at = (year: number, month: number) => year * 12 + month;

export type Start = { name: string; month: number; lengths: readonly number[] };
/** Keep in step with the paragraph above the picker (index.html). */
export const STARTS: readonly Start[] = [
  { name: 'May 2027', month: at(2027, 4), lengths: [4, 8, 12, 16] },
  { name: 'September 2027', month: at(2027, 8), lengths: [8, 12] },
];
const FALLBACK_LENGTH = 8;

const monthName = (m: number) => `${MONTHS[m % 12]} ${Math.floor(m / 12)}`;

/** "May 2027 to Aug 2027": the first and last month worked. */
export function termName(start: Start, length: number): string {
  return `${monthName(start.month)} to ${monthName(start.month + length - 1)}`;
}

/** The same length if that start allows it. */
export function lengthFor(start: Start, wanted: number): number {
  return start.lengths.includes(wanted) ? wanted : FALLBACK_LENGTH;
}

export function mailLink(address: string, start: Start, length: number): string {
  return `mailto:${address}?subject=${encodeURIComponent(`${length}-month co-op, ${termName(start, length)}`)}`;
}

function choices(label: string, id: string): { row: HTMLElement; group: HTMLElement } {
  const row = document.createElement('div');
  row.className = 'coop-row';
  row.innerHTML = `<span id="${id}">${label}</span><div class="coop-choices" role="group" aria-labelledby="${id}"></div>`;
  return { row, group: row.querySelector<HTMLElement>('.coop-choices')! };
}

function choice(text: string, onPick: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = text;
  b.addEventListener('click', onPick);
  return b;
}

export function mountCoop(host: HTMLElement): void {
  let start = STARTS[0];
  let length = FALLBACK_LENGTH;
  const starts = choices('Start', 'coop-start');
  const lengths = choices('Length', 'coop-length');
  const startButtons = STARTS.map((s) =>
    choice(s.name, () => {
      start = s;
      length = lengthFor(s, length);
      show();
    }),
  );
  const all = [...new Set(STARTS.flatMap((s) => s.lengths))].sort((a, b) => a - b);
  const lengthButtons = all.map((n) =>
    choice(`${n} months`, () => {
      length = n;
      show();
    }),
  );
  starts.group.append(...startButtons);
  lengths.group.append(...lengthButtons);

  // The dots repeat what the line below says, so screen readers skip them.
  const calendar = document.createElement('div');
  calendar.className = 'coop-years';
  calendar.setAttribute('aria-hidden', 'true');
  const dots: { el: HTMLElement; month: number }[] = [];
  for (const year of YEARS) {
    const row = document.createElement('div');
    row.className = 'coop-year';
    const name = document.createElement('span');
    name.textContent = String(year);
    const months = document.createElement('div');
    MONTHS.forEach((m, i) => {
      const cell = document.createElement('span');
      const el = document.createElement('i');
      cell.append(el, m[0]);
      months.append(cell);
      dots.push({ el, month: at(year, i) });
    });
    row.append(name, months);
    calendar.append(row);
  }

  const result = document.createElement('p');
  result.className = 'coop-result';
  result.setAttribute('aria-live', 'polite');
  const term = document.createElement('b');
  const months = document.createElement('span');
  result.append(term, ' ', months);
  const mail = document.createElement('a');
  mail.className = 'coop-mail';
  mail.textContent = 'Email me about this';
  const address = host.dataset.email!;

  function show(): void {
    startButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(STARTS[i] === start)));
    lengthButtons.forEach((b, i) => {
      b.hidden = !start.lengths.includes(all[i]);
      b.setAttribute('aria-pressed', String(all[i] === length));
    });
    for (const { el, month } of dots) {
      const n = month - start.month;
      el.classList.toggle('on', n >= 0 && n < length);
      el.style.setProperty('--n', String(Math.max(0, n))); // they light up in order
    }
    term.textContent = termName(start, length);
    months.textContent = `${length} months`;
    mail.href = mailLink(address, start, length);
  }
  show();
  host.replaceChildren(starts.row, lengths.row, calendar, result, mail);
  host.hidden = false;
}
