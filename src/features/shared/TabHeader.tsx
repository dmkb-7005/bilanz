import { LockIcon } from '../../components/icons';
import { SyncChip } from '../../sync/SyncChip';
import { useVault } from '../../vault/VaultProvider';
import t from './TabScreen.module.css';

/** Tab screen header: title, sync status, Lock now (always one tap away). */
export function TabHeader({ title, className = '' }: { title: string; className?: string }) {
  const vault = useVault();
  return (
    <header className={`${t.header} ${className}`}>
      <h1 className={t.title}>{title}</h1>
      <SyncChip />
      <button type="button" className={t.iconButton} aria-label="Lock now" onClick={() => vault.lock({ kind: 'manual' })}><LockIcon /></button>
    </header>
  );
}
