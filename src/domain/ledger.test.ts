import { buildLedger, heroRow, percentChange, seriesPoints } from './ledger';
import { balance, payloadOf, source, tombstone } from './testData';

const AT = '2026-01-01T00:00:00.000Z';
const giro = source('Giro', AT, { order: 1, firstMonth: '2026-01' });
const cash = source('Cash', AT, { order: 2, firstMonth: '2026-02' });
const loan = source('Loan', AT, { order: 3, firstMonth: '2026-01', lastMonth: '2026-02' });
const b = (s: { id: string }, m: string, c: number) => balance(s.id, m, c, AT);

const p = payloadOf({
  sources: [cash, giro, loan],
  balances: [
    b(giro, '2026-01', 1000_00), b(loan, '2026-01', -500_00),
    b(giro, '2026-02', 1200_00), b(cash, '2026-02', 50_00), b(loan, '2026-02', -400_00),
    b(giro, '2026-03', 1100_00),
    // April: no values at all
    b(giro, '2026-05', 900_00), b(cash, '2026-05', 0),
  ],
  notes: [{ id: '2026-02', text: 'Bonus', createdAt: AT, createdBy: 'd', updatedAt: AT, updatedBy: 'd' }, tombstone('2026-03', AT)],
});

describe('ledger', () => {
  const ledger = buildLedger(p);
  const row = (m: string) => ledger.byMonth.get(m)!;

  it('lists sources in the user order and months newest first, gaps included', () => {
    expect(ledger.sources.map((s) => s.label)).toEqual(['Giro', 'Cash', 'Loan']);
    expect(ledger.rows.map((r) => r.month)).toEqual(['2026-05', '2026-04', '2026-03', '2026-02', '2026-01']);
  });

  it('sums entered values, negatives and zero included', () => {
    expect(row('2026-01')).toMatchObject({ total: 500_00, complete: true, entered: 2, missingIds: [] });
    expect(row('2026-02')).toMatchObject({ total: 850_00, complete: true });
    expect(row('2026-05')).toMatchObject({ total: 900_00, complete: true, entered: 2 });
  });

  it('marks months with missing active sources incomplete; closed sources do not count', () => {
    expect(row('2026-03')).toMatchObject({ total: 1100_00, complete: false, missingIds: [cash.id], activeIds: [giro.id, cash.id] });
    expect(row('2026-04')).toMatchObject({ total: null, complete: false, entered: 0, missingIds: [giro.id, cash.id] });
  });

  it('computes changes against the previous month only when both have values', () => {
    expect(row('2026-01')).toMatchObject({ delta: null, deltaPct: null });
    expect(row('2026-02')).toMatchObject({ delta: 350_00, deltaPct: 70, deltaIncomplete: false });
    expect(row('2026-03')).toMatchObject({ delta: 250_00, deltaPct: 29.4, deltaIncomplete: true });
    expect(row('2026-04').delta).toBeNull();
    expect(row('2026-05').delta).toBeNull();
  });

  it('computes per-source changes and keeps notes', () => {
    expect(row('2026-02').cells.get(giro.id)!.delta).toBe(200_00);
    expect(row('2026-02').cells.get(cash.id)!.delta).toBeNull();
    expect(row('2026-02').note?.text).toBe('Bonus');
    expect(row('2026-03').note).toBeNull();
  });

  it('computes the 12-month change', () => {
    const later = buildLedger(payloadOf({ sources: [giro], balances: [b(giro, '2026-01', 100_00), b(giro, '2027-01', 250_00)] }));
    expect(later.byMonth.get('2027-01')).toMatchObject({ change12: 150_00, change12Incomplete: false });
    expect(later.byMonth.get('2026-06')!.change12).toBeNull();
  });

  it('extends the span to an extra month and handles an empty vault', () => {
    expect(buildLedger(p, '2026-07').rows[0]!.month).toBe('2026-07');
    expect(buildLedger(payloadOf()).rows).toEqual([]);
    expect(buildLedger(payloadOf({ sources: [giro] }), '2026-11').rows.map((r) => r.month)).toEqual(['2026-11']);
  });

  it('ignores values of deleted sources', () => {
    const q = payloadOf({ sources: [tombstone(giro.id, AT)], balances: [b(giro, '2026-01', 1)] });
    expect(buildLedger(q).rows).toEqual([]);
  });

  it('picks the hero month and the graph series', () => {
    expect(heroRow(ledger)!.month).toBe('2026-05');
    expect(seriesPoints(ledger, 'total', '2026-01', '2026-12')).toEqual([
      { month: '2026-01', cents: 500_00 }, { month: '2026-02', cents: 850_00 }, { month: '2026-05', cents: 900_00 },
    ]);
    expect(seriesPoints(ledger, cash.id, '2026-03', '2026-12')).toEqual([{ month: '2026-05', cents: 0 }]);
  });

  it('rounds percentages to one decimal and skips a zero base', () => {
    expect(percentChange(1, 3)).toBe(33.3);
    expect(percentChange(-50, -200)).toBe(-25);
    expect(percentChange(5, 0)).toBeNull();
  });
});
