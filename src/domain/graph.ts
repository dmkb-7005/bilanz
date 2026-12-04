import { yAxis, type YAxis } from './chartScale';
import { forecast, type Forecast } from './forecast';
import { seriesPoints, type Ledger, type Point } from './ledger';
import { addMonths } from './months';

/*
 * What the Graph draws (SCOPE §5.3, design 03): the period, one series per chosen line with its forecast, and
 * the value axis. Pure; the SVG component only maps it to pixels.
 */

export type Period = '1y' | '3y' | '5y' | 'all' | 'custom';

export interface GraphOptions {
  series: readonly string[];
  period: Period;
  from: string | null;
  to: string | null;
  forecast: boolean;
  forecastN: number;
  forecastH: number;
}

export interface GraphSeries {
  key: string;
  label: string;
  color: string;
  /** values inside the period (gaps stay gaps) */
  points: Point[];
  /** the last value in the period */
  last: Point | null;
  /** null when off or not enough data */
  forecast: Forecast | null;
  /** forecast on, but fewer than 3 months with values */
  notEnough: boolean;
}

export interface GraphModel {
  from: string;
  /** last month of the period */
  to: string;
  /** last month drawn: `to`, or the end of the forecast */
  end: string;
  series: GraphSeries[];
  y: YAxis;
}

export const TOTAL_COLOR = '#E6EAF2';
const YEARS: Record<'1y' | '3y' | '5y', number> = { '1y': 1, '3y': 3, '5y': 5 };

/** The period's months: presets end at the last month with a value; Custom uses the chosen months. */
export function periodRange(first: string, last: string, o: Pick<GraphOptions, 'period' | 'from' | 'to'>): { from: string; to: string } {
  if (o.period === 'all') return { from: first, to: last };
  if (o.period === 'custom') {
    const from = o.from && o.from >= first ? o.from : first;
    const to = o.to && o.to <= last ? o.to : last;
    return from <= to ? { from, to } : { from: to, to: from };
  }
  const from = addMonths(last, -(YEARS[o.period] * 12 - 1));
  return { from: from < first ? first : from, to: last };
}

/** Null when there are no values at all. */
export function buildGraph(ledger: Ledger, o: GraphOptions): GraphModel | null {
  const withValues = ledger.rows.filter((r) => r.total !== null);
  if (withValues.length === 0) return null;
  const first = withValues[withValues.length - 1]!.month;
  const last = withValues[0]!.month;
  const { from, to } = periodRange(first, last, o);
  const byId = new Map(ledger.sources.map((s) => [s.id, s]));
  const keys = o.series.filter((k) => k === 'total' || byId.has(k));
  const series: GraphSeries[] = keys.map((key) => {
    const source = key === 'total' ? null : byId.get(key)!;
    const all = seriesPoints(ledger, key, first, to);
    const points = all.filter((p) => p.month >= from);
    const f = o.forecast ? forecast(all, o.forecastN, o.forecastH) : null;
    return {
      key,
      label: source ? source.label : 'Total',
      color: source ? source.color : TOTAL_COLOR,
      points,
      last: points[points.length - 1] ?? null,
      forecast: f,
      notEnough: o.forecast && f === null,
    };
  });
  const values = series.flatMap((s) => [...s.points.map((p) => p.cents), ...(s.forecast ? s.forecast.line.map((p) => p.cents) : [])]);
  if (series.length > 1) values.push(0); // several series: the axis starts at €0 (design 03)
  const end = series.reduce((m, s) => (s.forecast && s.forecast.end.month > m ? s.forecast.end.month : m), to);
  return { from, to, end, series, y: yAxis(values) };
}

/** Forecast values in the tooltip and legend are rounded to €100; the slope to €10 (design 03). */
export function roundEuros(cents: number, euros: number): number {
  const step = euros * 100;
  return Math.sign(cents) * Math.round(Math.abs(cents) / step) * step;
}
