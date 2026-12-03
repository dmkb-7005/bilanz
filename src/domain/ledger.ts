import { addMonths, monthDiff, prevMonth } from './months';
import { isTombstone, live, type Balance, type MonthNote, type Payload, type Source } from './records';
import { isActive, sortedSources } from './sources';

/*
 * The month table behind Overview, Month-end and Graph (DATA-MODEL §4). Pure; screens only render it.
 */

export interface Cell {
  balance: Balance;
  /** change against the source's previous month; null when that month has no value */
  delta: number | null;
}

export interface MonthRow {
  month: string;
  /** sources active in this month, in the user's order */
  activeIds: string[];
  /** active sources without a value */
  missingIds: string[];
  entered: number;
  complete: boolean;
  /** sum of the entered values; null when the month has none */
  total: number | null;
  /** total − previous month's total; null unless both months have values */
  delta: number | null;
  /** delta in % of |previous total|, 1 decimal; null when that total is 0 */
  deltaPct: number | null;
  /** change over 12 months, same rules */
  change12: number | null;
  /** one of the two compared months is incomplete */
  deltaIncomplete: boolean;
  change12Incomplete: boolean;
  note: MonthNote | null;
  cells: Map<string, Cell>;
}

export interface Ledger {
  sources: Source[];
  /** newest month first */
  rows: MonthRow[];
  byMonth: Map<string, MonthRow>;
}

/** Percentage change with one decimal; null when the base is 0. */
export function percentChange(delta: number, base: number): number | null {
  if (base === 0) return null;
  return Math.round((delta / Math.abs(base)) * 1000) / 10;
}

/**
 * Builds every month from the earliest to the latest value. `includeMonth` (e.g. the default Month-end month)
 * extends the span so a month without values yet still shows up.
 */
export function buildLedger(p: Payload, includeMonth?: string): Ledger {
  const sources = sortedSources(p);
  const sourceIds = new Set(sources.map((s) => s.id));
  const values = new Map<string, Balance>(); // `${sourceId}:${month}` = balance id
  let first: string | null = null;
  let last: string | null = null;
  for (const b of live<Balance>(p.balances)) {
    if (!sourceIds.has(b.sourceId)) continue;
    values.set(b.id, b);
    if (first === null || b.month < first) first = b.month;
    if (last === null || b.month > last) last = b.month;
  }
  if (includeMonth) {
    if (first === null || includeMonth < first) first = includeMonth;
    if (last === null || includeMonth > last) last = includeMonth;
  }
  const notes = new Map<string, MonthNote>();
  for (const n of p.notes) if (!isTombstone(n)) notes.set(n.id, n);

  const byMonth = new Map<string, MonthRow>();
  if (first === null || last === null) return { sources, rows: [], byMonth };

  const span = monthDiff(first, last);
  for (let i = 0; i <= span; i++) {
    const month = addMonths(first, i);
    const activeIds: string[] = [];
    const missingIds: string[] = [];
    const cells = new Map<string, Cell>();
    let total = 0;
    for (const s of sources) {
      const b = values.get(`${s.id}:${month}`);
      const active = isActive(s, month);
      if (active) activeIds.push(s.id);
      if (b) {
        const prev = values.get(`${s.id}:${prevMonth(month)}`);
        cells.set(s.id, { balance: b, delta: prev ? b.amountCents - prev.amountCents : null });
        total += b.amountCents;
      } else if (active) {
        missingIds.push(s.id);
      }
    }
    const entered = cells.size;
    byMonth.set(month, {
      month,
      activeIds,
      missingIds,
      entered,
      complete: missingIds.length === 0 && activeIds.length > 0,
      total: entered > 0 ? total : null,
      delta: null,
      deltaPct: null,
      change12: null,
      deltaIncomplete: false,
      change12Incomplete: false,
      note: notes.get(month) ?? null,
      cells,
    });
  }

  for (const row of byMonth.values()) {
    const prev = byMonth.get(prevMonth(row.month));
    if (row.total !== null && prev && prev.total !== null) {
      row.delta = row.total - prev.total;
      row.deltaPct = percentChange(row.delta, prev.total);
      row.deltaIncomplete = !row.complete || !prev.complete;
    }
    const yearAgo = byMonth.get(addMonths(row.month, -12));
    if (row.total !== null && yearAgo && yearAgo.total !== null) {
      row.change12 = row.total - yearAgo.total;
      row.change12Incomplete = !row.complete || !yearAgo.complete;
    }
  }

  const rows = [...byMonth.values()].reverse();
  return { sources, rows, byMonth };
}

/** Overview hero: the latest month with at least one value (SCOPE §5.1). */
export function heroRow(ledger: Ledger): MonthRow | null {
  return ledger.rows.find((r) => r.total !== null) ?? null;
}

export interface Point {
  month: string;
  cents: number;
}

/**
 * A graph series between two months (inclusive): `'total'` uses complete months only; a source id uses every
 * month with a value. Gaps stay gaps.
 */
export function seriesPoints(ledger: Ledger, key: 'total' | string, from: string, to: string): Point[] {
  const points: Point[] = [];
  for (const row of [...ledger.rows].reverse()) {
    if (row.month < from || row.month > to) continue;
    if (key === 'total') {
      if (row.complete && row.total !== null) points.push({ month: row.month, cents: row.total });
    } else {
      const cell = row.cells.get(key);
      if (cell) points.push({ month: row.month, cents: cell.balance.amountCents });
    }
  }
  return points;
}
