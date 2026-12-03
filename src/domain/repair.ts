import { changed, created, upsert } from './audit';
import { isTombstone, LIMITS, live, nextTimestamp, type Balance, type Payload, type Source } from './records';
import { labelKey } from './sources';

/*
 * After a merge (DATA-MODEL §3): edits made at the same time on two devices can break rules that hold between
 * records. Bilanz never drops data for this; it repairs:
 * 1. A balance whose source was deleted elsewhere → the source comes back as "Restored source", with a range
 *    that covers its values (a tombstone keeps no label, so the old one can't be recovered).
 * 2. A balance outside its source's active range (range narrowed elsewhere) → the range is widened.
 * 3. Two sources with the same label (added on two devices) → the later one gets " (2)", " (3)", …
 * Deterministic: every device repairs the same records the same way.
 */

export function repair(p: Payload, deviceId: string, now: Date): Payload {
  let sources = p.sources;
  const byId = new Map(p.sources.map((s) => [s.id, s]));
  const values = new Map<string, Balance[]>();
  for (const b of live<Balance>(p.balances)) values.set(b.sourceId, [...(values.get(b.sourceId) ?? []), b]);

  for (const [sourceId, list] of [...values.entries()].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const months = list.map((b) => b.month).sort();
    const first = months[0]!;
    const last = months[months.length - 1]!;
    const s = byId.get(sourceId);
    if (!s || isTombstone(s)) {
      const restored = created<Source>(
        { id: sourceId, label: `Restored source ${first}`, color: '#9AA3B5', order: 0, firstMonth: first, lastMonth: null, note: '' },
        deviceId,
        now,
      );
      sources = upsert(sources, s ? { ...restored, updatedAt: nextTimestamp(now, s.updatedAt) } : restored);
      continue;
    }
    const firstMonth = first < s.firstMonth ? first : s.firstMonth;
    const lastMonth = s.lastMonth !== null && last > s.lastMonth ? last : s.lastMonth;
    if (firstMonth !== s.firstMonth || lastMonth !== s.lastMonth) sources = upsert(sources, changed(s, { firstMonth, lastMonth }, deviceId, now));
  }

  // duplicate labels: the earliest created keeps its label
  const groups = new Map<string, Source[]>();
  for (const s of live<Source>(sources)) groups.set(labelKey(s.label), [...(groups.get(labelKey(s.label)) ?? []), s]);
  const taken = new Set(groups.keys());
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    group.sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : a.id < b.id ? -1 : 1));
    for (const s of group.slice(1)) {
      const withSuffix = (n: number) => `${s.label.slice(0, LIMITS.label - ` (${n})`.length)} (${n})`;
      let n = 2;
      while (taken.has(labelKey(withSuffix(n)))) n++;
      const label = withSuffix(n);
      taken.add(labelKey(label));
      sources = upsert(sources, changed(s, { label }, deviceId, now));
    }
  }
  return sources === p.sources ? p : { ...p, sources };
}
