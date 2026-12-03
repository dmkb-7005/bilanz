import { balanceProblem, carryOver, clearBalance, deviceName, liveBalance, monthNote, renameDevice, setBalance, setMonthNote } from './entries';
import { isTombstone } from './records';
import { DEVICE_A, DEVICE_B, payloadOf, source, tombstone } from './testData';

const AT = '2026-01-01T00:00:00.000Z';
const NOW = new Date('2026-12-03T20:00:00.000Z');
const LATER = new Date('2026-12-03T20:00:09.000Z');
const CURRENT = '2026-12';
const base = payloadOf({
  sources: [source('Giro', AT, { firstMonth: '2026-01' }), source('Old', AT, { firstMonth: '2020-01', lastMonth: '2024-08' })],
  devices: [{ id: DEVICE_A, name: 'Windows laptop', updatedAt: AT }],
});
const typed = (cents: number, expression = '') => ({ amountCents: cents, expression, origin: 'typed' as const });

describe('balances', () => {
  it('checks source, range and future months', () => {
    expect(balanceProblem(base, 'src-giro', '2026-11', CURRENT)).toBeNull();
    expect(balanceProblem(base, 'src-giro', '2027-01', CURRENT)).toBe('future');
    expect(balanceProblem(base, 'src-giro', '2025-12', CURRENT)).toBe('inactive');
    expect(balanceProblem(base, 'src-old', '2024-09', CURRENT)).toBe('inactive');
    expect(balanceProblem(base, 'nope', '2026-11', CURRENT)).toBe('no-source');
    expect(() => setBalance(base, 'src-giro', '2027-01', typed(1), DEVICE_A, NOW, CURRENT)).toThrow();
  });
  it('creates, changes and ignores an unchanged value', () => {
    const a = setBalance(base, 'src-giro', '2026-11', typed(155050, '1200+350,5'), DEVICE_A, NOW, CURRENT);
    expect(liveBalance(a, 'src-giro', '2026-11')).toMatchObject({ id: 'src-giro:2026-11', amountCents: 155050, expression: '1200+350,5', createdBy: DEVICE_A });
    expect(setBalance(a, 'src-giro', '2026-11', typed(155050, '1200+350,5'), DEVICE_B, LATER, CURRENT)).toBe(a);
    const b = setBalance(a, 'src-giro', '2026-11', typed(-5), DEVICE_B, LATER, CURRENT);
    expect(liveBalance(b, 'src-giro', '2026-11')).toMatchObject({ amountCents: -5, createdBy: DEVICE_A, updatedBy: DEVICE_B, updatedAt: LATER.toISOString() });
  });
  it('a value entered again after clearing is later than the deletion, even with a slow clock', () => {
    const p = payloadOf({ ...base, balances: [tombstone('src-giro:2026-11', '2026-12-04T00:00:00.000Z')] });
    const b = setBalance(p, 'src-giro', '2026-11', typed(1), DEVICE_A, NOW, CURRENT);
    expect(liveBalance(b, 'src-giro', '2026-11')!.updatedAt).toBe('2026-12-04T00:00:00.001Z');
  });
  it('carries over last month as "carried"', () => {
    const a = setBalance(base, 'src-giro', '2026-10', typed(4200, '42'), DEVICE_A, NOW, CURRENT);
    expect(carryOver(a, 'src-giro', '2026-12', DEVICE_A, NOW, CURRENT)).toBeNull();
    const c = carryOver(a, 'src-giro', '2026-11', DEVICE_B, LATER, CURRENT)!;
    expect(liveBalance(c, 'src-giro', '2026-11')).toMatchObject({ amountCents: 4200, expression: '', origin: 'carried', createdBy: DEVICE_B });
  });
  it('clears with undo, unless the value changed meanwhile', () => {
    const a = setBalance(base, 'src-giro', '2026-11', typed(7), DEVICE_A, NOW, CURRENT);
    const cleared = clearBalance(a, 'src-giro', '2026-11', DEVICE_A, LATER);
    expect(liveBalance(cleared.payload, 'src-giro', '2026-11')).toBeNull();
    expect(liveBalance(cleared.undo(cleared.payload, LATER), 'src-giro', '2026-11')).toMatchObject({ amountCents: 7, createdAt: NOW.toISOString() });
    const meanwhile = setBalance(cleared.payload, 'src-giro', '2026-11', typed(9), DEVICE_B, LATER, CURRENT);
    expect(cleared.undo(meanwhile, LATER)).toBe(meanwhile);
    expect(clearBalance(base, 'src-giro', '2026-11', DEVICE_A, NOW).payload).toBe(base);
  });
});

describe('month notes and devices', () => {
  it('saves, changes and deletes a note', () => {
    const a = setMonthNote(base, '2026-11', '  Bonus paid ', DEVICE_A, NOW);
    expect(monthNote(a, '2026-11')).toMatchObject({ text: 'Bonus paid', createdBy: DEVICE_A });
    expect(setMonthNote(a, '2026-11', 'Bonus paid', DEVICE_A, LATER)).toBe(a);
    const gone = setMonthNote(a, '2026-11', '   ', DEVICE_B, LATER);
    expect(monthNote(gone, '2026-11')).toBeNull();
    expect(isTombstone(gone.notes[0]!)).toBe(true);
    expect(monthNote(setMonthNote(gone, '2026-11', 'Again', DEVICE_A, NOW), '2026-11')!.updatedAt > gone.notes[0]!.updatedAt).toBe(true);
    expect(setMonthNote(base, '2026-11', '', DEVICE_A, NOW)).toBe(base);
  });
  it('renames a device and resolves names', () => {
    const r = renameDevice(base, DEVICE_A, ' Laptop ', NOW);
    expect(deviceName(r, DEVICE_A)).toBe('Laptop');
    expect(renameDevice(r, DEVICE_A, '', NOW)).toBe(r);
    expect(deviceName(r, 'gone')).toBe('Unknown device');
  });
});
