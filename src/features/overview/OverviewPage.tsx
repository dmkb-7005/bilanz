import { counts } from '../../domain/records';
import { useVault } from '../../vault/VaultProvider';
import { TabHeader } from '../shared/TabHeader';
import t from '../shared/TabScreen.module.css';

/**
 * Overview (SCOPE §5.1). Scaffold v0.1.0: shows what the vault holds and which devices it knows, so install, unlock
 * and sync can be checked before the real screen is designed (phase 3) and built (phase 4).
 */
export function OverviewPage() {
  const vault = useVault();
  const n = counts(vault.payload);
  return (
    <div className={t.screen}>
      <TabHeader title="Overview" />
      <div className={t.scroll}>
        <div className={t.placeholderWrap}>
          <section className={`${t.glass} ${t.placeholderCard}`}>
            <p className={t.placeholderLabel}>In this vault</p>
            <div className={t.placeholderFacts}>
              <div className={t.placeholderFact}><span className={t.placeholderNum}>{n.sources}</span><span className={t.placeholderLabel}>sources</span></div>
              <div className={t.placeholderFact}><span className={t.placeholderNum}>{n.balances}</span><span className={t.placeholderLabel}>balances</span></div>
              <div className={t.placeholderFact}><span className={t.placeholderNum}>{n.notes}</span><span className={t.placeholderLabel}>month notes</span></div>
            </div>
          </section>
          <section className={`${t.glass} ${t.placeholderCard}`}>
            <p className={t.placeholderLabel}>Devices that have opened this vault</p>
            <ul className={t.placeholderList}>
              {vault.payload.devices.map((d) => (
                <li key={d.id}>
                  {d.name} {d.id === vault.deviceId && <span className={t.placeholderThis}>· this device</span>}
                </li>
              ))}
            </ul>
          </section>
          <section className={`${t.glass} ${t.placeholderCard}`}>
            <h2 className={t.placeholderTitle}>The month table comes here</h2>
            <p className={t.placeholderText}>Totals per month and the change against the previous month. This is version 0.1.0: the empty, installable shell.</p>
          </section>
        </div>
      </div>
    </div>
  );
}
