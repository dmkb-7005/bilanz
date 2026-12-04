import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useGoBack } from '../../app/useGoBack';
import { FieldMessage, FormScreen, formStyles, Note, TextField } from '../../components/form/Form';
import { CheckIcon, CloseIcon } from '../../components/icons';
import { useSnackbar } from '../../components/Snackbar';
import { monthOf } from '../../domain/months';
import { isTombstone, LIMITS, SOURCE_COLORS, type Source } from '../../domain/records';
import { canDeleteSource, nextColor, validateSource, type SourceErrors, type SourceInput } from '../../domain/sources';
import { useVault } from '../../vault/VaultProvider';
import s from './Sources.module.css';

/** Settings › Sources › Add / edit (SCOPE §5.5). Closing a source = setting its last month. */
export function SourceEditPage() {
  const { id } = useParams();
  const vault = useVault();
  const navigate = useNavigate();
  const snackbar = useSnackbar();
  const goBack = useGoBack('/settings/sources');
  const found = id ? vault.payload.sources.find((e) => e.id === id) : undefined;
  const existing: Source | null = found && !isTombstone(found) ? found : null;
  const [input, setInput] = useState<SourceInput>(() =>
    existing
      ? { label: existing.label, color: existing.color, firstMonth: existing.firstMonth, lastMonth: existing.lastMonth, note: existing.note }
      : { label: '', color: nextColor(vault.payload), firstMonth: monthOf(new Date()), lastMonth: null, note: '' },
  );
  const [errors, setErrors] = useState<SourceErrors>({});
  const [busy, setBusy] = useState(false);

  if (id && !existing) {
    return (
      <FormScreen title="Source" onBack={goBack}>
        <Note kind="error">This source no longer exists.</Note>
      </FormScreen>
    );
  }
  const editingId = existing?.id ?? null;
  const set = (patch: Partial<SourceInput>) => {
    setInput((v) => ({ ...v, ...patch }));
    setErrors({});
  };

  async function save(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const result = validateSource(vault.payload, input, editingId);
    if (!result.ok) return setErrors(result.errors);
    setBusy(true);
    try {
      if (editingId) await vault.updateSource(editingId, result.value);
      else await vault.addSource(result.value);
      snackbar.show({ message: editingId ? 'Source saved' : `${result.value.label} added` });
      goBack();
    } catch {
      setBusy(false);
      snackbar.show({ message: 'Bilanz couldn’t save the source', icon: 'info' });
    }
  }

  async function remove() {
    if (!editingId) return;
    try {
      const undo = await vault.deleteSource(editingId);
      snackbar.show({ message: `${input.label} deleted`, actionLabel: 'Undo', onAction: () => void undo() });
      navigate('/settings/sources', { replace: true });
    } catch {
      snackbar.show({ message: 'Bilanz couldn’t delete the source', icon: 'info' });
    }
  }

  const deletable = editingId !== null && canDeleteSource(vault.payload, editingId);
  return (
    <form onSubmit={(e) => void save(e)}>
      <FormScreen
        title={editingId ? 'Edit source' : 'Add source'}
        onBack={goBack}
        right={deletable ? <button type="button" className={`${formStyles.dangerOutline} ${s.deletePill}`} onClick={() => void remove()}>Delete</button> : undefined}
        footer={
          <button type="submit" className={formStyles.primary} disabled={busy} aria-busy={busy}>
            {editingId ? 'Save' : 'Add source'}
          </button>
        }
      >
        <div className={formStyles.fieldGroup}>
          <TextField label="Label" value={input.label} onChange={(v) => set({ label: v })} maxLength={LIMITS.label + 10} autoFocus={!editingId} error={!!errors.label} autoComplete="off" />
          {errors.label ? <FieldMessage kind="error">{errors.label}</FieldMessage> : <FieldMessage />}
        </div>

        <div className={formStyles.fieldGroup}>
          <span className={formStyles.label}>Colour</span>
          <div className={s.swatches} role="radiogroup" aria-label="Colour">
            {SOURCE_COLORS.map((c) => (
              <button key={c} type="button" role="radio" aria-checked={input.color === c} aria-label={c} className={`${s.swatch} ${input.color === c ? s.swatchOn : ''}`} style={{ background: c }} onClick={() => set({ color: c })}>
                {input.color === c && <CheckIcon size={20} />}
              </button>
            ))}
          </div>
        </div>

        <div className={formStyles.fieldGroup}>
          <div className={s.monthRow}>
            <div className={formStyles.fieldGroup}>
              <label htmlFor="source-first" className={formStyles.label}>First month</label>
              <div className={`${formStyles.field} ${errors.firstMonth || errors.range ? formStyles.fieldError : ''}`}>
                <input id="source-first" type="month" className={`${formStyles.input} ${s.monthInput}`} value={input.firstMonth} onChange={(e) => set({ firstMonth: e.target.value })} required />
              </div>
            </div>
            <MonthOrOpen value={input.lastMonth} onChange={(v) => set({ lastMonth: v })} error={!!errors.lastMonth || !!errors.range} />
          </div>
          {errors.firstMonth || errors.lastMonth ? <FieldMessage kind="error">{errors.firstMonth ?? errors.lastMonth}</FieldMessage> : <FieldMessage />}
        </div>
        {errors.range && <Note kind="error">{errors.range}</Note>}

        <div className={formStyles.fieldGroup}>
          <label htmlFor="source-note" className={formStyles.label}>Note</label>
          <textarea id="source-note" className={s.noteArea} value={input.note} maxLength={LIMITS.sourceNote} onChange={(e) => set({ note: e.target.value })} />
        </div>
      </FormScreen>
    </form>
  );
}

/** Last month: "Open" until a month is chosen; the month field can be cleared again (empty = still open). */
function MonthOrOpen({ value, onChange, error }: { value: string | null; onChange: (v: string | null) => void; error: boolean }) {
  const [editing, setEditing] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!editing || value !== null) return;
    input.current?.focus();
    try {
      input.current?.showPicker();
    } catch {
      // showPicker needs a user gesture in some browsers; the focused field still opens on click
    }
  }, [editing, value]);
  const open = value === null && !editing;
  return (
    <div className={formStyles.fieldGroup}>
      <label htmlFor="source-last" className={formStyles.label}>Last month</label>
      <div className={`${formStyles.field} ${formStyles.fieldWithButton} ${error ? formStyles.fieldError : ''}`}>
        {open ? (
          <button id="source-last" type="button" className={s.openButton} onClick={() => setEditing(true)}>Open</button>
        ) : (
          <input
            ref={input}
            id="source-last"
            type="month"
            className={`${formStyles.input} ${s.monthInput}`}
            value={value ?? ''}
            onChange={(e) => onChange(e.target.value || null)}
            onBlur={() => {
              if (value === null) setEditing(false);
            }}
          />
        )}
        {value !== null && (
          <button
            type="button"
            className={s.clearMonth}
            aria-label="Clear last month (still open)"
            onClick={() => {
              onChange(null);
              setEditing(false);
            }}
          >
            <CloseIcon size={18} />
          </button>
        )}
      </div>
    </div>
  );
}
