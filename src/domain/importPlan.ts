import { changed, upsert } from './audit';
import { liveBalance, setBalance } from './entries';
import { isTombstone, MAX_CENTS, type Payload, type Source } from './records';
import { addSource, isActive, labelKey, nextColor, sortedSources } from './sources';

/*
 * Wide CSV import (SCOPE §5.6, DATA-MODEL §7): one row per month, one column per source. Two steps:
 * analyseImport() reads the rows and proposes what each column is; planImport() compares with the vault for
 * the summary and the differences review; applyImport() writes it as one change.
 */

// ---------- months and amounts ----------

const MONTH_NAMES: Record<string, number> = {};
const add = (n: number, ...names: string[]) => names.forEach((name) => (MONTH_NAMES[name] = n));
add(1, 'januar', 'jänner', 'jan', 'jän', 'january');
add(2, 'februar', 'feber', 'feb', 'february');
add(3, 'märz', 'maerz', 'mrz', 'mär', 'mar', 'march');
add(4, 'april', 'apr');
add(5, 'mai', 'may');
add(6, 'juni', 'jun', 'june');
add(7, 'juli', 'jul', 'july');
add(8, 'august', 'aug');
add(9, 'september', 'sep', 'sept');
add(10, 'oktober', 'okt', 'oct', 'october');
add(11, 'november', 'nov');
add(12, 'dezember', 'dez', 'dec', 'december');

const ym = (year: number, month: number): string | null =>
  year >= 1900 && year <= 2999 && month >= 1 && month <= 12 ? `${year}-${String(month).padStart(2, '0')}` : null;

/** The month of a date cell (the day is ignored). Null when it isn't one of the known formats. */
export function parseMonth(cell: string): string | null {
  const s = cell.trim().toLowerCase().replace(/\s+/g, ' ');
  let m = /^(?:\d{1,2}\.? )?([a-zäöü]+)\.? (\d{4})$/.exec(s); // "31. januar 2020", "januar 2020", "jan. 2020"
  if (m) {
    const n = MONTH_NAMES[m[1]!];
    return n ? ym(Number(m[2]), n) : null;
  }
  m = /^\d{1,2}\.(\d{1,2})\.(\d{4})$/.exec(s); // 31.01.2020
  if (m) return ym(Number(m[2]), Number(m[1]));
  m = /^(\d{1,2})[/.](\d{4})$/.exec(s); // 01/2020, 01.2020
  if (m) return ym(Number(m[2]), Number(m[1]));
  m = /^(\d{4})-(\d{2})(?:-\d{2})?$/.exec(s); // 2020-01, 2020-01-31
  if (m) return ym(Number(m[1]), Number(m[2]));
  return null;
}

export type AmountCell = { kind: 'value'; cents: number } | { kind: 'empty' } | { kind: 'invalid' };

/** German amounts: `12.345,00 €`, `-1.234,5`, `0,00`; empty or a lone `-` = empty (the plan imports it as €0,00). */
export function parseAmount(cell: string): AmountCell {
  let s = cell.replace(/€|EUR/gi, '').replace(/[\s  ]/g, '');
  if (s === '' || s === '-' || s === '−') return { kind: 'empty' };
  let negative = false;
  if (/^[-−]/.test(s)) {
    negative = true;
    s = s.slice(1);
  } else if (/-$/.test(s)) {
    negative = true;
    s = s.slice(0, -1);
  }
  if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$/.test(s) && !/^\d+(,\d{1,2})?$/.test(s)) return { kind: 'invalid' };
  const [whole, frac = ''] = s.replace(/\./g, '').split(',');
  const cents = Number(whole) * 100 + Number(frac.padEnd(2, '0'));
  if (!Number.isSafeInteger(cents) || cents > MAX_CENTS) return { kind: 'invalid' };
  return { kind: 'value', cents: negative && cents !== 0 ? -cents : cents };
}

// ---------- analysis ----------

export type ColumnRole = 'import' | 'skip';

export interface ImportColumn {
  /** 0-based index in the file */
  index: number;
  header: string;
  /** what the summary proposes */
  proposed: ColumnRole;
  /** why it is proposed to skip */
  skipReason: 'total' | 'delta' | 'no-name' | null;
  /** existing live source with the same label */
  sourceId: string | null;
}

export interface ImportRow {
  /** 1-based line in the file (header = 1) */
  line: number;
  month: string;
  cells: string[];
}

export interface SkippedRow {
  line: number;
  text: string;
  reason: 'not-a-month' | 'future';
}

export type ImportAnalysis =
  | { ok: true; columns: ImportColumn[]; rows: ImportRow[]; skippedRows: SkippedRow[]; totalColumn: number | null }
  | { ok: false; problem: 'no-rows' | 'no-columns' | 'duplicate-months'; detail: string };

const isTotalHeader = (h: string) => ['total', 'gesamt', 'summe', 'sum'].includes(labelKey(h));
const isDeltaHeader = (h: string) => labelKey(h).startsWith('delta');

export function analyseImport(rows: readonly string[][], p: Payload, currentMonth: string): ImportAnalysis {
  const header = rows[0] ?? [];
  const body = rows.slice(1);
  const width = Math.max(header.length, ...body.map((r) => r.length));
  const byLabel = new Map(sortedSources(p).map((s) => [labelKey(s.label), s.id]));
  const columns: ImportColumn[] = [];
  let totalColumn: number | null = null;
  for (let i = 1; i < width; i++) {
    const name = (header[i] ?? '').trim();
    const hasData = body.some((r) => (r[i] ?? '').trim() !== '');
    if (!name && !hasData) continue; // trailing empty columns
    const skipReason = !name ? 'no-name' : isTotalHeader(name) ? 'total' : isDeltaHeader(name) ? 'delta' : null;
    if (skipReason === 'total' && totalColumn === null) totalColumn = i;
    columns.push({ index: i, header: name, proposed: skipReason ? 'skip' : 'import', skipReason, sourceId: name ? byLabel.get(labelKey(name)) ?? null : null });
  }
  if (!columns.some((c) => c.proposed === 'import')) return { ok: false, problem: 'no-columns', detail: '' };

  const importRows: ImportRow[] = [];
  const skippedRows: SkippedRow[] = [];
  const seen = new Map<string, number>();
  const duplicates: string[] = [];
  body.forEach((cells, k) => {
    const line = k + 2;
    const text = (cells[0] ?? '').trim();
    const month = parseMonth(text);
    if (!month) return void skippedRows.push({ line, text, reason: 'not-a-month' });
    if (month > currentMonth) return void skippedRows.push({ line, text, reason: 'future' });
    const earlier = seen.get(month);
    if (earlier !== undefined) duplicates.push(`lines ${earlier} and ${line}`);
    seen.set(month, line);
    importRows.push({ line, month, cells });
  });
  if (duplicates.length) return { ok: false, problem: 'duplicate-months', detail: duplicates.join(', ') };
  if (importRows.length === 0) return { ok: false, problem: 'no-rows', detail: '' };
  return { ok: true, columns, rows: importRows.sort((a, b) => (a.month < b.month ? -1 : 1)), skippedRows, totalColumn };
}

// ---------- plan ----------

export interface PlannedValue {
  /** `${column index}:${month}`, the key for decisions */
  key: string;
  column: number;
  month: string;
  cents: number;
  status: 'new' | 'identical' | 'different';
  /** stored value for 'different' */
  existing: number | null;
}

export interface PlannedSource {
  column: number;
  label: string;
  /** existing source, or null for a new one */
  sourceId: string | null;
  firstMonth: string;
  lastMonth: string | null;
  /** existing source whose active range has to grow to take the values */
  widenTo: { firstMonth: string; lastMonth: string | null } | null;
  values: number;
}

export interface SkippedCell {
  line: number;
  header: string;
  text: string;
}

export interface TotalMismatch {
  line: number;
  month: string;
  sum: number;
  total: number;
}

export type ImportPlan =
  | {
      ok: true;
      firstMonth: string;
      lastMonth: string;
      months: number;
      sources: PlannedSource[];
      values: PlannedValue[];
      counts: { new: number; identical: number; different: number };
      skippedCells: SkippedCell[];
      /** empty cells imported as €0,00 */
      filledZeros: number;
      totalMismatches: TotalMismatch[];
      /** a Total column was found and checked */
      totalChecked: boolean;
    }
  | { ok: false; problem: 'duplicate-labels'; detail: string };

/** Compares the analysed file with the vault, for the chosen column roles. */
export function planImport(a: Extract<ImportAnalysis, { ok: true }>, roles: ReadonlyMap<number, ColumnRole>, p: Payload): ImportPlan {
  const columns = a.columns.filter((c) => (roles.get(c.index) ?? c.proposed) === 'import');
  const labels = new Map<string, string>();
  for (const c of columns) {
    const key = labelKey(c.header);
    const other = labels.get(key);
    if (other !== undefined) return { ok: false, problem: 'duplicate-labels', detail: `“${other}” and “${c.header}”` };
    labels.set(key, c.header);
  }
  const firstMonth = a.rows[0]!.month;
  const lastMonth = a.rows[a.rows.length - 1]!.month;
  const values: PlannedValue[] = [];
  const skippedCells: SkippedCell[] = [];
  const totalMismatches: TotalMismatch[] = [];
  const perColumn = new Map<number, string[]>();
  const byId = new Map(sortedSources(p).map((s) => [s.id, s]));
  let filledZeros = 0;
  // the Total column checks the sum only while it is skipped
  const totalColumn = a.totalColumn !== null && (roles.get(a.totalColumn) ?? 'skip') === 'skip' ? a.totalColumn : null;
  for (const row of a.rows) {
    let sum = 0;
    for (const c of columns) {
      const text = row.cells[c.index] ?? '';
      let amount = parseAmount(text);
      if (amount.kind === 'empty') {
        // an empty cell is a balance of €0,00 (user decision 2026-12-04), except outside an existing source's range
        const existing = c.sourceId ? byId.get(c.sourceId) : undefined;
        if (existing && !isActive(existing, row.month)) continue;
        amount = { kind: 'value', cents: 0 };
        filledZeros++;
      }
      if (amount.kind === 'invalid') {
        skippedCells.push({ line: row.line, header: c.header || `Column ${c.index + 1}`, text });
        continue;
      }
      sum += amount.cents;
      perColumn.set(c.index, [...(perColumn.get(c.index) ?? []), row.month]);
      const stored = c.sourceId ? liveBalance(p, c.sourceId, row.month) : null;
      values.push({
        key: `${c.index}:${row.month}`,
        column: c.index,
        month: row.month,
        cents: amount.cents,
        status: !stored ? 'new' : stored.amountCents === amount.cents ? 'identical' : 'different',
        existing: stored && stored.amountCents !== amount.cents ? stored.amountCents : null,
      });
    }
    if (totalColumn !== null) {
      const total = parseAmount(row.cells[totalColumn] ?? '');
      if (total.kind === 'value' && total.cents !== sum) totalMismatches.push({ line: row.line, month: row.month, sum, total: total.cents });
    }
  }
  const sources: PlannedSource[] = columns.map((c) => {
    const months = perColumn.get(c.index) ?? [];
    const first = months[0] ?? firstMonth;
    const last = months[months.length - 1] ?? lastMonth;
    const existing = c.sourceId ? byId.get(c.sourceId) ?? null : null;
    if (existing) {
      const outside = months.some((m) => !isActive(existing, m));
      const widenTo = outside
        ? { firstMonth: first < existing.firstMonth ? first : existing.firstMonth, lastMonth: existing.lastMonth !== null && last > existing.lastMonth ? last : existing.lastMonth }
        : null;
      return { column: c.index, label: existing.label, sourceId: existing.id, firstMonth: existing.firstMonth, lastMonth: existing.lastMonth, widenTo, values: months.length };
    }
    return { column: c.index, label: c.header, sourceId: null, firstMonth: first, lastMonth: last === lastMonth ? null : last, widenTo: null, values: months.length };
  });
  const counts = { new: 0, identical: 0, different: 0 };
  for (const v of values) counts[v.status]++;
  return { ok: true, firstMonth, lastMonth, months: a.rows.length, sources, values, counts, skippedCells, filledZeros, totalMismatches, totalChecked: totalColumn !== null };
}

// ---------- apply ----------

export type Decision = 'keep' | 'use';

/**
 * Writes the plan as one change: new sources, widened ranges, new values, and differing values the user chose to
 * replace ('use'; undecided = keep). Imported values: origin 'imported', no expression, audit = this device, now.
 */
export function applyImport(
  p: Payload,
  plan: Extract<ImportPlan, { ok: true }>,
  decisions: ReadonlyMap<string, Decision>,
  deviceId: string,
  now: Date,
  currentMonth: string,
  newId: () => string = () => crypto.randomUUID(),
): { payload: Payload; created: number; imported: number; replaced: number } {
  let next = p;
  const idForColumn = new Map<number, string>();
  let createdCount = 0;
  for (const s of plan.sources) {
    if (s.values === 0 && s.sourceId === null) continue; // a new column without any value: nothing to create
    if (s.sourceId) {
      idForColumn.set(s.column, s.sourceId);
      if (s.widenTo) {
        const current = next.sources.find((e) => e.id === s.sourceId);
        if (current && !isTombstone(current)) next = { ...next, sources: upsert(next.sources, changed<Source>(current, s.widenTo, deviceId, now)) };
      }
      continue;
    }
    const added = addSource(next, { label: s.label.slice(0, 60), color: nextColor(next), firstMonth: s.firstMonth, lastMonth: s.lastMonth, note: '' }, deviceId, now, newId());
    next = added.payload;
    idForColumn.set(s.column, added.source.id);
    createdCount++;
  }
  let imported = 0;
  let replaced = 0;
  for (const v of plan.values) {
    if (v.status === 'identical') continue;
    if (v.status === 'different' && decisions.get(v.key) !== 'use') continue;
    const sourceId = idForColumn.get(v.column);
    if (!sourceId) continue;
    next = setBalance(next, sourceId, v.month, { amountCents: v.cents, expression: '', origin: 'imported' }, deviceId, now, currentMonth);
    if (v.status === 'new') imported++;
    else replaced++;
  }
  return { payload: next, created: createdCount, imported, replaced };
}

/** For tests and the summary: a payload's sources by label (live only). */
export function sourceIdByLabel(p: Payload, label: string): string | null {
  return sortedSources(p).find((s) => labelKey(s.label) === labelKey(label))?.id ?? null;
}
