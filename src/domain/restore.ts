import { canonical } from './merge';
import { counts, isTombstone, lastChange, nextTimestamp, type Collection, type Payload, type Tombstone, type Versioned } from './records';

/*
 * Restore (SCOPE §5.4, ARCHITECTURE §5.7): the vault's data becomes exactly the backup's, as one ordinary change.
 * Every record that differs gets a fresh `updatedAt` and every record not in the backup a fresh tombstone, so the
 * result wins the merge on every other device and syncs without prompts. Devices are kept (they only name
 * devices in audit lines).
 */

export interface RestorePlan {
  backup: ReturnType<typeof counts>;
  current: ReturnType<typeof counts>;
  /** records in the vault now that are not in the backup: deleted */
  removed: number;
  /** records in the backup that are not live in the vault: added */
  added: number;
  /** records in both with different content: back to the backup's version */
  reverted: number;
  same: boolean;
  backupLastChange: string | null;
  currentLastChange: string | null;
}

const RESTORED: readonly Exclude<Collection, 'devices'>[] = ['sources', 'balances', 'notes'];

/** Content without the merge bookkeeping, to tell whether a record really differs. */
function content(entry: object): string {
  const { updatedAt: _u, updatedBy: _b, ...rest } = entry as Record<string, unknown>;
  return canonical(rest);
}

export function planRestore(current: Payload, backup: Payload): RestorePlan {
  let added = 0;
  let reverted = 0;
  let removed = 0;
  for (const c of RESTORED) {
    const now = new Map(current[c].filter((e) => !isTombstone(e)).map((e) => [e.id, e]));
    const wanted = backup[c].filter((e) => !isTombstone(e));
    const wantedIds = new Set(wanted.map((e) => e.id));
    for (const b of wanted) {
      const n = now.get(b.id);
      if (!n) added++;
      else if (content(n) !== content(b)) reverted++;
    }
    for (const id of now.keys()) if (!wantedIds.has(id)) removed++;
  }
  return {
    backup: counts(backup),
    current: counts(current),
    removed,
    added,
    reverted,
    same: removed === 0 && added === 0 && reverted === 0,
    backupLastChange: lastChange(backup),
    currentLastChange: lastChange(current),
  };
}

function restoreList<T extends Versioned & { updatedBy: string }>(current: readonly (T | Tombstone)[], backup: readonly (T | Tombstone)[], now: Date, deviceId: string): (T | Tombstone)[] {
  const byId = new Map(current.map((e) => [e.id, e]));
  const wanted = backup.filter((e): e is T => !isTombstone(e));
  const wantedIds = new Set(wanted.map((e) => e.id));
  const result: (T | Tombstone)[] = [];
  for (const entry of current) {
    if (wantedIds.has(entry.id)) continue;
    result.push(isTombstone(entry) ? entry : { id: entry.id, deleted: true, updatedAt: nextTimestamp(now, entry.updatedAt), updatedBy: deviceId });
  }
  for (const b of wanted) {
    const c = byId.get(b.id);
    if (c && !isTombstone(c) && content(c) === content(b)) {
      result.push(c); // unchanged: keep as it is
      continue;
    }
    const previous = c && c.updatedAt > b.updatedAt ? c.updatedAt : b.updatedAt;
    result.push({ ...b, updatedAt: nextTimestamp(now, previous), updatedBy: deviceId });
  }
  return result;
}

/** The vault's new payload: the backup's records, tombstones for everything else. */
export function applyRestore(current: Payload, backup: Payload, now: Date, deviceId: string): Payload {
  const devices = new Map(current.devices.map((d) => [d.id, d]));
  for (const d of backup.devices) if (!devices.has(d.id)) devices.set(d.id, d);
  return {
    ...current,
    sources: restoreList(current.sources, backup.sources, now, deviceId),
    balances: restoreList(current.balances, backup.balances, now, deviceId),
    notes: restoreList(current.notes, backup.notes, now, deviceId),
    devices: [...devices.values()],
  };
}
