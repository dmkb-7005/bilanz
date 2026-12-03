import { changed, created, deleted, undeleted, upsert } from './audit';
import { isTombstone, LIMITS, live, SOURCE_COLORS, type Balance, type Payload, type Source, type Tombstone } from './records';

/*
 * Sources (SCOPE §5.5, DATA-MODEL §2): labels, active range, order, colour, close and delete rules.
 */

/** Label key for uniqueness: case, accents and repeated spaces ignored. */
export function labelKey(label: string): string {
  return label.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim().replace(/\s+/g, ' ');
}

/** Live sources in the user's order (ties: label). */
export function sortedSources(p: Payload): Source[] {
  return live<Source>(p.sources).sort((a, b) => a.order - b.order || labelKey(a.label).localeCompare(labelKey(b.label)));
}

export function isActive(s: Pick<Source, 'firstMonth' | 'lastMonth'>, month: string): boolean {
  return s.firstMonth <= month && (s.lastMonth === null || month <= s.lastMonth);
}

/** Live balances of one source, by month. */
export function balancesOf(p: Payload, sourceId: string): Balance[] {
  return live<Balance>(p.balances).filter((b) => b.sourceId === sourceId).sort((a, b) => (a.month < b.month ? -1 : 1));
}

/** First palette colour no live source uses; when all are used, the least used one. */
export function nextColor(p: Payload): Source['color'] {
  const used = new Map<string, number>();
  for (const s of live<Source>(p.sources)) used.set(s.color, (used.get(s.color) ?? 0) + 1);
  let best: Source['color'] = SOURCE_COLORS[0];
  let bestCount = Number.POSITIVE_INFINITY;
  for (const c of SOURCE_COLORS) {
    const n = used.get(c) ?? 0;
    if (n < bestCount) {
      best = c;
      bestCount = n;
    }
  }
  return best;
}

// ---------- validation ----------

export interface SourceInput {
  label: string;
  color: Source['color'];
  firstMonth: string;
  lastMonth: string | null;
  note: string;
}

export type SourceErrors = Partial<Record<'label' | 'firstMonth' | 'lastMonth' | 'note' | 'range', string>>;

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

/** Checks an add/edit form. Messages are UI copy. `editingId` = the source being edited (null when adding). */
export function validateSource(p: Payload, input: SourceInput, editingId: string | null): { ok: true; value: SourceInput } | { ok: false; errors: SourceErrors } {
  const value: SourceInput = { ...input, label: input.label.trim().replace(/\s+/g, ' '), note: input.note.trim() };
  const errors: SourceErrors = {};
  if (!value.label) errors.label = 'Enter a label';
  else if (value.label.length > LIMITS.label) errors.label = `At most ${LIMITS.label} characters`;
  else if (live<Source>(p.sources).some((s) => s.id !== editingId && labelKey(s.label) === labelKey(value.label))) errors.label = 'Another source has this label';
  if (!MONTH.test(value.firstMonth)) errors.firstMonth = 'Choose the first month';
  if (value.lastMonth !== null && !MONTH.test(value.lastMonth)) errors.lastMonth = 'Choose a month or leave it open';
  else if (value.lastMonth !== null && MONTH.test(value.firstMonth) && value.lastMonth < value.firstMonth) errors.lastMonth = 'Can’t be before the first month';
  if (value.note.length > LIMITS.sourceNote) errors.note = `At most ${LIMITS.sourceNote} characters`;
  if (editingId && !errors.firstMonth && !errors.lastMonth) {
    const outside = balancesOf(p, editingId).filter((b) => !isActive(value, b.month));
    if (outside.length > 0) {
      const first = outside[0]!.month;
      const last = outside[outside.length - 1]!.month;
      errors.range = `${outside.length} ${outside.length === 1 ? 'value is' : 'values are'} outside this range: ${first === last ? first : `${first} … ${last}`}`;
    }
  }
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value };
}

// ---------- changes (each returns the new payload) ----------

export function addSource(p: Payload, input: SourceInput, deviceId: string, now: Date, id: string = crypto.randomUUID()): { payload: Payload; source: Source } {
  const order = Math.max(0, ...live<Source>(p.sources).map((s) => s.order)) + 1;
  const source = created<Source>({ id, ...input, order }, deviceId, now);
  return { payload: { ...p, sources: [...p.sources, source] }, source };
}

function findSource(p: Payload, id: string): Source {
  const s = p.sources.find((e) => e.id === id);
  if (!s || isTombstone(s)) throw new Error('Source not found');
  return s;
}

export function updateSource(p: Payload, id: string, input: SourceInput, deviceId: string, now: Date): Payload {
  const s = findSource(p, id);
  return { ...p, sources: upsert(p.sources, changed(s, input, deviceId, now)) };
}

export function canDeleteSource(p: Payload, id: string): boolean {
  return balancesOf(p, id).length === 0;
}

/** Delete (only without values) and return the undo, which brings the source back unless it changed meanwhile. */
export function deleteSource(p: Payload, id: string, deviceId: string, now: Date): { payload: Payload; undo: (q: Payload, now: Date) => Payload } {
  const s = findSource(p, id);
  if (!canDeleteSource(p, id)) throw new Error('A source with values can only be closed');
  const tomb = deleted(s, deviceId, now);
  return {
    payload: { ...p, sources: upsert(p.sources, tomb) },
    undo: (q, later) => {
      const current = q.sources.find((e) => e.id === id);
      if (!current || !isTombstone(current) || current.updatedAt !== tomb.updatedAt) return q;
      return { ...q, sources: upsert(q.sources, undeleted(s, tomb, deviceId, later)) };
    },
  };
}

/**
 * New order (drag on the laptop, or up/down): `ids` = live source ids in the wanted order. Only sources whose
 * position changes are touched, so a reorder syncs as a small change.
 */
export function reorderSources(p: Payload, ids: readonly string[], deviceId: string, now: Date): Payload {
  let sources: (Source | Tombstone)[] = p.sources;
  ids.forEach((id, index) => {
    const s = findSource(p, id);
    if (s.order !== index + 1) sources = upsert(sources, changed(s, { order: index + 1 }, deviceId, now));
  });
  return sources === p.sources ? p : { ...p, sources };
}

/** Moves one source up (-1) or down (+1) in the list. */
export function moveSource(p: Payload, id: string, direction: -1 | 1, deviceId: string, now: Date): Payload {
  const ids = sortedSources(p).map((s) => s.id);
  const i = ids.indexOf(id);
  const j = i + direction;
  if (i === -1 || j < 0 || j >= ids.length) return p;
  [ids[i], ids[j]] = [ids[j]!, ids[i]!];
  return reorderSources(p, ids, deviceId, now);
}
