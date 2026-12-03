import { nextTimestamp, type Tombstone } from './records';

/*
 * Audit fields (docs/DATA-MODEL.md §2): every change records when and on which device. Pure helpers used by
 * every editing action, so no change can forget them.
 */

export interface Audited {
  id: string;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
}

export type Fields<T extends Audited> = Omit<T, 'createdAt' | 'createdBy' | 'updatedAt' | 'updatedBy'>;

/** A new record, created now on this device. */
export function created<T extends Audited>(fields: Fields<T>, deviceId: string, now: Date): T {
  const at = now.toISOString();
  return { ...fields, createdAt: at, createdBy: deviceId, updatedAt: at, updatedBy: deviceId } as T;
}

/** A change of an existing record: keeps createdAt/By, `updatedAt` always later than before. */
export function changed<T extends Audited>(record: T, changes: Partial<Fields<T>>, deviceId: string, now: Date): T {
  return { ...record, ...changes, updatedAt: nextTimestamp(now, record.updatedAt), updatedBy: deviceId };
}

/** Deletion: a tombstone, later than the record it replaces. */
export function deleted(record: { id: string; updatedAt: string }, deviceId: string, now: Date): Tombstone {
  return { id: record.id, deleted: true, updatedAt: nextTimestamp(now, record.updatedAt), updatedBy: deviceId };
}

/** Undo of a deletion: the original record again (createdAt/By kept), later than the tombstone. */
export function undeleted<T extends Audited>(original: T, tombstone: Tombstone, deviceId: string, now: Date): T {
  return { ...original, updatedAt: nextTimestamp(now, tombstone.updatedAt), updatedBy: deviceId };
}

/** Replaces the entry with the same id, or appends it. */
export function upsert<E extends { id: string }>(list: readonly E[], entry: E): E[] {
  const i = list.findIndex((e) => e.id === entry.id);
  if (i === -1) return [...list, entry];
  const copy = list.slice();
  copy[i] = entry;
  return copy;
}
