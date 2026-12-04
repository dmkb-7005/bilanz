import { addMonths, defaultMonthEnd, monthDiff, monthLabel, monthOf, monthShort, nextMonth, prevMonth, rangeLabel } from './months';

describe('months', () => {
  it('formats a date as YYYY-MM in local time', () => {
    expect(monthOf(new Date(2026, 11, 3, 22, 41))).toBe('2026-12');
    expect(monthOf(new Date(2027, 0, 1, 0, 0))).toBe('2027-01');
  });
  it('steps across year boundaries', () => {
    expect(prevMonth('2027-01')).toBe('2026-12');
    expect(nextMonth('2026-12')).toBe('2027-01');
    expect(addMonths('2020-02', -26)).toBe('2017-12');
    expect(addMonths('2020-02', 23)).toBe('2022-01');
  });
  it('counts months between two months', () => {
    expect(monthDiff('2020-01', '2020-01')).toBe(0);
    expect(monthDiff('2019-11', '2020-02')).toBe(3);
    expect(monthDiff('2020-02', '2019-11')).toBe(-3);
  });
  it('labels and picks the default Month-end month', () => {
    expect(monthLabel('2026-11')).toBe('November 2026');
    expect(defaultMonthEnd(new Date(2026, 11, 3))).toBe('2026-11');
    expect(defaultMonthEnd(new Date(2027, 0, 15))).toBe('2026-12');
  });
});

describe('month labels', () => {
  it('writes short months and ranges with non-breaking hyphens', () => {
    expect(monthShort('2026-11')).toBe('11‑2026');
    expect(rangeLabel('2019-03', null)).toBe('since 03‑2019');
    expect(rangeLabel('2019-03', '2024-08')).toBe('03‑2019 – 08‑2024');
  });
});
