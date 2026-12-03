import { useNavigate } from 'react-router-dom';
import { FormScreen, formStyles } from '../../components/form/Form';
import { CheckIcon, ChevronRight, CloudIcon } from '../../components/icons';
import { useSnackbar } from '../../components/Snackbar';
import { useSync } from '../../sync/SyncProvider';
import s from './Welcome.module.css';

/** "Your vault is ready", with Connect Dropbox as the next step. */
export function DonePage() {
  const navigate = useNavigate();
  const snackbar = useSnackbar();
  const sync = useSync();
  const connectDropbox = () => sync.connect().catch(() => snackbar.show({ message: 'Bilanz couldn’t open the Dropbox sign-in', icon: 'info' }));

  return (
    <FormScreen title="" footer={<button type="button" className={formStyles.primary} onClick={() => navigate('/', { replace: true })}>Go to Overview</button>}>
      <div className={s.done}>
        <div role="status" className={s.doneHero}>
          <div className={s.doneIcon}><CheckIcon size={44} /></div>
          <h1 className={s.doneTitle}>Your vault is ready</h1>
        </div>
        <div className={s.nextCard}>
          <div className={s.nextLabel}>Next steps</div>
          <button type="button" className={s.nextRow} onClick={() => (sync.connection ? navigate('/settings') : void connectDropbox())}>
            <span className={s.nextIcon}><CloudIcon /></span>
            <span className={s.nextText}>
              <span className={`${s.nextTitle} ${s.nextTitleAccent}`}>Connect Dropbox</span>
            </span>
            <span className={s.chevron}><ChevronRight /></span>
          </button>
        </div>
      </div>
    </FormScreen>
  );
}
