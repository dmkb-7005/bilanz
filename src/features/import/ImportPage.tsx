import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGoBack } from '../../app/useGoBack';
import { FormScreen, formStyles, Note } from '../../components/form/Form';
import { CheckIcon, FileIcon } from '../../components/icons';
import { useSnackbar } from '../../components/Snackbar';
import { readCsv } from '../../domain/csv';
import { analyseImport, planImport, type ColumnRole, type Decision, type ImportAnalysis, type ImportPlan, type PlannedValue } from '../../domain/importPlan';
import { formatCents } from '../../domain/money';
import { monthLabel, monthOf, monthShort } from '../../domain/months';
import { sortedSources } from '../../domain/sources';
import { useVault } from '../../vault/VaultProvider';
import s from './Import.module.css';

type Analysis = Extract<ImportAnalysis, { ok: true }>;
type Plan = Extract<ImportPlan, { ok: true }>;
type Step =
  | { kind: 'choose'; error: string | null }
  | { kind: 'summary'; fileName: string; analysis: Analysis }
  | { kind: 'review'; fileName: string; analysis: Analysis; plan: Plan; order: string[] }
  | { kind: 'done'; fileName: string; imported: number; created: number; replaced: number; kept: number };

const plural = (n: number, one: string, many: string) => `${n.toLocaleString('de-DE')} ${n === 1 ? one : many}`;

/** Settings › Import history from CSV (SCOPE §5.6, design 04). The file is read in memory only. */
export function ImportPage() {
  const vault = useVault();
  const navigate = useNavigate();
  const snackbar = useSnackbar();
  const goBack = useGoBack('/settings');
  const input = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<Step>({ kind: 'choose', error: null });
  const [roles, setRoles] = useState<Map<number, ColumnRole>>(new Map());
  const [decisions, setDecisions] = useState<Map<string, Decision>>(new Map());
  const [busy, setBusy] = useState(false);

  const plan = useMemo(() => (step.kind === 'summary' || step.kind === 'review' ? planImport(step.analysis, roles, vault.payload) : null), [step, roles, vault.payload]);

  async function onFile(file: File) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const read = readCsv(bytes);
    if (!read.ok) {
      const error = read.problem === 'too-large' ? `${file.name} is larger than 5 MB.` : read.problem === 'empty' ? `${file.name} is empty.` : `Bilanz couldn’t read ${file.name}.`;
      return setStep({ kind: 'choose', error });
    }
    const analysis = analyseImport(read.rows, vault.payload, monthOf(new Date()));
    if (!analysis.ok) {
      const error =
        analysis.problem === 'duplicate-months' ? `${file.name} has the same month twice (${analysis.detail}).`
        : analysis.problem === 'no-columns' ? `${file.name} has no columns to import.`
        : `${file.name} has no month rows.`;
      return setStep({ kind: 'choose', error });
    }
    setRoles(new Map());
    setDecisions(new Map());
    setStep({ kind: 'summary', fileName: file.name, analysis });
  }
  const choose = () => {
    if (input.current) {
      input.current.value = '';
      input.current.click();
    }
  };
  const fileInput = (
    <input ref={input} type="file" accept=".csv,text/csv,text/plain" hidden onChange={(e) => {
      const f = e.target.files?.[0];
      if (f) void onFile(f);
    }} />
  );

  async function apply(p: Plan, fileName: string) {
    if (busy) return;
    setBusy(true);
    try {
      const r = await vault.applyImport(p, decisions);
      setStep({ kind: 'done', fileName, imported: r.imported + r.replaced, created: r.created, replaced: r.replaced, kept: p.counts.different - r.replaced });
    } catch {
      snackbar.show({ message: 'Bilanz couldn’t save the import', icon: 'info' });
    } finally {
      setBusy(false);
    }
  }

  const stepLabel = (n: number) => <span className={s.step}>Step {n} of 3</span>;

  // ---------- 1 · choose ----------
  if (step.kind === 'choose') {
    return (
      <FormScreen title="Import from CSV" onBack={goBack} backLabel="Back to Settings" right={stepLabel(1)} footer={<button type="button" className={formStyles.primary} onClick={choose}>Choose CSV file</button>}>
        {fileInput}
        <button type="button" className={s.drop} onClick={choose}><FileIcon size={28} />No file chosen</button>
        {step.error && <Note kind="error">{step.error}</Note>}
      </FormScreen>
    );
  }

  // ---------- 4 · done ----------
  if (step.kind === 'done') {
    const parts = [step.created ? plural(step.created, 'new source', 'new sources') : null, step.replaced ? plural(step.replaced, 'value replaced', 'values replaced') : null, step.kept ? `${step.kept.toLocaleString('de-DE')} kept` : null].filter(Boolean);
    return (
      <FormScreen title="Import from CSV" onBack={() => navigate('/settings', { replace: true })} backLabel="Back to Settings" footer={<button type="button" className={formStyles.primary} onClick={() => navigate('/', { replace: true })}>Go to Overview</button>}>
        <div className={s.stack}>
          <div className={`${s.glass} ${s.hero}`}>
            <span className={s.heroIcon}><CheckIcon size={30} /></span>
            <h2 className={`${s.fig} ${s.heroTitle}`}>Imported {plural(step.imported, 'value', 'values')}</h2>
            {parts.length > 0 && <span className={s.heroSub}>{parts.join(' · ')}</span>}
          </div>
          <Note kind="warn"><b>Delete {step.fileName} now.</b></Note>
        </div>
      </FormScreen>
    );
  }

  const analysis = step.analysis;
  const sources = new Map(sortedSources(vault.payload).map((x) => [x.id, x]));

  // ---------- 3 · review ----------
  if (step.kind === 'review' && plan?.ok) {
    const diffs = new Map(plan.values.filter((v) => v.status === 'different').map((v) => [v.key, v]));
    const order = step.order.filter((k) => diffs.has(k));
    const decided = order.filter((k) => decisions.has(k)).length;
    const left = order.length - decided;
    const use = order.filter((k) => decisions.get(k) === 'use').length;
    const setAll = (d: Decision) => setDecisions((m) => {
      const next = new Map(m);
      for (const k of order) if (!next.has(k)) next.set(k, d);
      return next;
    });
    return (
      <FormScreen
        title="Import from CSV"
        onBack={() => setStep({ kind: 'summary', fileName: step.fileName, analysis })}
        backLabel="Back to the summary"
        right={stepLabel(3)}
        footer={
          <button type="button" className={formStyles.primary} disabled={left > 0 || busy} aria-busy={busy} onClick={() => void apply(plan, step.fileName)}>
            {left > 0 ? `${left} left to decide` : `Import ${plural(plan.counts.new + use, 'value', 'values')}`}
          </button>
        }
      >
        <div className={s.stack}>
          <div>
            <span className={`${s.fig} ${s.progressText}`}>{order.length} {order.length === 1 ? 'difference' : 'differences'} · {decided} decided</span>
            <div className={s.track}><div className={s.fill} style={{ width: `${order.length ? (decided / order.length) * 100 : 100}%` }} /></div>
          </div>
          {left > 0 && (
            <div className={s.allRow}>
              <span className={s.allLabel}>All remaining</span>
              <button type="button" className={s.allButton} onClick={() => setAll('keep')}>Keep existing</button>
              <button type="button" className={s.allButton} onClick={() => setAll('use')}>Use imported</button>
            </div>
          )}
          {order.map((k) => {
            const v = diffs.get(k)!;
            return <DiffCard key={k} value={v} plan={plan} sources={sources} decision={decisions.get(k)} onDecide={(d) => setDecisions((m) => new Map(m).set(k, d))} />;
          })}
        </div>
      </FormScreen>
    );
  }

  // ---------- 2 · summary ----------
  const role = (index: number, proposed: ColumnRole) => roles.get(index) ?? proposed;
  const p = plan?.ok ? plan : null;
  const differ = p?.counts.different ?? 0;
  const newCount = p?.counts.new ?? 0;
  const primary = p && differ > 0 ? `Review ${plural(differ, 'difference', 'differences')}` : `Import ${plural(newCount, 'value', 'values')}`;
  return (
    <FormScreen
      title="Import from CSV"
      onBack={goBack}
      backLabel="Back to Settings"
      right={stepLabel(2)}
      footer={
        <button
          type="button"
          className={formStyles.primary}
          disabled={!p || (differ === 0 && newCount === 0) || busy}
          aria-busy={busy}
          onClick={() => {
            if (!p) return;
            if (differ > 0) {
              const keys = p.values.filter((v) => v.status === 'different').map((v) => v.key);
              // undecided first; the order then stays fixed while deciding
              setStep({ kind: 'review', fileName: step.fileName, analysis, plan: p, order: [...keys.filter((k) => !decisions.has(k)), ...keys.filter((k) => decisions.has(k))] });
            } else void apply(p, step.fileName);
          }}
        >
          {p && differ === 0 && newCount === 0 ? 'Nothing new to import' : primary}
        </button>
      }
    >
      {fileInput}
      <div className={s.stack}>
        <div className={`${s.glass} ${s.file}`}>
          <span className={s.fileIcon}><FileIcon size={20} /></span>
          <span className={s.fileText}>
            <span className={s.fileName}>{step.fileName}</span>
            <span className={`${s.fig} ${s.fileSub}`}>{plural(analysis.rows.length, 'month', 'months')} · {monthShort(analysis.rows[0]!.month)} – {monthShort(analysis.rows[analysis.rows.length - 1]!.month)}</span>
          </span>
        </div>

        {p && (
          <div className={s.facts}>
            <div className={`${s.fact} ${s.factNew}`}><span className={`${s.fig} ${s.factNum}`}>{newCount.toLocaleString('de-DE')}</span><span className={s.factLabel}>new {newCount === 1 ? 'value' : 'values'}</span></div>
            <div className={`${s.fact} ${differ ? s.factDiffer : s.factMuted}`}><span className={`${s.fig} ${s.factNum}`}>{differ.toLocaleString('de-DE')}</span><span className={s.factLabel}>differ</span></div>
            <div className={`${s.fact} ${s.factMuted}`}><span className={`${s.fig} ${s.factNum}`}>{p.counts.identical.toLocaleString('de-DE')}</span><span className={s.factLabel}>identical</span></div>
          </div>
        )}
        {plan && !plan.ok && <Note kind="error">Two columns have the same name: {plan.detail}.</Note>}

        <span className={s.sectionLabel}>Columns</span>
        <div className={`${s.glass} ${s.columns}`}>
          {analysis.columns.map((c) => {
            const r = role(c.index, c.proposed);
            const planned = p?.sources.find((x) => x.column === c.index);
            let becomes: string;
            let existing = false;
            if (r === 'skip') becomes = c.index === analysis.totalColumn ? 'Total · used as check' : 'Skipped';
            else if (planned?.sourceId) {
              existing = true;
              becomes = planned.widenTo ? `Existing · range widened to ${monthShort(planned.widenTo.firstMonth < planned.firstMonth ? planned.widenTo.firstMonth : planned.widenTo.lastMonth ?? planned.firstMonth)}` : `${planned.label} (existing)`;
            } else if (planned && planned.values === 0) becomes = 'New source · no values';
            else if (planned) becomes = `New source · ${monthShort(planned.firstMonth)} – ${planned.lastMonth ? monthShort(planned.lastMonth) : 'open'}`;
            else becomes = 'New source';
            const name = c.header || `Column ${c.index + 1}`;
            return (
              <div key={c.index} className={`${s.colRow} ${r === 'skip' ? s.colSkipped : ''}`}>
                <span className={s.colText}>
                  <span className={s.colName}>{name}</span>
                  <span className={`${s.colBecomes} ${existing ? s.colExisting : ''}`}>{becomes}</span>
                </span>
                <div role="group" aria-label={name} className={s.seg}>
                  <button type="button" aria-pressed={r === 'import'} className={`${s.segBtn} ${s.segImport}`} onClick={() => setRoles((m) => new Map(m).set(c.index, 'import'))}>Import</button>
                  <button type="button" aria-pressed={r === 'skip'} className={`${s.segBtn} ${s.segSkip}`} onClick={() => setRoles((m) => new Map(m).set(c.index, 'skip'))}>Skip</button>
                </div>
              </div>
            );
          })}
        </div>

        {p?.totalChecked && (p.totalMismatches.length === 0 ? (
          <Note kind="success">Total matches in all {plural(analysis.rows.length, 'month', 'months')}</Note>
        ) : (
          <Note kind="warn">
            Total differs in {plural(p.totalMismatches.length, 'month', 'months')}
            <ul className={`${s.fig} ${s.lines}`}>
              {p.totalMismatches.map((m) => <li key={m.line}>{monthShort(m.month)}: sum {formatCents(m.sum)} · Total {formatCents(m.total)}</li>)}
            </ul>
          </Note>
        ))}

        {p && p.filledZeros > 0 && (
          <div className={s.skippedList}><span>{plural(p.filledZeros, 'empty cell', 'empty cells')} imported as €0,00</span></div>
        )}

        {(analysis.skippedRows.length > 0 || (p?.skippedCells.length ?? 0) > 0) && (
          <div className={s.skippedList}>
            <span className={s.skippedTitle}>Skipped</span>
            {p?.skippedCells.map((c) => <span key={`${c.line}-${c.header}`}>Line {c.line} · {c.header}: &#8216;{c.text}&#8217;</span>)}
            {analysis.skippedRows.map((r) => <span key={r.line}>Line {r.line}: &#8216;{r.text}&#8217; {r.reason === 'future' ? 'is in the future' : 'isn’t a month'}</span>)}
          </div>
        )}

        <button type="button" className={s.textButton} onClick={choose}>Choose another file</button>
      </div>
    </FormScreen>
  );
}

function DiffCard({ value, plan, sources, decision, onDecide }: {
  value: PlannedValue;
  plan: Plan;
  sources: Map<string, { label: string; color: string }>;
  decision: Decision | undefined;
  onDecide: (d: Decision) => void;
}) {
  const planned = plan.sources.find((x) => x.column === value.column);
  const source = planned?.sourceId ? sources.get(planned.sourceId) : undefined;
  return (
    <div className={`${s.card} ${decision ? s.glass : s.cardUndecided}`}>
      <div className={s.cardHead}>
        <span className={s.cardName}>
          <span className={s.dot} style={{ background: source?.color ?? 'var(--muted)' }} aria-hidden="true" />
          {source?.label ?? planned?.label}
          <span className={s.cardMonth}>{monthLabel(value.month)}</span>
        </span>
        {!decision && <span className={s.notDecided}>Not decided yet</span>}
      </div>
      <div className={s.values}>
        <div className={`${s.valueBox} ${decision === 'keep' ? s.valueChosen : ''}`}><span className={s.valueLabel}>In Bilanz</span><span className={`${s.fig} ${s.valueNum}`}>{formatCents(value.existing ?? 0)}</span></div>
        <div className={`${s.valueBox} ${decision === 'use' ? s.valueChosen : ''}`}><span className={s.valueLabel}>In the file</span><span className={`${s.fig} ${s.valueNum}`}>{formatCents(value.cents)}</span></div>
      </div>
      <div role="group" aria-label="Choice" className={s.cardSeg}>
        <button type="button" aria-pressed={decision === 'keep'} className={s.cardSegBtn} onClick={() => onDecide('keep')}>Keep existing</button>
        <button type="button" aria-pressed={decision === 'use'} className={s.cardSegBtn} onClick={() => onDecide('use')}>Use imported</button>
      </div>
    </div>
  );
}
