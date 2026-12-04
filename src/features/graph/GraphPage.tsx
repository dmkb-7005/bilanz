import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Link } from 'react-router-dom';
import { BottomSheet } from '../../components/BottomSheet';
import { CheckIcon, ChevronDown, ChevronRight } from '../../components/icons';
import { updateSettings, useSettings, type GraphSettings } from '../../db/meta';
import { axisLabel, xTicks } from '../../domain/chartScale';
import { formatSigned } from '../../domain/display';
import { buildGraph, roundEuros, type GraphModel, type GraphSeries } from '../../domain/graph';
import { buildLedger } from '../../domain/ledger';
import { formatCents } from '../../domain/money';
import { addMonths, monthDiff, monthLabel } from '../../domain/months';
import { useVault } from '../../vault/VaultProvider';
import { TabHeader } from '../shared/TabHeader';
import s from './Graph.module.css';

const SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const shortName = (m: string) => SHORT[Number(m.slice(5, 7)) - 1] ?? '';
const whole = (cents: number) => formatCents(cents).replace(/,00$/, '').replace('-', '−');
const PERIODS = [['1y', '1 y'], ['3y', '3 y'], ['5y', '5 y'], ['all', 'All'], ['custom', 'Custom']] as const;

/** Graph (SCOPE §5.3, design 03): total and chosen sources over a period, optional linear forecast. */
export function GraphPage() {
  const vault = useVault();
  const settings = useSettings();
  const ledger = useMemo(() => buildLedger(vault.payload), [vault.payload]);
  const [sheet, setSheet] = useState(false);
  const g = settings?.graph;
  const model = useMemo(() => (g ? buildGraph(ledger, g) : null), [ledger, g]);
  if (!settings || !g) return null;
  const set = (patch: Partial<GraphSettings>) => void updateSettings({ graph: patch as GraphSettings });
  const order = ['total', ...ledger.sources.map((x) => x.id)];
  const toggle = (key: string) => {
    const next = g.series.includes(key) ? g.series.filter((k) => k !== key) : [...g.series, key];
    set({ series: order.filter((k) => next.includes(k)) });
  };

  if (!model) {
    return (
      <div className={s.grScreen}>
        <TabHeader title="Graph" className={s.grHeader} />
        <div className={`${s.glass} ${s.empty}`}>
          <h2 className={s.emptyTitle}>No values yet</h2>
          <Link to="/month-end" className={s.link}>Month-end<ChevronRight size={18} /></Link>
        </div>
      </div>
    );
  }

  const segmented = <T extends string | number>(label: string, options: readonly (readonly [T, string])[], value: T, onPick: (v: T) => void) => (
    <div role="group" aria-label={label} className={s.segmented}>
      {options.map(([v, text]) => (
        <button key={String(v)} type="button" aria-pressed={value === v} className={s.segment} onClick={() => onPick(v)}>{text}</button>
      ))}
    </div>
  );

  return (
    <div className={s.grScreen}>
      <TabHeader title="Graph" className={s.grHeader} />
      <div className={s.controls}>
        <div className={s.controlRow}>
          <div role="group" aria-label="Series" className={s.chips}>
            {model.series.map((x) => (
              <button key={x.key} type="button" aria-pressed="true" aria-label={`Hide ${x.label}`} className={s.chip} style={{ background: x.key === 'total' ? 'var(--accent)' : x.color }} onClick={() => toggle(x.key)}>
                <span className={s.chipDot} aria-hidden="true" />{x.label}
              </button>
            ))}
            <button type="button" aria-haspopup="dialog" className={s.sourcesChip} onClick={() => setSheet(true)}>Sources<ChevronDown size={16} /></button>
          </div>
          {segmented('Period', PERIODS, g.period, (period) => set({ period, from: period === 'custom' ? g.from ?? model.from : g.from, to: period === 'custom' ? g.to ?? model.to : g.to }))}
          <button type="button" role="switch" aria-checked={g.forecast} className={s.switchLabel} onClick={() => set({ forecast: !g.forecast })}>
            <span className={`${s.switch} ${g.forecast ? s.switchOn : ''}`} aria-hidden="true"><span className={s.switchKnob} /></span>Forecast
          </button>
        </div>
        {(g.period === 'custom' || g.forecast) && (
          <div className={`${s.controlRow} ${s.forecastRow}`}>
            {g.period === 'custom' && (
              <span className={s.customRow}>
                <label className={s.labelled}>From<input type="month" className={s.monthInput} value={g.from ?? model.from} onChange={(e) => e.target.value && set({ from: e.target.value })} /></label>
                <label className={s.labelled}>To<input type="month" className={s.monthInput} value={g.to ?? model.to} onChange={(e) => e.target.value && set({ to: e.target.value })} /></label>
              </span>
            )}
            {g.forecast && (
              <>
                <span className={s.labelled}>Based on{segmented('Based on', [[6, '6'], [12, '12'], [24, '24'], [36, '36']] as const, g.forecastN, (forecastN) => set({ forecastN }))}months</span>
                <span className={s.labelled}>Ahead{segmented('Ahead', [[6, '6'], [12, '12'], [24, '24'], [60, '60']] as const, g.forecastH, (forecastH) => set({ forecastH }))}months</span>
              </>
            )}
          </div>
        )}
      </div>

      <section aria-label="Chart" className={`${s.glass} ${s.chartCard}`}>
        {model.series.length === 0 ? <p className={s.noSeries}>No series chosen</p> : <LineChart model={model} />}
        {model.series.length > 0 && (
          <div className={`${s.legend} ${model.series.length > 1 ? s.legendTwo : ''}`}>
            {model.series.map((x) => <LegendItem key={x.key} series={x} />)}
          </div>
        )}
      </section>

      {sheet && (
        <BottomSheet title="Series" onClose={() => setSheet(false)}>
          <div className={s.sheetList}>
            {[{ id: 'total', label: 'Total', color: 'var(--accent)' }, ...ledger.sources].map((x) => {
              const on = g.series.includes(x.id);
              return (
                <button key={x.id} type="button" role="checkbox" aria-checked={on} className={s.check} onClick={() => toggle(x.id)}>
                  <span className={`${s.box} ${on ? s.boxOn : ''}`} aria-hidden="true">{on && <CheckIcon size={16} />}</span>
                  <span className={s.dot10} style={{ background: x.color }} aria-hidden="true" />
                  {x.label}
                </button>
              );
            })}
          </div>
        </BottomSheet>
      )}
    </div>
  );
}

function LegendItem({ series }: { series: GraphSeries }) {
  const f = series.forecast;
  return (
    <div className={s.legendItem}>
      <span className={s.legendName}><span className={s.dot10} style={{ background: series.color }} aria-hidden="true" />{series.label}</span>
      <span className={`${s.fig} ${s.legendValue}`}>{series.last ? formatCents(series.last.cents) : '—'}</span>
      {f && (
        <span className={`${s.fig} ${s.legendForecast}`}>
          {formatSigned(roundEuros(f.slope, 10)).replace(/,00$/, '')}/month · {shortName(f.end.month)} {f.end.month.slice(0, 4)} ≈ {whole(roundEuros(f.end.cents, 100))}
        </span>
      )}
      {series.notEnough && <span className={s.legendNone}>Not enough data for a forecast</span>}
    </div>
  );
}

const PAD = { left: 76, right: 8, top: 8, bottom: 30 };

function LineChart({ model }: { model: GraphModel }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [hover, setHover] = useState<number | null>(null);
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const { w, h } = size;
  const n = monthDiff(model.from, model.end) + 1;
  const plotR = Math.max(PAD.left + 10, w - PAD.right);
  const plotB = Math.max(PAD.top + 10, h - PAD.bottom);
  const step = n > 1 ? (plotR - PAD.left) / (n - 1) : 0;
  const x = (i: number) => (n > 1 ? PAD.left + i * step : (PAD.left + plotR) / 2);
  const xm = (m: string) => x(monthDiff(model.from, m));
  const { min, max } = model.y;
  const y = (c: number) => PAD.top + ((max - c) / (max - min || 1)) * (plotB - PAD.top);
  const dotR = n > 40 ? 2 : 3;
  const forecastFrom = model.end > model.to ? xm(model.to) : null;

  const valueAt = (series: GraphSeries, m: string): { cents: number; forecast: boolean } | null => {
    if (m <= model.to) {
      const p = series.points.find((q) => q.month === m);
      return p ? { cents: p.cents, forecast: false } : null;
    }
    const f = series.forecast?.line.find((q) => q.month === m);
    return f ? { cents: f.cents, forecast: true } : null;
  };

  const pick = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - r.left;
    if (px < PAD.left - 20 || n === 0) return setHover(null);
    setHover(Math.min(n - 1, Math.max(0, Math.round(step ? (px - PAD.left) / step : 0))));
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      const d = e.key === 'ArrowLeft' ? -1 : 1;
      setHover((hv) => Math.min(n - 1, Math.max(0, (hv ?? n - 1) + (hv === null ? 0 : d))));
    } else if (e.key === 'Escape') setHover(null);
  };

  const ticks = xTicks(model.from, model.end, n > 1 ? step : undefined);
  const hm = hover === null ? null : addMonths(model.from, hover);
  const tipLeft = hover === null ? 0 : x(hover) + 12 + 200 > w ? x(hover) - 12 - 200 : x(hover) + 12;
  const label = `${model.series.map((x2) => x2.label).join(', ')}, ${monthLabel(model.from)} to ${monthLabel(model.to)}`;

  return (
    <div
      ref={wrap}
      className={s.plotWrap}
      tabIndex={0}
      role="img"
      aria-label={label}
      onPointerMove={pick}
      onPointerDown={pick}
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse') setHover(null);
      }}
      onKeyDown={onKey}
      onBlur={() => setHover(null)}
    >
      {w > 0 && (
        <>
          <svg className={s.plot} width={w} height={h} aria-hidden="true">
            {forecastFrom !== null && <rect x={forecastFrom} y={0} width={plotR - forecastFrom} height={plotB} fill="rgba(255,255,255,.025)" />}
            {model.y.ticks.map((t) => (
              <line key={t} x1={PAD.left} x2={plotR} y1={y(t)} y2={y(t)} stroke={t === 0 && min < 0 ? '#9AA3B5' : 'rgba(255,255,255,.07)'} strokeWidth={t === 0 && min < 0 ? 1.5 : 1} />
            ))}
            {ticks.map((m) => <line key={m} x1={xm(m)} x2={xm(m)} y1={plotB} y2={plotB + 5} stroke="#4A5468" />)}
            {model.series.map((series) => {
              let d = '';
              let prev: string | null = null;
              for (const p of series.points) {
                d += `${prev !== null && monthDiff(prev, p.month) === 1 ? 'L' : 'M'}${xm(p.month).toFixed(1)} ${y(p.cents).toFixed(1)} `;
                prev = p.month;
              }
              const fc = series.forecast ? series.forecast.line.map((p, i) => `${i ? 'L' : 'M'}${xm(p.month).toFixed(1)} ${y(p.cents).toFixed(1)}`).join(' ') : '';
              return (
                <g key={series.key}>
                  {fc && <path d={fc} fill="none" stroke={series.color} strokeWidth={2} strokeDasharray="6 5" strokeLinecap="round" opacity={0.6} />}
                  <path d={d} fill="none" stroke={series.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                  {series.points.map((p) => <circle key={p.month} cx={xm(p.month)} cy={y(p.cents)} r={dotR} fill={series.color} />)}
                </g>
              );
            })}
            {hm !== null && hover !== null && (
              <>
                <line x1={x(hover)} x2={x(hover)} y1={0} y2={plotB} stroke="#B4BCCA" />
                {model.series.map((series) => {
                  const v = valueAt(series, hm);
                  return v && <circle key={series.key} cx={x(hover)} cy={y(v.cents)} r={5} fill="#1A1F2B" stroke={series.color} strokeWidth={2.5} />;
                })}
              </>
            )}
          </svg>
          {forecastFrom !== null && <span className={s.forecastLabel} style={{ left: forecastFrom + 8 }}>Forecast</span>}
          {model.y.ticks.map((t) => (
            <span key={t} className={s.yLabel} style={{ width: PAD.left - 12, top: y(t) - 8 }}>{axisLabel(t).replace('-', '−')}</span>
          ))}
          {ticks.map((m) => {
            const jan = m.endsWith('-01');
            const text = n <= 2 || jan ? `${shortName(m)} ${m.slice(0, 4)}` : shortName(m);
            return <span key={m} className={`${s.xLabel} ${jan ? s.xYear : ''} ${m > model.to ? s.xForecast : ''}`} style={{ left: xm(m) - 40, top: plotB + 8 }}>{text}</span>;
          })}
          {hm !== null && (
            <div role="tooltip" className={s.tooltip} style={{ left: tipLeft }}>
              <span className={s.tipTitle}>{monthLabel(hm)}{hm > model.to ? ' · Forecast' : ''}</span>
              {model.series.map((series) => {
                const v = valueAt(series, hm);
                return (
                  <span key={series.key} className={s.tipRow}>
                    <span className={s.dot8} style={{ background: series.color }} />
                    <span className={s.tipLabel}>{series.label}</span>
                    <span className={`${s.fig} ${s.tipValue}`} style={v ? undefined : { color: 'var(--muted)' }}>
                      {v ? (v.forecast ? `≈ ${whole(roundEuros(v.cents, 100))}` : formatCents(v.cents)) : '—'}
                    </span>
                  </span>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
