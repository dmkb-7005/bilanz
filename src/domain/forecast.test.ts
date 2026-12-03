import { forecast } from './forecast';

const pts = (...pairs: [string, number][]) => pairs.map(([month, cents]) => ({ month, cents }));

describe('forecast', () => {
  it('fits an exact line and projects it', () => {
    const f = forecast(pts(['2026-01', 1000_00], ['2026-02', 1100_00], ['2026-03', 1200_00], ['2026-04', 1300_00]), 12, 3)!;
    expect(f.slope).toBeCloseTo(100_00);
    expect(f.line).toEqual(pts(['2026-04', 1300_00], ['2026-05', 1400_00], ['2026-06', 1500_00], ['2026-07', 1600_00]));
    expect(f.end).toEqual({ month: '2026-07', cents: 1600_00 });
  });
  it('uses only the last N points and month distances across gaps', () => {
    const f = forecast(pts(['2025-01', 0], ['2026-01', 100_00], ['2026-03', 300_00], ['2026-04', 400_00]), 3, 1)!;
    expect(f.basis).toHaveLength(3);
    expect(f.slope).toBeCloseTo(100_00);
    expect(f.end).toEqual({ month: '2026-05', cents: 500_00 });
  });
  it('fits a noisy series by least squares and rounds at the end', () => {
    const f = forecast(pts(['2026-01', 0], ['2026-02', 10_00], ['2026-03', 5_00]), 12, 1)!;
    expect(f.slope).toBeCloseTo(2_50);
    // trend at March = 7,50; April = 10,00
    expect(f.line).toEqual(pts(['2026-03', 7_50], ['2026-04', 10_00]));
  });
  it('needs at least 3 points', () => {
    expect(forecast(pts(['2026-01', 1], ['2026-02', 2]), 12, 12)).toBeNull();
    expect(forecast(pts(['2026-01', 1], ['2026-02', 2], ['2026-03', 3]), 12, 0)).toBeNull();
  });
});
