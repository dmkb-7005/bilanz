import { axisLabel, niceStep, xTicks, yAxis } from './chartScale';

describe('chart scale', () => {
  it('picks nice steps', () => {
    expect(niceStep(100, 5)).toBe(20);
    expect(niceStep(9_000_000, 5)).toBe(2_000_000);
    expect(niceStep(7_300_000, 5)).toBe(1_000_000);
    expect(niceStep(0, 5)).toBe(1);
  });
  it('covers the values with nice ticks', () => {
    const y = yAxis([138_174_00, 139_857_00, 152_000_00]);
    expect(y.min).toBeLessThanOrEqual(138_174_00);
    expect(y.max).toBeGreaterThanOrEqual(152_000_00);
    expect(y.ticks.length).toBeGreaterThanOrEqual(4);
    expect(y.ticks.length).toBeLessThanOrEqual(8);
    expect(y.ticks.every((t) => t % y.step === 0)).toBe(true);
    expect(y.min).toBeGreaterThan(0); // far from zero: no zero line forced
  });
  it('includes zero when the data comes close to it or crosses it', () => {
    expect(yAxis([10_00, 100_00]).min).toBe(0);
    expect(yAxis([-100_00, -5_00]).max).toBe(0);
    const crossing = yAxis([-30_000_00, 50_000_00]);
    expect(crossing.ticks).toContain(0);
  });
  it('handles a flat series and no data', () => {
    const flat = yAxis([5_000_00, 5_000_00]);
    expect(flat.min).toBeLessThan(5_000_00);
    expect(flat.max).toBeGreaterThan(5_000_00);
    expect(yAxis([]).ticks.length).toBeGreaterThan(1);
  });
  it('labels months monthly, quarterly or yearly', () => {
    expect(xTicks('2026-01', '2026-12')).toHaveLength(12);
    expect(xTicks('2024-01', '2026-12')).toEqual(['2024-01', '2024-04', '2024-07', '2024-10', '2025-01', '2025-04', '2025-07', '2025-10', '2026-01', '2026-04', '2026-07', '2026-10']);
    expect(xTicks('2015-06', '2026-12')[0]).toBe('2016-01');
    expect(xTicks('2026-02', '2026-01')).toEqual([]);
    // narrow chart: 24 months at 30 px each → every quarter; at 11 px each → every half year
    expect(xTicks('2026-01', '2027-12', 30)).toEqual(['2026-01', '2026-04', '2026-07', '2026-10', '2027-01', '2027-04', '2027-07', '2027-10']);
    expect(xTicks('2026-01', '2027-12', 11)).toEqual(['2026-01', '2026-07', '2027-01', '2027-07']);
    expect(xTicks('2026-01', '2026-12', 80)).toHaveLength(12);
  });
  it('writes short axis labels', () => {
    expect([0, 950_00, 48_000_00, 1_250_000_00, -3_000_00, 1_500_00].map(axisLabel)).toEqual(['€0', '€950', '€48k', '€1,25M', '-€3k', '€1,5k']);
  });
});
