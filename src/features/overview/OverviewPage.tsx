import { useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { formStyles } from '../../components/form/Form';
import { ChevronRight, NoteIcon, PlusIcon, UploadIcon, WarnIcon } from '../../components/icons';
import { updateSettings, useSettings } from '../../db/meta';
import { auditLine, formatChange, formatPct, formatSigned, trend } from '../../domain/display';
import { deviceName } from '../../domain/entries';
import { buildLedger, heroRow, type MonthRow } from '../../domain/ledger';
import { formatCents } from '../../domain/money';
import { monthLabel, monthShort } from '../../domain/months';
import type { Source } from '../../domain/records';
import { useVault } from '../../vault/VaultProvider';
import { TabHeader } from '../shared/TabHeader';
import s from './Overview.module.css';

/** Kept while the app runs: coming back from Month-end opens the table where it was (playbook §7). */
const memory = { top: 0, left: 0 };

type Tip = { text: string; x: number; y: number; key: string } | null;

const trendClass = (cents: number) => s[trend(cents)];

/** Overview (SCOPE §5.1, design 01): hero, Totals / All sources switch, month table. Read-only. */
export function OverviewPage() {
  const vault = useVault();
  const settings = useSettings();
  const navigate = useNavigate();
  const ledger = useMemo(() => buildLedger(vault.payload), [vault.payload]);
  const scroll = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<Tip>(null);
  const view = settings?.overviewView ?? 'totals';

  // restore the scroll position (also after switching the view)
  useLayoutEffect(() => {
    if (!scroll.current) return;
    scroll.current.scrollTop = memory.top;
    scroll.current.scrollLeft = memory.left;
  }, [view, settings === undefined]);

  if (!settings) return null;
  const hero = heroRow(ledger);
  const goTo = (month: string) => navigate(`/month-end/${month}`);
  const name = (id: string) => deviceName(vault.payload, id);

  if (ledger.sources.length === 0 || !hero) {
    return (
      <div className={s.ovScreen}>
        <TabHeader title="Overview" className={s.ovHeader} />
        <div className={`${s.ovGlass} ${s.ovEmpty}`}>
          <h2 className={s.ovEmptyTitle}>{ledger.sources.length === 0 ? 'No sources yet' : 'No values yet'}</h2>
          {ledger.sources.length === 0 ? (
            <Link to="/settings/sources" className={formStyles.primary}><PlusIcon />Add sources</Link>
          ) : (
            <Link to="/month-end" className={formStyles.primary}>Enter month-end balances</Link>
          )}
          <Link to="/settings/import" className={`${formStyles.primary} ${s.ovSecondary}`}><UploadIcon />Import history from CSV</Link>
        </div>
      </div>
    );
  }

  const showTip = (key: string, text: string, el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    setTip({ key, text, x: Math.min(r.left, window.innerWidth - 330), y: r.bottom + 6 });
  };
  /** Hover on the laptop; long-press (500 ms) on the tablet. */
  const tipHandlers = (key: string, text: string) => {
    let timer: number | undefined;
    return {
      onPointerEnter: (e: ReactPointerEvent<HTMLElement>) => {
        if (e.pointerType === 'mouse') showTip(key, text, e.currentTarget);
      },
      onPointerLeave: () => {
        window.clearTimeout(timer);
        setTip((t) => (t?.key === key ? null : t));
      },
      onPointerDown: (e: ReactPointerEvent<HTMLElement>) => {
        if (e.pointerType === 'mouse') return;
        const el = e.currentTarget;
        timer = window.setTimeout(() => showTip(key, text, el), 500);
      },
      onPointerUp: () => window.clearTimeout(timer),
      onPointerCancel: () => window.clearTimeout(timer),
    };
  };
  const noteButton = (row: MonthRow) =>
    row.note && (
      <button
        type="button"
        className={s.ovNoteButton}
        aria-label={`Note: ${row.note.text}`}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (tip?.key === `note-${row.month}`) setTip(null);
          else showTip(`note-${row.month}`, row.note!.text, e.currentTarget);
        }}
        onPointerEnter={(e) => {
          if (e.pointerType === 'mouse') showTip(`note-${row.month}`, row.note!.text, e.currentTarget);
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === 'mouse') setTip(null);
        }}
      >
        <NoteIcon size={16} />
      </button>
    );

  const heroIncomplete = !hero.complete;
  const heroChangeClass = hero.delta === null ? s.ovPillFlat : hero.delta > 0 ? s.ovPillUp : hero.delta < 0 ? s.ovPillDown : s.ovPillFlat;

  return (
    <div className={s.ovScreen} onScroll={() => setTip(null)}>
      <TabHeader title="Overview" className={s.ovHeader} />

      <section aria-label="Total" className={`${s.ovGlass} ${s.ovHero}`}>
        <div className={s.ovHeroLine}>
          <Link to={`/month-end/${hero.month}`} className={s.ovHeroMonth}>{monthLabel(hero.month)}<ChevronRight size={18} /></Link>
          {heroIncomplete && (
            <Link to={`/month-end/${hero.month}`} className={s.ovBadge}><WarnIcon size={14} />Incomplete · {hero.missingIds.length} missing</Link>
          )}
        </div>
        <div className={`${s.fig} ${s.ovHeroTotal}`}>{formatCents(hero.total ?? 0)}</div>
        <div className={s.ovHeroChanges}>
          {hero.delta !== null && (
            <span className={`${s.fig} ${s.ovChangePill} ${heroChangeClass}`}>
              {hero.deltaIncomplete ? '≈ ' : ''}{formatChange(hero.delta)}{hero.deltaPct !== null ? ` · ${formatPct(hero.deltaPct)}` : ''}
            </span>
          )}
          {hero.change12 !== null && (
            <span className={s.ovYear}>12 months<span className={`${s.fig} ${s.ovYearValue} ${trendClass(hero.change12)}`}>{hero.change12Incomplete ? '≈ ' : ''}{formatChange(hero.change12)}</span></span>
          )}
        </div>
      </section>

      <div className={s.ovSwitchRow}>
        <div role="group" aria-label="View" className={s.ovSwitch}>
          {(['totals', 'all'] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              className={s.ovSegment}
              onClick={() => {
                if (scroll.current) memory.top = scroll.current.scrollTop;
                memory.left = 0;
                void updateSettings({ overviewView: v });
              }}
            >
              {v === 'totals' ? 'Totals' : 'All sources'}
            </button>
          ))}
        </div>
      </div>

      <div className={`${s.ovGlass} ${s.ovTableCard}`}>
        <div
          ref={scroll}
          className={s.ovScroll}
          onScroll={(e) => {
            memory.top = e.currentTarget.scrollTop;
            memory.left = e.currentTarget.scrollLeft;
            if (tip) setTip(null);
          }}
        >
          {view === 'totals' ? (
            <div role="table" aria-label="Monthly totals">
              <div role="row" className={`${s.ovTotalsRow} ${s.ovTotalsHead}`}>
                <span role="columnheader">Month</span>
                <span role="columnheader" className={s.ovRight}>Total</span>
                <span role="columnheader" className={s.ovRight}>Change</span>
                <span role="columnheader" className={s.ovRight}>%</span>
                <span />
              </div>
              {ledger.rows.map((row) =>
                row.total === null ? (
                  <div key={row.month} role="row" className={`${s.ovTotalsRow} ${s.ovTotalsGap}`}>
                    <span className={s.fig}>{monthShort(row.month)}</span>
                    <span className={s.ovNoValues}>No values</span>
                    <span />
                  </div>
                ) : (
                  <Link key={row.month} to={`/month-end/${row.month}`} role="row" className={`${s.ovTotalsRow} ${s.ovTotalsData}`}>
                    <span className={s.ovMonthCell}><span className={`${s.fig} ${s.ovMonth}`}>{monthShort(row.month)}</span>{noteButton(row)}</span>
                    <span className={s.ovTotalCell}>
                      {row.missingIds.length > 0 && <span className={s.ovMissing}>{row.missingIds.length} missing</span>}
                      <span className={`${s.fig} ${s.ovFigure}`}>{formatCents(row.total)}</span>
                    </span>
                    <ChangeText row={row} kind="value" />
                    <ChangeText row={row} kind="pct" />
                    <span className={s.ovChevron} aria-hidden="true"><ChevronRight size={18} /></span>
                  </Link>
                ),
              )}
            </div>
          ) : (
            <SourcesTable
              rows={ledger.rows}
              sources={ledger.sources}
              hoverKey={tip?.key ?? null}
              onMonth={goTo}
              noteButton={noteButton}
              cellProps={(key, text) => tipHandlers(key, text)}
              audit={(b) => auditLine(b, name)}
            />
          )}
        </div>
      </div>
      {tip && <div role="tooltip" className={s.ovTooltip} style={{ left: tip.x, top: tip.y }}>{tip.text}</div>}
    </div>
  );
}

/** Change of a month in the Totals view: `▲ +€1.327,50` and `+0,7 %`; "≈" and muted italic when incomplete. */
function ChangeText({ row, kind }: { row: MonthRow; kind: 'value' | 'pct' }) {
  const cls = `${s.fig} ${s.ovRight} ${kind === 'value' ? s.ovFigure : s.ovPct}`;
  if (row.delta === null) return <span className={`${cls} ${s.muted}`}>{kind === 'value' ? '—' : ''}</span>;
  const text = kind === 'value' ? formatChange(row.delta) : row.deltaPct === null ? '' : formatPct(row.deltaPct);
  if (row.deltaIncomplete) return <span className={`${cls} ${s.approx}`}>{text && `≈ ${text}`}</span>;
  return <span className={`${cls} ${trendClass(row.delta)}`}>{text}</span>;
}

function SourcesTable({
  rows,
  sources,
  hoverKey,
  onMonth,
  noteButton,
  cellProps,
  audit,
}: {
  rows: MonthRow[];
  sources: Source[];
  hoverKey: string | null;
  onMonth: (month: string) => void;
  noteButton: (row: MonthRow) => ReactNode;
  cellProps: (key: string, text: string) => object;
  audit: (b: NonNullable<ReturnType<MonthRow['cells']['get']>>['balance']) => string;
}) {
  const columns = `104px 206px repeat(${sources.length}, 128px)`;
  return (
    <div role="table" aria-label="Balances per source">
      <div role="row" className={`${s.ovSrcRow} ${s.ovSrcHead}`} style={{ gridTemplateColumns: columns }}>
        <span role="columnheader" className={s.ovPinMonth}>Month</span>
        <span role="columnheader" className={s.ovPinTotal}>Total</span>
        {sources.map((src) => (
          <span key={src.id} role="columnheader" className={s.ovSrcHeader} title={src.label}>
            <span className={s.ovDot} style={{ background: src.color }} aria-hidden="true" />
            <span className={s.ovSrcHeaderLabel}>{src.label}</span>
          </span>
        ))}
      </div>
      {rows.map((row) => {
        const gap = row.total === null;
        const incomplete = row.deltaIncomplete;
        return (
          <div key={row.month} role="row" className={`${s.ovSrcRow} ${gap ? s.ovSrcGap : s.ovSrcData}`} style={{ gridTemplateColumns: columns }}>
            <button type="button" role="rowheader" className={s.ovPinMonth} onClick={() => onMonth(row.month)} aria-label={`Month-end ${monthLabel(row.month)}`}>
              <span className={`${s.fig} ${s.ovMonth} ${gap ? s.muted : ''}`}>{monthShort(row.month)}</span>
              {noteButton(row)}
            </button>
            <span role="cell" className={s.ovPinTotal}>
              {gap ? (
                <span className={`${s.ovSmall} ${s.approx}`}>No values</span>
              ) : (
                <>
                  <span className={`${s.fig} ${s.ovValue}`}>{formatCents(row.total!)}</span>
                  {row.delta !== null ? (
                    <span className={`${s.fig} ${s.ovSmall} ${incomplete ? s.approx : trendClass(row.delta)}`}>{incomplete ? '≈ ' : ''}{formatSigned(row.delta)}</span>
                  ) : (
                    <span className={`${s.fig} ${s.ovSmall} ${s.muted}`}>—</span>
                  )}
                </>
              )}
            </span>
            {sources.map((src) => {
              const cell = row.cells.get(src.id);
              if (cell) {
                const key = `${src.id}:${row.month}`;
                return (
                  <span key={src.id} role="cell" className={`${s.ovCell} ${hoverKey === key ? s.ovCellHover : ''}`} {...cellProps(key, audit(cell.balance))}>
                    <span className={`${s.fig} ${s.ovValue}`}>{formatCents(cell.balance.amountCents)}</span>
                    {cell.delta !== null && cell.delta !== 0 && <span className={`${s.fig} ${s.ovSmall} ${trendClass(cell.delta)}`}>{formatSigned(cell.delta)}</span>}
                  </span>
                );
              }
              if (row.missingIds.includes(src.id)) {
                return <span key={src.id} role="cell" className={`${s.ovCell} ${s.ovCellMissing}`} aria-label="Missing"><span className={`${s.fig} ${s.ovValue}`}>—</span></span>;
              }
              return <span key={src.id} role="cell" className={s.ovCell} />;
            })}
          </div>
        );
      })}
    </div>
  );
}
