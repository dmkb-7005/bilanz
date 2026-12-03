import { changed, created, deleted, undeleted, upsert } from './audit';
import { prevMonth } from './months';
import { balanceId, isTombstone, LIMITS, nextTimestamp, type Balance, type MonthNote, type Payload, type Source } from './records';
import { isActive } from './sources';

/*
 * Month-end edits (SCOPE §5.2): set, carry over and clear a balance; the month note; device names.
 * Each returns the new payload (the same object when nothing changes).
 */

export type BalanceProblem = 'no-source' | 'inactive' | 'future';

/** Can a value be entered for this source and month? `currentMonth` = this month (no future months). */
export function balanceProblem(p: Payload, sourceId: string, month: string, currentMonth: string): BalanceProblem | null {
  const s = p.sources.find((e) => e.id === sourceId);
  if (!s || isTombstone(s)) return 'no-source';
  if (month > currentMonth) return 'future';
  if (!isActive(s, month)) return 'inactive';
  return null;
}

export function liveBalance(p: Payload, sourceId: string, month: string): Balance | null {
  const b = p.balances.find((e) => e.id === balanceId(sourceId, month));
  return b && !isTombstone(b) ? b : null;
}

export interface BalanceValue {
  amountCents: number;
  expression: string;
  origin: Balance['origin'];
}

/** Sets a value (new or changed). Unchanged amount and expression → no change, no sync. */
export function setBalance(p: Payload, sourceId: string, month: string, value: BalanceValue, deviceId: string, now: Date, currentMonth: string): Payload {
  const problem = balanceProblem(p, sourceId, month, currentMonth);
  if (problem) throw new Error(`Can't set this value (${problem})`);
  const id = balanceId(sourceId, month);
  const existing = p.balances.find((e) => e.id === id);
  if (existing && !isTombstone(existing)) {
    if (existing.amountCents === value.amountCents && existing.expression === value.expression && existing.origin === value.origin) return p;
    return { ...p, balances: upsert(p.balances, changed(existing, value, deviceId, now)) };
  }
  const fresh = created<Balance>({ id, sourceId, month, ...value }, deviceId, now);
  // after a tombstone the new value must still be later than the deletion
  const balance = existing ? { ...fresh, updatedAt: nextTimestamp(now, existing.updatedAt) } : fresh;
  return { ...p, balances: upsert(p.balances, balance) };
}

/** "Same as last month": the previous month's amount, marked as carried over. Null when there's nothing to carry. */
export function carryOver(p: Payload, sourceId: string, month: string, deviceId: string, now: Date, currentMonth: string): Payload | null {
  const previous = liveBalance(p, sourceId, prevMonth(month));
  if (!previous) return null;
  return setBalance(p, sourceId, month, { amountCents: previous.amountCents, expression: '', origin: 'carried' }, deviceId, now, currentMonth);
}

/** Clears a value and returns the undo (restores it unless it changed meanwhile). */
export function clearBalance(p: Payload, sourceId: string, month: string, deviceId: string, now: Date): { payload: Payload; undo: (q: Payload, now: Date) => Payload } {
  const b = liveBalance(p, sourceId, month);
  if (!b) return { payload: p, undo: (q) => q };
  const tomb = deleted(b, deviceId, now);
  return {
    payload: { ...p, balances: upsert(p.balances, tomb) },
    undo: (q, later) => {
      const current = q.balances.find((e) => e.id === b.id);
      if (!current || !isTombstone(current) || current.updatedAt !== tomb.updatedAt) return q;
      return { ...q, balances: upsert(q.balances, undeleted(b, tomb, deviceId, later)) };
    },
  };
}

export function monthNote(p: Payload, month: string): MonthNote | null {
  const n = p.notes.find((e) => e.id === month);
  return n && !isTombstone(n) ? n : null;
}

/** Saves the month's note; an empty text deletes it. Text is trimmed and cut at the limit. */
export function setMonthNote(p: Payload, month: string, text: string, deviceId: string, now: Date): Payload {
  const value = text.trim().slice(0, LIMITS.monthNote);
  const existing = p.notes.find((e) => e.id === month);
  const current = existing && !isTombstone(existing) ? existing : null;
  if (value === '') return current ? { ...p, notes: upsert(p.notes, deleted(current, deviceId, now)) } : p;
  if (current) return current.text === value ? p : { ...p, notes: upsert(p.notes, changed(current, { text: value }, deviceId, now)) };
  const fresh = created<MonthNote>({ id: month, text: value }, deviceId, now);
  return { ...p, notes: upsert(p.notes, existing ? { ...fresh, updatedAt: nextTimestamp(now, existing.updatedAt) } : fresh) };
}

/** Renames a device (Settings › This device). */
export function renameDevice(p: Payload, deviceId: string, name: string, now: Date): Payload {
  const value = name.trim().slice(0, LIMITS.deviceName);
  const d = p.devices.find((e) => e.id === deviceId);
  if (!value || !d || d.name === value) return p;
  return { ...p, devices: upsert(p.devices, { ...d, name: value, updatedAt: nextTimestamp(now, d.updatedAt) }) };
}

/** Name for an audit line; ids of devices no longer known show as "Unknown device". */
export function deviceName(p: Payload, deviceId: string): string {
  return p.devices.find((d) => d.id === deviceId)?.name ?? 'Unknown device';
}

/** Live sources keyed by id (for lookups in screens). */
export function sourceMap(p: Payload): Map<string, Source> {
  const m = new Map<string, Source>();
  for (const s of p.sources) if (!isTombstone(s)) m.set(s.id, s);
  return m;
}
