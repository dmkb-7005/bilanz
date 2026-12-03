import type { Collection, Payload, Versioned } from './records';

/*
 * Merge of two versions of the vault, record by record and collection by collection (docs/DATA-MODEL.md §3).
 * The later `updatedAt` wins; tombstones take part like any other version. Equal timestamps with different
 * content are resolved the same way on every device. Cross-record repairs (a balance whose source was deleted
 * elsewhere, duplicate labels) are added with the Sources screens in phase 2.
 */

/** JSON with sorted keys, so equal records always compare equal. */
export function canonical(entry: object): string {
  const record = entry as Record<string, unknown>;
  const sorted = Object.keys(record)
    .sort()
    .reduce<Record<string, unknown>>((acc, key) => {
      acc[key] = record[key];
      return acc;
    }, {});
  return JSON.stringify(sorted);
}

function newer<T extends Versioned>(a: T, b: T): T {
  const ta = Date.parse(a.updatedAt);
  const tb = Date.parse(b.updatedAt);
  if (ta !== tb) return ta > tb ? a : b;
  return canonical(a) <= canonical(b) ? a : b;
}

function sameSet(a: readonly object[], b: readonly object[]): boolean {
  if (a.length !== b.length) return false;
  const keys = new Set(a.map(canonical));
  return b.every((e) => keys.has(canonical(e)));
}

export interface ListMerge<T> {
  /** sorted by id */
  merged: T[];
  localChanged: boolean;
  remoteChanged: boolean;
}

export function mergeList<T extends Versioned>(local: readonly T[], remote: readonly T[]): ListMerge<T> {
  const byId = new Map<string, T>();
  for (const entry of [...local, ...remote]) {
    const existing = byId.get(entry.id);
    byId.set(entry.id, existing ? newer(existing, entry) : entry);
  }
  const merged = [...byId.values()].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return { merged, localChanged: !sameSet(merged, local), remoteChanged: !sameSet(merged, remote) };
}

export interface MergeResult {
  merged: Payload;
  /** the merged result differs from what this device had */
  localChanged: boolean;
  /** the merged result differs from the other copy, so it needs uploading */
  remoteChanged: boolean;
}

const COLLECTIONS: readonly Collection[] = ['sources', 'balances', 'notes', 'devices'];

export function mergePayloads(local: Payload, remote: Payload): MergeResult {
  const merged = { ...local };
  let localChanged = false;
  let remoteChanged = false;
  for (const c of COLLECTIONS) {
    const r = mergeList<Versioned>(local[c], remote[c]);
    (merged as Record<Collection, unknown>)[c] = r.merged;
    localChanged ||= r.localChanged;
    remoteChanged ||= r.remoteChanged;
  }
  return { merged, localChanged, remoteChanged };
}
