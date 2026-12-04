import { useNavigate } from 'react-router-dom';
import { useGoBack } from '../../app/useGoBack';
import { FormScreen, formStyles } from '../../components/form/Form';
import { ChevronDown, ChevronUp, PlusIcon } from '../../components/icons';
import { useSnackbar } from '../../components/Snackbar';
import { monthOf, rangeLabel } from '../../domain/months';
import { balancesOf, sortedSources } from '../../domain/sources';
import { useVault } from '../../vault/VaultProvider';
import t from '../shared/TabScreen.module.css';
import s from './Sources.module.css';

/** Settings › Sources (SCOPE §5.5): the user's order, range, value count; reorder with ↑/↓; tap to edit. */
export function SourcesPage() {
  const vault = useVault();
  const navigate = useNavigate();
  const snackbar = useSnackbar();
  const goBack = useGoBack('/settings');
  const sources = sortedSources(vault.payload);
  const current = monthOf(new Date());

  const move = (id: string, direction: -1 | 1) =>
    vault.moveSource(id, direction).catch(() => snackbar.show({ message: 'Bilanz couldn’t save the order', icon: 'info' }));

  return (
    <FormScreen
      title="Sources"
      onBack={goBack}
      footer={<button type="button" className={formStyles.primary} onClick={() => navigate('/settings/sources/new')}><PlusIcon />Add source</button>}
    >
      {sources.length === 0 ? (
        <div className={s.sourcesEmpty}>No sources yet</div>
      ) : (
        <div className={`${t.glass} ${s.sourcesGroup}`}>
          {sources.map((source, i) => {
            const closed = source.lastMonth !== null && source.lastMonth < current;
            const values = balancesOf(vault.payload, source.id).length;
            return (
              <div key={source.id} className={`${s.sourceRow} ${closed ? s.sourceClosed : ''}`}>
                <button type="button" className={s.sourceMain} onClick={() => navigate(`/settings/sources/${source.id}`)}>
                  <span className={s.sourceDot} style={{ background: source.color }} aria-hidden="true" />
                  <span className={s.sourceText}>
                    <span className={s.sourceLabel}>{source.label}</span>
                    <span className={s.sourceSub}>
                      {rangeLabel(source.firstMonth, source.lastMonth)}
                      {closed && <span className={s.closedBadge}> · closed</span>}
                      {` · ${values} ${values === 1 ? 'value' : 'values'}`}
                    </span>
                  </span>
                </button>
                <button type="button" className={s.moveButton} aria-label={`Move ${source.label} up`} disabled={i === 0} onClick={() => void move(source.id, -1)}><ChevronUp /></button>
                <button type="button" className={s.moveButton} aria-label={`Move ${source.label} down`} disabled={i === sources.length - 1} onClick={() => void move(source.id, 1)}><ChevronDown /></button>
              </div>
            );
          })}
        </div>
      )}
    </FormScreen>
  );
}
