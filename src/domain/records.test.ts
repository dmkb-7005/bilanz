import { balanceId, defaultDeviceName, emptyPayload, ensureDevice, nextTimestamp, PayloadSchema } from './records';
import { balance, payloadOf, source, tombstone } from './testData';

const AT = '2026-12-03T21:00:00.000Z';

describe('payload schema', () => {
  it('accepts an empty and a filled payload', () => {
    expect(PayloadSchema.safeParse(emptyPayload()).success).toBe(true);
    const giro = source('Giro', AT);
    const p = payloadOf({ sources: [giro, tombstone('src-x', AT)], balances: [balance(giro.id, '2026-11', -5, AT)] });
    expect(PayloadSchema.safeParse(p).success).toBe(true);
  });
  it('rejects a balance whose id is not <sourceId>:<month>', () => {
    const b = { ...balance('src-giro', '2026-11', 1, AT), id: 'other' };
    expect(PayloadSchema.safeParse(payloadOf({ balances: [b] })).success).toBe(false);
  });
  it('rejects invalid months, ranges, colours and duplicate ids', () => {
    expect(PayloadSchema.safeParse(payloadOf({ balances: [balance('s', '2026-13', 1, AT)] })).success).toBe(false);
    expect(PayloadSchema.safeParse(payloadOf({ sources: [source('A', AT, { firstMonth: '2026-05', lastMonth: '2026-04' })] })).success).toBe(false);
    expect(PayloadSchema.safeParse(payloadOf({ sources: [{ ...source('A', AT), color: '#000000' } as never] })).success).toBe(false);
    expect(PayloadSchema.safeParse(payloadOf({ sources: [source('A', AT), source('A', AT)] })).success).toBe(false);
  });
  it('rejects amounts that are not whole cents', () => {
    expect(PayloadSchema.safeParse(payloadOf({ balances: [balance('s', '2026-11', 1.5, AT)] })).success).toBe(false);
  });
});

describe('records helpers', () => {
  it('builds deterministic balance ids', () => {
    expect(balanceId('abc', '2026-11')).toBe('abc:2026-11');
  });
  it('gives a change a later timestamp even with a clock behind', () => {
    expect(nextTimestamp(new Date('2026-12-03T10:00:00.000Z'), '2026-12-03T10:05:00.000Z')).toBe('2026-12-03T10:05:00.001Z');
    expect(nextTimestamp(new Date('2026-12-03T10:00:00.000Z'))).toBe('2026-12-03T10:00:00.000Z');
  });
  it('names devices from the user agent', () => {
    expect(defaultDeviceName('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140')).toBe('Windows laptop');
    expect(defaultDeviceName('Mozilla/5.0 (Linux; Android 15; SM-X710) Chrome/140 Safari')).toBe('Android tablet');
    expect(defaultDeviceName('Mozilla/5.0 (X11; Linux x86_64)')).toBe('Device');
  });
  it('lists a device once', () => {
    const p = ensureDevice(emptyPayload(), 'd1', 'Windows laptop', new Date(AT));
    expect(p.devices).toEqual([{ id: 'd1', name: 'Windows laptop', updatedAt: AT }]);
    expect(ensureDevice(p, 'd1', 'Other', new Date(AT))).toBe(p);
  });
});
