import { toCents } from './money';
import { addMonths, monthDiff } from './months';
import type { Point } from './ledger';

/*
 * Linear trend forecast (SCOPE §5.3, DATA-MODEL §4): least squares over the last N points with a value, projected
 * H months past the last point. Gaps are skipped, not filled.
 */

export const MIN_POINTS = 3;

export interface Forecast {
  /** cents per month, unrounded */
  slope: number;
  /** the points the trend was fitted to */
  basis: Point[];
  /** the last fitted point, then one point per month ahead (rounded to cents) */
  line: Point[];
  /** projected value at the last month */
  end: Point;
}

export function forecast(points: readonly Point[], n: number, h: number): Forecast | null {
  const basis = points.slice(-n);
  if (basis.length < MIN_POINTS || h < 1) return null;
  const origin = basis[0]!.month;
  const xs = basis.map((p) => monthDiff(origin, p.month));
  const ys = basis.map((p) => p.cents);
  const xMean = xs.reduce((a, b) => a + b, 0) / xs.length;
  const yMean = ys.reduce((a, b) => a + b, 0) / ys.length;
  let sxy = 0;
  let sxx = 0;
  for (let i = 0; i < xs.length; i++) {
    sxy += (xs[i]! - xMean) * (ys[i]! - yMean);
    sxx += (xs[i]! - xMean) ** 2;
  }
  if (sxx === 0) return null;
  const slope = sxy / sxx;
  const intercept = yMean - slope * xMean;
  const last = basis[basis.length - 1]!;
  const lastX = monthDiff(origin, last.month);
  // the dashed line starts at the trend's value for the last month, so it is continuous with itself
  const line: Point[] = [];
  for (let k = 0; k <= h; k++) {
    line.push({ month: addMonths(last.month, k), cents: toCents((intercept + slope * (lastX + k)) / 100) });
  }
  return { slope, basis, line, end: line[line.length - 1]! };
}
