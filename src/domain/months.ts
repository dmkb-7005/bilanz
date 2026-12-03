/*
 * Calendar months as `YYYY-MM` strings (docs/DATA-MODEL.md §4). Pure; no time zones involved.
 */

const NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function monthOf(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function parts(m: string): [number, number] {
  const [y, mo] = m.split('-').map(Number);
  return [y ?? 0, mo ?? 1];
}

/** `add('2026-12', 1)` → `'2027-01'`; negative k goes back. */
export function addMonths(m: string, k: number): string {
  const [y, mo] = parts(m);
  const index = y * 12 + (mo - 1) + k;
  const year = Math.floor(index / 12);
  return `${year}-${String(index - year * 12 + 1).padStart(2, '0')}`;
}

export const prevMonth = (m: string) => addMonths(m, -1);
export const nextMonth = (m: string) => addMonths(m, 1);

/** Months from a to b (b − a). */
export function monthDiff(a: string, b: string): number {
  const [ya, ma] = parts(a);
  const [yb, mb] = parts(b);
  return (yb - ya) * 12 + (mb - ma);
}

/** "November 2026" */
export function monthLabel(m: string): string {
  const [y, mo] = parts(m);
  return `${NAMES[mo - 1] ?? '?'} ${y}`;
}

/** Balances are month-end values, so Month-end opens on the previous calendar month (SCOPE §5.2). */
export function defaultMonthEnd(today: Date): string {
  return prevMonth(monthOf(today));
}
