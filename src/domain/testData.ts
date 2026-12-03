import { balanceId, type Balance, type Payload, type Source, type Tombstone } from './records';

/* Small builders for tests (not used by the app). */

export const DEVICE_A = 'device-a';
export const DEVICE_B = 'device-b';

export function source(label: string, at: string, extra: Partial<Source> = {}): Source {
  return {
    id: `src-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    label,
    color: '#3D9BFF',
    order: 1,
    firstMonth: '2020-01',
    lastMonth: null,
    note: '',
    createdAt: at,
    createdBy: DEVICE_A,
    updatedAt: at,
    updatedBy: DEVICE_A,
    ...extra,
  };
}

export function balance(sourceId: string, month: string, amountCents: number, at: string, by = DEVICE_A): Balance {
  return {
    id: balanceId(sourceId, month),
    sourceId,
    month,
    amountCents,
    expression: '',
    origin: 'typed',
    createdAt: at,
    createdBy: by,
    updatedAt: at,
    updatedBy: by,
  };
}

export function tombstone(id: string, at: string, by = DEVICE_A): Tombstone {
  return { id, deleted: true, updatedAt: at, updatedBy: by };
}

export function payloadOf(parts: Partial<Payload> = {}): Payload {
  return { schemaVersion: 1, sources: [], balances: [], notes: [], devices: [], ...parts };
}
