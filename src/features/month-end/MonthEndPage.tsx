import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { AlertIcon, BackIcon, CarryIcon, CheckIcon, ChevronDown, ChevronRight, CloseIcon, DownloadIcon, WarnIcon } from '../../components/icons';
import { useSnackbar } from '../../components/Snackbar';
import { formatChange, formatPct, formatSigned, prettyExpression, trend } from '../../domain/display';
import { liveBalance, monthNote } from '../../domain/entries';
import { amountView, expressionForEdit, hardwareKey, pressKey, valueFromKeypad } from '../../domain/keypad';
import { buildLedger } from '../../domain/ledger';
import { formatCents } from '../../domain/money';
import { defaultMonthEnd, monthLabel, monthOf, nextMonth, prevMonth } from '../../domain/months';
import { LIMITS, type Source } from '../../domain/records';
import { useVault } from '../../vault/VaultProvider';
import { TabHeader } from '../shared/TabHeader';
import { Keypad } from './Keypad';
import s from './MonthEnd.module.css';

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const shortName = (m: string) => SHORT[Number(m.slice(5, 7)) - 1] ?? '';

function useWide(): boolean {
  const query = '(min-width: 900px)';
  const [wide, setWide] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setWide(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return wide;
}

/** Month-end (SCOPE §5.2, design 02): enter the month-end balances, one source after the other. */
export function MonthEndPage() {
  const { month: param } = useParams();
  const current = monthOf(new Date());
  if (param !== undefined && (!MONTH.test(param) || param > current)) return <Navigate to="/month-end" replace />;
  const month = param ?? defaultMonthEnd(new Date());
  return <MonthEnd key={month} month={month} current={current} />;
}

function MonthEnd({ month, current }: { month: string; current: string }) {
  const vault = useVault();
  const navigate = useNavigate();
  const snackbar = useSnackbar();
  const wide = useWide();
  const ledger = useMemo(() => buildLedger(vault.payload, month), [vault.payload, month]);
  const row = ledger.byMonth.get(month)!;
  const active: Source[] = useMemo(() => ledger.sources.filter((src) => row.activeIds.includes(src.id)), [ledger, row]);
  const firstMonth = ledger.sources.reduce<string | null>((min, src) => (min === null || src.firstMonth < min ? src.firstMonth : min), null);
  const previous = prevMonth(month);

  const [selected, setSelected] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const picker = useRef<HTMLInputElement>(null);
  const draftRef = useRef(draft);
  draftRef.current = draft;

  const stored = useCallback((id: string) => liveBalance(vault.payload, id, month), [vault.payload, month]);
  const editText = useCallback((id: string) => {
    const b = stored(id);
    return b ? expressionForEdit(b.expression, b.amountCents) : '';
  }, [stored]);

  const select = useCallback((id: string | null) => {
    setSelected(id);
    setDraft(id ? editText(id) : '');
  }, [editText]);

  // laptop: start on the first source without a value
  const started = useRef(false);
  useEffect(() => {
    if (started.current || !wide) return;
    started.current = true;
    const first = active.find((src) => !row.cells.has(src.id));
    if (first) select(first.id);
  }, [wide, active, row, select]);

  /** Saves the draft of the selected row if it changed and evaluates; true when there is nothing left to save. */
  const commit = useCallback(async (): Promise<boolean> => {
    if (!selected) return true;
    const text = draftRef.current;
    if (text === editText(selected)) return true;
    if (text === '') return true; // emptied with backspace: Clear value removes a value
    if (!valueFromKeypad(text)) return false;
    return vault.setBalance(selected, month, text);
  }, [selected, editText, vault, month]);

  const nextEmpty = (after: string) => {
    const order = active.map((src) => src.id);
    const start = order.indexOf(after);
    for (let k = 1; k <= order.length; k++) {
      const id = order[(start + k) % order.length]!;
      if (id !== after && !row.cells.has(id)) return id;
    }
    return null;
  };

  const done = async () => {
    if (!selected) return;
    const id = selected;
    if (!(await commit())) return;
    select(nextEmpty(id));
  };
  const move = async (direction: -1 | 1) => {
    if (!selected) return;
    const order = active.map((src) => src.id);
    const target = order[order.indexOf(selected) + direction];
    if (!target) return;
    if (!(await commit())) return;
    select(target);
  };
  const pick = async (id: string) => {
    if (id === selected) return select(null);
    if (!(await commit())) return;
    select(id);
  };
  const clear = async () => {
    if (!selected) return;
    const undo = await vault.clearBalance(selected, month);
    setDraft('');
    snackbar.show({ message: 'Value cleared', actionLabel: 'Undo', onAction: () => void undo() });
  };

  // laptop keyboard → keypad (not while typing the note)
  useEffect(() => {
    if (!selected) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT')) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        void move(e.key === 'ArrowDown' ? 1 : -1);
        return;
      }
      const action = hardwareKey(e.key);
      if (!action) return;
      e.preventDefault();
      if (action.kind === 'key') setDraft((d) => pressKey(d, action.key));
      else if (action.kind === 'done') void done();
      else select(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const go = (m: string) => navigate(`/month-end/${m}`, { replace: true });
  const canBack = firstMonth !== null && month > firstMonth;
  const canForward = month < current;

  const monthBar = (
    <section aria-label="Month" className={`${s.glass} ${s.bar}`}>
      <div className={s.switcher}>
        <button type="button" className={s.round} aria-label="Previous month" disabled={!canBack} onClick={() => go(prevMonth(month))}><BackIcon size={20} /></button>
        <button
          type="button"
          className={s.monthButton}
          aria-label={`${monthLabel(month)}, pick a month`}
          onClick={() => {
            try {
              picker.current?.showPicker();
            } catch {
              picker.current?.focus();
            }
          }}
        >
          {monthLabel(month)}
          <ChevronDown size={18} />
          <input
            ref={picker}
            type="month"
            tabIndex={-1}
            aria-hidden="true"
            className={s.monthPicker}
            value={month}
            min={firstMonth ?? undefined}
            max={current}
            onChange={(e) => {
              const m = e.target.value;
              if (MONTH.test(m) && m <= current) go(m);
            }}
          />
        </button>
        <button type="button" className={s.round} aria-label="Next month" disabled={!canForward} onClick={() => go(nextMonth(month))}><ChevronRight size={20} /></button>
      </div>
      {active.length > 0 && (
        <>
          <div className={s.progress}>
            <span className={s.progressText}>{row.entered} of {active.length} entered</span>
            <span className={s.progressTrack}><span className={`${s.progressFill} ${row.complete ? s.progressDone : ''}`} style={{ width: `${(row.entered / active.length) * 100}%` }} /></span>
          </div>
          <div className={s.running}>
            <span className={`${s.fig} ${s.runningTotal}`}>{formatCents(row.total ?? 0)}</span>
            {!row.complete && <span className={s.badge}><WarnIcon size={14} />Incomplete · {row.missingIds.length} missing</span>}
            {row.complete && row.delta !== null && <ChangePill delta={row.delta} pct={null} approx={row.deltaIncomplete} />}
          </div>
        </>
      )}
    </section>
  );

  if (active.length === 0) {
    return (
      <div className={s.meScreen}>
        <TabHeader title="Month-end" className={s.meHeader} />
        {monthBar}
        <div className={`${s.glass} ${s.empty}`}>
          <h2 className={s.emptyTitle}>No sources active in {monthLabel(month)}</h2>
          <Link to="/settings/sources" className={s.link}>Sources<ChevronRight size={18} /></Link>
        </div>
      </div>
    );
  }

  const sel = selected ? active.find((src) => src.id === selected) ?? null : null;
  const view = amountView(draft);
  const valid = draft === '' || valueFromKeypad(draft) !== null;

  return (
    <div className={s.meScreen}>
      <TabHeader title="Month-end" className={s.meHeader} />
      {monthBar}
      <div className={s.body}>
        <div className={s.listColumn}>
          <div role="list" aria-label="Sources" className={`${s.glass} ${s.list}`}>
            {active.map((src) => (
              <SourceRow
                key={src.id}
                source={src}
                month={month}
                previousMonth={previous}
                selected={src.id === selected}
                onPick={() => void pick(src.id)}
                onCarry={() => {
                  const prev = liveBalance(vault.payload, src.id, previous);
                  void vault.carryOver(src.id, month).then((ok) => {
                    if (ok && prev && src.id === selected) setDraft(expressionForEdit('', prev.amountCents));
                  });
                }}
              />
            ))}
          </div>
          <NoteCard month={month} />
        </div>

        {sel && (
          <section aria-label={`Amount for ${sel.label}`} className={`${s.glass} ${s.panel}`}>
            <div className={s.panelHead}>
              <span className={s.panelTitle}>
                <span className={s.dot} style={{ background: sel.color }} aria-hidden="true" />
                <span className={s.rowNameText}>{sel.label}</span>
                <span className={s.panelMonth}>{shortName(month)} {month.slice(0, 4)}</span>
              </span>
              <button type="button" className={s.close} aria-label="Close" onClick={() => select(null)}><CloseIcon size={20} /></button>
            </div>
            <div className={s.panelBody}>
              <div className={s.panelMain}>
                <div role="status" className={`${s.amount} ${view.state === 'error' ? s.amountError : ''}`}>
                  <span className={`${s.fig} ${s.amountExpr}`}><bdi>{view.line !== null ? prettyExpression(draft) : ' '}</bdi></span>
                  {view.state === 'error' ? (
                    <span className={s.amountMessage}><AlertIcon size={18} />{view.message}</span>
                  ) : (
                    <span className={`${s.fig} ${s.amountResult} ${view.state === 'empty' ? s.amountEmpty : ''}`}>{view.big}</span>
                  )}
                </div>
                <Keypad value={draft} onChange={setDraft} />
              </div>
              <div className={s.actions}>
                <button type="button" className={s.done} disabled={!valid} onClick={() => void done()}><CheckIcon size={20} />Done</button>
                <button type="button" className={s.clear} disabled={!row.cells.has(sel.id)} onClick={() => void clear()}>Clear value</button>
              </div>
            </div>
          </section>
        )}

        {!sel && wide && row.complete && (
          <section aria-label="Month complete" className={`${s.glass} ${s.complete}`}>
            <span className={s.completeIcon}><CheckIcon size={26} /></span>
            <span className={s.completeTitle}>{monthLabel(month)} complete</span>
            <span className={`${s.fig} ${s.completeTotal}`}>{formatCents(row.total ?? 0)}</span>
            {row.delta !== null && <ChangePill delta={row.delta} pct={row.deltaPct} approx={row.deltaIncomplete} className={s.completePill} />}
            <Link to="/" className={s.secondary}>Overview</Link>
          </section>
        )}
      </div>
    </div>
  );
}

function ChangePill({ delta, pct, approx, className = '' }: { delta: number; pct: number | null; approx: boolean; className?: string }) {
  const tone = trend(delta) === 'up' ? s.pillUp : trend(delta) === 'down' ? s.pillDown : s.pillFlat;
  return (
    <span className={`${s.fig} ${s.pill} ${tone} ${className}`}>
      {approx ? '≈ ' : ''}{formatChange(delta)}{pct !== null ? ` · ${formatPct(pct)}` : ''}
    </span>
  );
}

function SourceRow({ source, month, previousMonth, selected, onPick, onCarry }: {
  source: Source;
  month: string;
  previousMonth: string;
  selected: boolean;
  onPick: () => void;
  onCarry: () => void;
}) {
  const vault = useVault();
  const value = liveBalance(vault.payload, source.id, month);
  const prev = liveBalance(vault.payload, source.id, previousMonth);
  const canCarry = prev !== null && (value === null || value.amountCents !== prev.amountCents);
  const delta = value && prev ? value.amountCents - prev.amountCents : null;
  return (
    <div role="listitem" className={s.rowWrap}>
      <div className={`${s.row} ${selected ? s.rowSelected : ''}`} onClick={onPick}>
        <button type="button" className={s.rowLabel} aria-pressed={selected} onClick={(e) => { e.stopPropagation(); onPick(); }}>
          <span className={s.rowName}><span className={s.dot} style={{ background: source.color }} aria-hidden="true" /><span className={s.rowNameText}>{source.label}</span></span>
          <span className={`${s.fig} ${s.rowPrev}`}>{shortName(previousMonth)} {prev ? formatCents(prev.amountCents) : '—'}</span>
        </button>
        <span className={s.carryCell}>
          {canCarry && (
            <button type="button" className={s.carry} aria-label={`Same as last month: ${formatCents(prev.amountCents)}`} onClick={(e) => { e.stopPropagation(); onCarry(); }}>
              <CarryIcon />= {shortName(previousMonth)}
            </button>
          )}
        </span>
        <button type="button" className={s.rowValue} tabIndex={-1} aria-hidden="true" onClick={(e) => { e.stopPropagation(); onPick(); }}>
          {value ? (
            <>
              <span className={`${s.fig} ${s.value}`}>{formatCents(value.amountCents)}</span>
              <span className={s.valueLine}>
                {value.expression && <span className={`${s.fig} ${s.muted}`}>{prettyExpression(value.expression)}</span>}
                {delta !== null && delta !== 0 && <span className={`${s.fig} ${s.changeSmall} ${trend(delta) === 'up' ? s.up : s.down}`}>{formatSigned(delta)}</span>}
                {value.origin === 'carried' && <span className={s.origin}><CarryIcon size={12} />Carried over</span>}
                {value.origin === 'imported' && <span className={s.origin}><DownloadIcon size={12} />Imported</span>}
              </span>
            </>
          ) : (
            <span className={s.placeholder}>—</span>
          )}
        </button>
      </div>
    </div>
  );
}

/** The month's note, saved when leaving the field (or when the screen closes). */
function NoteCard({ month }: { month: string }) {
  const vault = useVault();
  const saved = monthNote(vault.payload, month)?.text ?? '';
  const [text, setText] = useState(saved);
  const [focused, setFocused] = useState(false);
  const latest = useRef({ text, saved });
  latest.current = { text, saved };
  // another device changed it while we're not editing: show that
  useEffect(() => {
    if (!focused) setText(saved);
  }, [saved, focused]);
  useEffect(() => () => {
    if (latest.current.text.trim() !== latest.current.saved) void vault.setMonthNote(month, latest.current.text).catch(() => undefined);
  }, [month]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className={`${s.glass} ${s.noteCard}`}>
      <label htmlFor="month-note" className={s.noteLabel}>Note</label>
      <textarea
        id="month-note"
        className={s.noteArea}
        rows={3}
        maxLength={LIMITS.monthNote}
        value={text}
        onFocus={() => setFocused(true)}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => {
          setFocused(false);
          if (text.trim() !== saved) void vault.setMonthNote(month, text);
        }}
      />
      <span className={`${s.fig} ${s.noteCount}`}>{text.length} / 1.000</span>
    </div>
  );
}
