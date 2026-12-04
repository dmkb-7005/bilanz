import { addMonths, monthDiff } from './months';

/*
 * Axes for the hand-written SVG chart (DATA-MODEL §4). Pure numbers; the component turns them into pixels.
 */

/** A "nice" step (1, 2 or 5 × 10ⁿ) so that `range / step` is close to `target` intervals. */
export function niceStep(range: number, target: number): number {
  if (!(range > 0)) return 1;
  const rough = range / target;
  const power = 10 ** Math.floor(Math.log10(rough));
  const f = rough / power;
  const nice = f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10;
  return nice * power;
}

export interface YAxis {
  min: number;
  max: number;
  step: number;
  ticks: number[];
}

/**
 * Value axis in cents: covers every value, includes 0 when the data comes within 20 % of it (or crosses it),
 * pads 5 %, and rounds out to 5–7 nice ticks. A flat series gets a band around its value.
 */
export function yAxis(values: readonly number[]): YAxis {
  if (values.length === 0) return { min: 0, max: 100_00, step: 20_00, ticks: [0, 20_00, 40_00, 60_00, 80_00, 100_00] };
  let lo = Math.min(...values);
  let hi = Math.max(...values);
  if (lo === hi) {
    const band = Math.max(Math.abs(lo) * 0.1, 100_00);
    lo -= band;
    hi += band;
  }
  if (lo > 0 && lo <= 0.2 * hi) lo = 0;
  if (hi < 0 && hi >= 0.2 * lo) hi = 0;
  const pad = (hi - lo) * 0.05;
  const paddedLo = lo === 0 ? 0 : lo - pad;
  const paddedHi = hi === 0 ? 0 : hi + pad;
  const step = niceStep(paddedHi - paddedLo, 5);
  const min = Math.floor(paddedLo / step) * step;
  const max = Math.ceil(paddedHi / step) * step;
  const ticks: number[] = [];
  for (let v = min; v <= max + step / 2; v += step) ticks.push(Math.round(v));
  return { min, max, step, ticks };
}

/**
 * Month labels on the x axis: every month up to 24 months, every quarter up to 72, else every January. With
 * the chart's width (`pxPerMonth`), the step grows until labels are at least `minGap` px apart (1, 3, 6, 12).
 */
export function xTicks(from: string, to: string, pxPerMonth?: number, minGap = 64): string[] {
  const span = monthDiff(from, to);
  if (span < 0) return [];
  let every = span <= 24 ? 1 : span <= 72 ? 3 : 12;
  if (pxPerMonth !== undefined && pxPerMonth > 0) {
    for (const e of [1, 3, 6, 12]) {
      if (e < every) continue;
      every = e;
      if (e * pxPerMonth >= minGap) break;
    }
  }
  const ticks: string[] = [];
  for (let i = 0; i <= span; i++) {
    const m = addMonths(from, i);
    const month = Number(m.slice(5));
    if (every === 1 || (month - 1) % every === 0) ticks.push(m);
  }
  return ticks;
}

/** Short axis label: `€0`, `€950`, `€48k`, `€1,25M`, `-€3k` (decimal comma, like the rest of the app). */
export function axisLabel(cents: number): string {
  const euros = cents / 100;
  const abs = Math.abs(euros);
  const sign = euros < 0 ? '-' : '';
  const trim = (n: number, d: number) => {
    const s = n.toFixed(d);
    return (s.includes('.') ? s.replace(/\.?0+$/, '') : s).replace('.', ',');
  };
  if (abs >= 1_000_000) return `${sign}€${trim(abs / 1_000_000, 2)}M`;
  if (abs >= 1_000) return `${sign}€${trim(abs / 1_000, 1)}k`;
  return `${sign}€${trim(abs, 0)}`;
}
