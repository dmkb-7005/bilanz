import { z } from 'zod';

/*
 * The vault's payload (docs/DATA-MODEL.md §2): sources, balances, month notes and devices, each with tombstones.
 * Pure: no React, no Dexie, no crypto.
 */

export const LIMITS = { label: 60, sourceNote: 500, monthNote: 1000, deviceName: 40, expression: 40 } as const;
/** |amount| ≤ 10¹³ cents */
export const MAX_CENTS = 10_000_000_000_000;

/** The 12 highlight colours of the design system, in palette order. */
export const SOURCE_COLORS = [
  '#D9606A', '#F08A5D', '#E6C860', '#A8C66C', '#4FBF92', '#4FB3BF',
  '#3D9BFF', '#8A8CF2', '#B07FE0', '#DD86CF', '#C9A27E', '#9AA3B5',
] as const;

const isoTimestamp = z.string().max(40).refine((s) => !Number.isNaN(Date.parse(s)), 'Invalid timestamp');
const id = z.string().min(1).max(64);
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Invalid month');

const audit = {
  createdAt: isoTimestamp,
  createdBy: id,
  updatedAt: isoTimestamp,
  updatedBy: id,
};

export const SourceSchema = z
  .object({
    id,
    label: z.string().min(1).max(LIMITS.label),
    color: z.enum(SOURCE_COLORS),
    order: z.number().finite(),
    firstMonth: month,
    lastMonth: month.nullable(),
    note: z.string().max(LIMITS.sourceNote),
    ...audit,
  })
  .refine((s) => s.lastMonth === null || s.lastMonth >= s.firstMonth, 'Last month before first month');

export const BalanceSchema = z
  .object({
    id,
    sourceId: id,
    month,
    amountCents: z.number().int().min(-MAX_CENTS).max(MAX_CENTS),
    expression: z.string().max(LIMITS.expression),
    origin: z.enum(['typed', 'carried', 'imported']),
    ...audit,
  })
  .refine((b) => b.id === balanceId(b.sourceId, b.month), 'Balance id must be <sourceId>:<month>');

export const MonthNoteSchema = z
  .object({
    id: month,
    text: z.string().min(1).max(LIMITS.monthNote),
    ...audit,
  });

export const DeviceSchema = z.object({
  id,
  name: z.string().min(1).max(LIMITS.deviceName),
  updatedAt: isoTimestamp,
});

export const TombstoneSchema = z.object({
  id,
  deleted: z.literal(true),
  updatedAt: isoTimestamp,
  updatedBy: id,
});

const uniqueIds = (list: readonly { id: string }[]) => new Set(list.map((e) => e.id)).size === list.length;

export const PAYLOAD_SCHEMA_VERSION = 1;

export const PayloadSchema = z
  .object({
    schemaVersion: z.literal(PAYLOAD_SCHEMA_VERSION),
    sources: z.array(z.union([TombstoneSchema, SourceSchema])),
    balances: z.array(z.union([TombstoneSchema, BalanceSchema])),
    notes: z.array(z.union([TombstoneSchema, MonthNoteSchema])),
    devices: z.array(DeviceSchema),
  })
  .refine((p) => uniqueIds(p.sources) && uniqueIds(p.balances) && uniqueIds(p.notes) && uniqueIds(p.devices), 'Duplicate ids');

export type Source = z.infer<typeof SourceSchema>;
export type Balance = z.infer<typeof BalanceSchema>;
export type MonthNote = z.infer<typeof MonthNoteSchema>;
export type Device = z.infer<typeof DeviceSchema>;
export type Tombstone = z.infer<typeof TombstoneSchema>;
export type Payload = z.infer<typeof PayloadSchema>;
export type Collection = 'sources' | 'balances' | 'notes' | 'devices';

/** Anything with an id and an `updatedAt` takes part in the merge. */
export interface Versioned {
  id: string;
  updatedAt: string;
}

export function emptyPayload(): Payload {
  return { schemaVersion: PAYLOAD_SCHEMA_VERSION, sources: [], balances: [], notes: [], devices: [] };
}

export function balanceId(sourceId: string, m: string): string {
  return `${sourceId}:${m}`;
}

export function isTombstone(entry: object): entry is Tombstone {
  return 'deleted' in entry;
}

export function live<T extends object>(entries: readonly (T | Tombstone)[]): T[] {
  return entries.filter((e): e is T => !isTombstone(e));
}

/** Number of live records in each collection (Restore and the vault choice show these). */
export function counts(p: Payload): { sources: number; balances: number; notes: number } {
  return { sources: live(p.sources).length, balances: live(p.balances).length, notes: live(p.notes).length };
}

/** Latest `updatedAt` of any record (ISO), null for an empty vault. */
export function lastChange(p: Payload): string | null {
  let max: string | null = null;
  for (const list of [p.sources, p.balances, p.notes] as const) {
    for (const e of list) if (max === null || e.updatedAt > max) max = e.updatedAt;
  }
  return max;
}

/**
 * A change always gets an `updatedAt` later than the version it replaces, even if this device's clock is behind
 * (playbook §5).
 */
export function nextTimestamp(now: Date, previous?: string): string {
  const prev = previous ? Date.parse(previous) : Number.NaN;
  const t = Number.isNaN(prev) ? now.getTime() : Math.max(now.getTime(), prev + 1);
  return new Date(t).toISOString();
}

/** Default device name from the browser's user agent (DATA-MODEL §2). */
export function defaultDeviceName(userAgent: string): string {
  if (/Windows/i.test(userAgent)) return 'Windows laptop';
  if (/Android/i.test(userAgent)) return /Mobile/i.test(userAgent) ? 'Android phone' : 'Android tablet';
  if (/Macintosh/i.test(userAgent)) return 'Mac';
  return 'Device';
}

/** Makes sure this device is listed (first unlock on a device); returns the same payload if it already is. */
export function ensureDevice(p: Payload, deviceId: string, name: string, now: Date): Payload {
  if (p.devices.some((d) => d.id === deviceId)) return p;
  return { ...p, devices: [...p.devices, { id: deviceId, name: name.slice(0, LIMITS.deviceName) || 'Device', updatedAt: now.toISOString() }] };
}
