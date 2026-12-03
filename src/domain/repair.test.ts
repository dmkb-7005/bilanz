import { repair } from './repair';
import { live, type Source } from './records';
import { balance, DEVICE_B, payloadOf, source, tombstone } from './testData';

const NOW = new Date('2026-12-03T20:00:00.000Z');
const t = (s: number) => new Date(Date.parse('2026-12-01T00:00:00.000Z') + s * 1000).toISOString();

describe('repair after a merge', () => {
  it('changes nothing in a consistent vault', () => {
    const p = payloadOf({ sources: [source('Giro', t(1))], balances: [balance('src-giro', '2026-11', 1, t(2))] });
    expect(repair(p, DEVICE_B, NOW)).toBe(p);
  });
  it('brings back a source deleted on one device while the other added a value', () => {
    const p = payloadOf({ sources: [tombstone('src-giro', t(5))], balances: [balance('src-giro', '2026-10', 1, t(3)), balance('src-giro', '2026-11', 1, t(4))] });
    const r = repair(p, DEVICE_B, NOW);
    expect(live<Source>(r.sources)[0]).toMatchObject({ id: 'src-giro', label: 'Restored source 2026-10', firstMonth: '2026-10', lastMonth: null, createdBy: DEVICE_B });
  });
  it('widens a range narrowed on another device', () => {
    const p = payloadOf({ sources: [source('Giro', t(1), { firstMonth: '2026-06', lastMonth: '2026-09' })], balances: [balance('src-giro', '2026-05', 1, t(3)), balance('src-giro', '2026-11', 1, t(4))] });
    expect(live<Source>(repair(p, DEVICE_B, NOW).sources)[0]).toMatchObject({ firstMonth: '2026-05', lastMonth: '2026-11', updatedBy: DEVICE_B });
  });
  it('renames the later of two sources with the same label, the same way on every device', () => {
    const a = source('Cash', t(1), { id: 'a' });
    const b = source('cash', t(2), { id: 'b' });
    const c = source('Cash (2)', t(0), { id: 'c' });
    const r = repair(payloadOf({ sources: [b, a, c] }), DEVICE_B, NOW);
    const labels = Object.fromEntries(live<Source>(r.sources).map((s) => [s.id, s.label]));
    expect(labels).toEqual({ a: 'Cash', b: 'cash (3)', c: 'Cash (2)' });
    expect(repair(payloadOf({ sources: [a, b, c] }), 'other', NOW).sources.find((s) => s.id === 'b')).toMatchObject({ label: 'cash (3)' });
    const long = source('x'.repeat(60), t(3), { id: 'd' });
    const long2 = source('x'.repeat(60), t(4), { id: 'e' });
    expect(live<Source>(repair(payloadOf({ sources: [long, long2] }), DEVICE_B, NOW).sources).find((s) => s.id === 'e')!.label).toHaveLength(60);
  });
});
