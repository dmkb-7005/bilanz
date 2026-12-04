import { buildGraph, periodRange, roundEuros, TOTAL_COLOR } from './graph';
import { buildLedger } from './ledger';
import { addMonths } from './months';
import { balance, payloadOf, source } from './testData';

const AT = '2026-01-01T00:00:00.000Z';
const opts = { series: ['total'], period: '3y' as const, from: null, to: null, forecast: false, forecastN: 12, forecastH: 12 };

describe('graph period', () => {
  it('ends presets at the last month with values and clips to the first', () => {
    expect(periodRange('2020-01', '2026-11', { period: '1y', from: null, to: null })).toEqual({ from: '2025-12', to: '2026-11' });
    expect(periodRange('2020-01', '2026-11', { period: '3y', from: null, to: null })).toEqual({ from: '2023-12', to: '2026-11' });
    expect(periodRange('2025-06', '2026-11', { period: '5y', from: null, to: null })).toEqual({ from: '2025-06', to: '2026-11' });
    expect(periodRange('2020-01', '2026-11', { period: 'all', from: null, to: null })).toEqual({ from: '2020-01', to: '2026-11' });
    expect(periodRange('2020-01', '2026-11', { period: 'custom', from: '2019-01', to: '2024-06' })).toEqual({ from: '2020-01', to: '2024-06' });
    expect(periodRange('2020-01', '2026-11', { period: 'custom', from: '2025-01', to: '2024-01' })).toEqual({ from: '2024-01', to: '2025-01' });
  });
});

describe('graph model', () => {
  const giro = source('Giro', AT, { firstMonth: '2024-01', color: '#3D9BFF' });
  const loan = source('Loan', AT, { firstMonth: '2024-01', color: '#F08A5D', order: 2 });
  const balances = [];
  for (let k = 0; k < 24; k++) {
    const m = addMonths('2024-01', k);
    balances.push(balance(giro.id, m, 1000_00 + k * 100_00, AT));
    if (m !== '2025-10') balances.push(balance(loan.id, m, -8000_00 + k * 350_00, AT));
  }
  const ledger = buildLedger(payloadOf({ sources: [giro, loan], balances }));

  it('returns null without values', () => {
    expect(buildGraph(buildLedger(payloadOf({ sources: [giro] })), opts)).toBeNull();
  });
  it('draws Total from complete months only, sources with their gaps', () => {
    const g = buildGraph(ledger, { ...opts, series: ['total', loan.id, 'gone'] })!;
    expect(g.series.map((s) => [s.label, s.color])).toEqual([['Total', TOTAL_COLOR], ['Loan', '#F08A5D']]);
    expect(g.series[0]!.points.some((p) => p.month === '2025-10')).toBe(false);
    expect(g.series[1]!.points).toHaveLength(23);
    expect(g.series[1]!.last).toEqual({ month: '2025-12', cents: -8000_00 + 23 * 350_00 });
    expect(g.y.ticks).toContain(0);
  });
  it('adds the forecast and extends the end', () => {
    const g = buildGraph(ledger, { ...opts, series: [giro.id], forecast: true, forecastH: 6 })!;
    expect(g.end).toBe('2026-06');
    expect(g.series[0]!.forecast!.end).toEqual({ month: '2026-06', cents: 1000_00 + 29 * 100_00 });
    expect(g.series[0]!.notEnough).toBe(false);
  });
  it('says when there is not enough data for a forecast', () => {
    const short = buildLedger(payloadOf({ sources: [giro], balances: [balance(giro.id, '2026-01', 1, AT), balance(giro.id, '2026-02', 2, AT)] }));
    const g = buildGraph(short, { ...opts, forecast: true })!;
    expect(g.series[0]).toMatchObject({ forecast: null, notEnough: true });
    expect(g.end).toBe('2026-02');
  });
  it('rounds forecast figures', () => {
    expect(roundEuros(19870_49, 100)).toBe(19900_00);
    expect(roundEuros(1214_99, 10)).toBe(1210_00);
    expect(roundEuros(-1215_00, 10)).toBe(-1220_00);
  });
});
