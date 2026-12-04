import { useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BUILD_INFO, buildLinks, shortCommit } from '../../app/buildInfo';
import { displayDateTime } from '../../app/format';
import { NAV_HEIGHT } from '../../app/TabLayout';
import { useUpdates } from '../../app/UpdateProvider';
import { BottomSheet } from '../../components/BottomSheet';
import { formStyles } from '../../components/form/Form';
import {
  AlertIcon,
  ArchiveIcon,
  DeviceIcon,
  CheckIcon,
  ChevronRight,
  ExternalIcon,
  LockIcon,
  MoonIcon,
  PasswordIcon,
  RecoveryKeyIcon,
  RefreshIcon,
  RestoreIcon,
  StorageIcon,
  TableIcon,
  TimerIcon,
  UploadIcon,
  WarnIcon,
} from '../../components/icons';
import { useSnackbar, useSnackbarPlacement } from '../../components/Snackbar';
import { updateSettings, useMeta, useSettings } from '../../db/meta';
import { backupStatus, daysAgo } from '../../domain/backupStatus';
import { deviceName } from '../../domain/entries';
import { monthOf } from '../../domain/months';
import { sortedSources } from '../../domain/sources';
import { FieldMessage, TextField } from '../../components/form/Form';
import { useVault } from '../../vault/VaultProvider';
import { backupFileName, encodeBackup, saveFile } from '../../backup/backupFile';
import { db } from '../../db/db';
import { DropboxCard } from './DropboxCard';
import t from '../shared/TabScreen.module.css';
import s from './Settings.module.css';

const IDLE_OPTIONS = [1, 2, 5, 10, 30];
const BACKGROUND_OPTIONS = [0, 30, 60, 300];
const minutes = (n: number) => `${n} ${n === 1 ? 'minute' : 'minutes'}`;
const backgroundLabel = (sec: number) => (sec === 0 ? 'Immediately' : sec < 60 ? `${sec} seconds` : minutes(sec / 60));
const backgroundValue = (sec: number) => (sec === 0 ? 'immediately' : `after ${backgroundLabel(sec)}`);

function Section({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section className={s.section}>
      <h2 className={s.sectionLabel}>{label}</h2>
      {children}
    </section>
  );
}

function Row({ icon, label, sub, value, to, onClick, accent }: { icon: ReactNode; label: string; sub?: string; value?: string; to?: string; onClick?: () => void; accent?: boolean }) {
  const content = (
    <>
      <span className={`${s.rowIcon} ${accent ? s.accent : ''}`}>{icon}</span>
      <span className={s.rowText}>
        <span className={`${s.rowLabel} ${accent ? s.rowLabelAccent : ''}`}>{label}</span>
        {sub && <span className={s.rowSub}>{sub}</span>}
      </span>
      {value && <span className={s.rowValue}>{value}</span>}
      {!accent && <span className={s.chevron}><ChevronRight /></span>}
    </>
  );
  return to ? <Link to={to} className={s.row}>{content}</Link> : <button type="button" className={s.row} onClick={onClick}>{content}</button>;
}

/** Backup reminder (SCOPE §5.4): 7 · 14 · 30 · 90 days · never (0 = never). */
const REMINDER_OPTIONS = [7, 14, 30, 90, 0];
const reminderLabel = (days: number) => (days === 0 ? 'Never' : `${days} days`);

function OptionSheet<T extends number>({ title, options, label, value, onPick, onClose }: { title: string; options: T[]; label: (v: T) => string; value: T; onPick: (v: T) => void; onClose: () => void }) {
  return (
    <BottomSheet title={title} onClose={onClose}>
      <div role="radiogroup" aria-label={title} className={s.radios}>
        {options.map((option) => (
          <button key={option} type="button" role="radio" aria-checked={option === value} className={`${s.radio} ${option === value ? s.radioOn : ''}`} onClick={() => onPick(option)}>
            <span aria-hidden="true" className={s.radioMark}>{option === value && <span className={s.radioDot} />}</span>
            {label(option)}
          </button>
        ))}
      </div>
    </BottomSheet>
  );
}

/** Settings (brief 07; backup card brief 10). */
export function SettingsPage() {
  const navigate = useNavigate();
  const vault = useVault();
  const snackbar = useSnackbar();
  const updates = useUpdates();
  const settings = useSettings();
  const lastBackupAt = useMeta<string>('lastBackupAt');
  const [exporting, setExporting] = useState(false);

  async function exportBackup() {
    const current = vault.sync.current();
    if (!current || exporting) return;
    setExporting(true);
    try {
      const now = new Date();
      const outcome = await saveFile(backupFileName(now), encodeBackup(current.file));
      if (outcome === 'cancelled') return;
      await db.meta.put({ key: 'lastBackupAt', value: now.toISOString() });
      snackbar.show({ message: 'Backup saved' });
    } catch {
      snackbar.show({ message: 'Bilanz couldn’t save the backup', icon: 'info' });
    } finally {
      setExporting(false);
    }
  }
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [checking, setChecking] = useState(false);
  const [sheet, setSheet] = useState<'idle' | 'background' | 'device' | 'reminder' | null>(null);
  const [scrolled, setScrolled] = useState(false);
  useSnackbarPlacement(NAV_HEIGHT + 12);

  useEffect(() => {
    void navigator.storage?.persisted?.().then(setPersisted, () => setPersisted(null));
  }, []);


  async function requestPersistence() {
    const granted = (await navigator.storage?.persist?.().catch(() => false)) ?? false;
    setPersisted(granted);
    snackbar.show(granted ? { message: 'Persistent storage granted' } : { message: 'The browser did not grant persistent storage', icon: 'info' });
  }

  async function checkForUpdates() {
    setChecking(true);
    const result = await updates.check();
    setChecking(false);
    if (result === 'none') snackbar.show({ message: "You're up to date" });
    if (result === 'unavailable') snackbar.show({ message: 'Update check unavailable (offline or not installed yet)', icon: 'info' });
  }

  if (!settings) return null;
  const allSources = sortedSources(vault.payload);
  const closedCount = allSources.filter((x) => x.lastMonth !== null && x.lastMonth < monthOf(new Date())).length;
  const sourcesValue = allSources.length === 0 ? 'None yet' : closedCount ? `${allSources.length - closedCount} · ${closedCount} closed` : String(allSources.length);
  const backup = backupStatus(lastBackupAt ?? null, settings.backupReminderDays ?? Number.POSITIVE_INFINITY);
  const links = buildLinks(BUILD_INFO);
  const deployed = Number.isNaN(Date.parse(BUILD_INFO.deployedAt)) ? BUILD_INFO.deployedAt : displayDateTime(BUILD_INFO.deployedAt);

  return (
    <div className={t.screen}>
      <header className={`${t.header} ${s.header} ${scrolled ? s.headerScrolled : ''}`}><h1 className={t.title}>Settings</h1></header>
      <div className={`${t.scroll} ${s.body}`} onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 4)}>
        <Section label="Sync">
          <DropboxCard />
        </Section>

        <Section label="Data">
          <div className={`${t.glass} ${s.group}`}>
            <Row icon={<TableIcon />} label="Sources" value={sourcesValue} to="/settings/sources" />
            <Row icon={<UploadIcon />} label="Import history from CSV" to="/settings/import" />
          </div>
        </Section>

        <Section label="Backup">
          <div className={`${t.glass} ${s.card}`}>
            <div className={s.cardHead}>
              {backup.state === 'never' ? (
                <span className={`${s.circle} ${s.circleDanger}`}><AlertIcon size={20} /></span>
              ) : backup.state === 'overdue' ? (
                <span className={`${s.circle} ${s.circleWarn}`}><WarnIcon size={20} /></span>
              ) : (
                <span className={`${s.circle} ${s.circleOk}`}><ArchiveIcon /></span>
              )}
              <div className={s.cardTitles}>
                {backup.state === 'never' ? (
                  <>
                    <span className={`${s.cardTitle} ${s.danger}`}>Never backed up</span>
                  </>
                ) : (
                  <>
                    <span className={`${s.cardTitle} ${backup.state === 'overdue' ? s.warn : ''}`}>{backup.state === 'overdue' ? `Backup overdue · ${daysAgo(backup.days)}` : `Last backup ${daysAgo(backup.days)}`}</span>
                    <span className={s.cardSub}>{lastBackupAt ? displayDateTime(lastBackupAt) : ''}</span>
                  </>
                )}
              </div>
            </div>
            <div className={s.buttons}>
              <button type="button" className={formStyles.primary} disabled={exporting} onClick={() => void exportBackup()}>Export backup</button>
              <button type="button" className={formStyles.secondary} onClick={() => navigate('/restore')}><RestoreIcon />Restore from backup</button>
            </div>
          </div>
          <div className={`${t.glass} ${s.group}`}>
            <Row icon={<TimerIcon />} label="Backup reminder" value={reminderLabel(settings.backupReminderDays ?? 0)} onClick={() => setSheet('reminder')} />
          </div>
        </Section>

        <Section label="Security">
          <div className={`${t.glass} ${s.group}`}>
            <Row icon={<TimerIcon />} label="Auto-lock after inactivity" value={minutes(settings.lockIdleMinutes)} onClick={() => setSheet('idle')} />
            <div className={s.divider} />
            <Row icon={<MoonIcon />} label="Lock when in background" value={backgroundValue(settings.lockBackgroundSeconds)} onClick={() => setSheet('background')} />
            <div className={s.divider} />
            <Row icon={<PasswordIcon />} label="Change master password" to="/settings/password" />
            <div className={s.divider} />
            <Row icon={<RecoveryKeyIcon />} label="New recovery key" to="/settings/recovery-key" />
            <div className={s.divider} />
            <Row icon={<LockIcon />} label="Lock now" accent onClick={() => vault.lock({ kind: 'manual' })} />
          </div>
        </Section>

        <Section label="This device">
          <div className={`${t.glass} ${s.group}`}>
            <Row icon={<DeviceIcon />} label="Device name" value={vault.deviceId ? deviceName(vault.payload, vault.deviceId) : ''} onClick={() => setSheet('device')} />
          </div>
        </Section>

        <Section label="Storage">
          <div className={`${t.glass} ${s.storage}`}>
            <span className={s.rowIcon}><StorageIcon /></span>
            <div className={s.storageText}>
              <span className={s.storageTitle}>Persistent storage</span>
              {persisted === false && <button type="button" className={`${formStyles.secondary} ${s.requestButton}`} onClick={() => void requestPersistence()}>Request persistent storage</button>}
            </div>
            {persisted === true && <span className={`${s.badge} ${s.badgeOk}`}><CheckIcon size={14} />Granted</span>}
            {persisted === false && <span className={`${s.badge} ${s.badgeWarn}`}><WarnIcon size={14} />Not granted</span>}
          </div>
        </Section>

        <Section label="About this version">
          <div className={`${t.glass} ${s.about}`}>
            <div className={s.kv}><span className={s.k}>Version</span><span className={`${s.v} ${s.num}`}>{BUILD_INFO.version}</span></div>
            <div className={s.kv}><span className={s.k}>Commit</span><span className={s.v}><span className={s.num}>{shortCommit(BUILD_INFO.commit)}</span>{BUILD_INFO.commitMessage ? ` · ${BUILD_INFO.commitMessage}` : ''}</span></div>
            <div className={s.kv}><span className={s.k}>Deployed</span><span className={s.v}>{deployed}</span></div>
            <div className={s.kv}><span className={s.k}>By</span><span className={s.v}>{BUILD_INFO.deployedBy}</span></div>
            {(links.commitUrl || links.runUrl) && (
              <div className={s.links}>
                {links.commitUrl && <a href={links.commitUrl} target="_blank" rel="noreferrer">View commit<ExternalIcon /></a>}
                {links.runUrl && <a href={links.runUrl} target="_blank" rel="noreferrer">View deploy run<ExternalIcon /></a>}
              </div>
            )}
            <button type="button" className={`${formStyles.secondary} ${s.updateButton}`} disabled={checking} onClick={() => void checkForUpdates()}>
              <RefreshIcon />{checking ? 'Checking…' : 'Check for updates'}
            </button>
          </div>
        </Section>
      </div>

      {sheet === 'reminder' && (
        <OptionSheet
          title="Backup reminder"
          options={REMINDER_OPTIONS}
          label={reminderLabel}
          value={settings.backupReminderDays ?? 0}
          onClose={() => setSheet(null)}
          onPick={(v) => {
            void updateSettings({ backupReminderDays: v === 0 ? null : v });
            setSheet(null);
            snackbar.show({ message: v === 0 ? 'Backup reminder off' : `Backup reminder after ${reminderLabel(v)}` });
          }}
        />
      )}
      {sheet === 'idle' && (
        <OptionSheet
          title="Auto-lock after inactivity"
          options={IDLE_OPTIONS}
          label={minutes}
          value={settings.lockIdleMinutes}
          onClose={() => setSheet(null)}
          onPick={(v) => {
            void updateSettings({ lockIdleMinutes: v });
            setSheet(null);
            snackbar.show({ message: `Auto-lock set to ${minutes(v)}` });
          }}
        />
      )}
      {sheet === 'background' && (
        <OptionSheet
          title="Lock when in background"
          options={BACKGROUND_OPTIONS}
          label={backgroundLabel}
          value={settings.lockBackgroundSeconds}
          onClose={() => setSheet(null)}
          onPick={(v) => {
            void updateSettings({ lockBackgroundSeconds: v });
            setSheet(null);
            snackbar.show({ message: `Locks ${backgroundValue(v)} in the background` });
          }}
        />
      )}
      {sheet === 'device' && vault.deviceId && (
        <DeviceNameSheet
          current={deviceName(vault.payload, vault.deviceId)}
          onClose={() => setSheet(null)}
          onSave={(name) => {
            void vault.renameDevice(name).then(() => snackbar.show({ message: 'Device name saved' }));
            setSheet(null);
          }}
        />
      )}
    </div>
  );
}

/** Settings › This device › Device name: used in the audit lines on every device. */
function DeviceNameSheet({ current, onSave, onClose }: { current: string; onSave: (name: string) => void; onClose: () => void }) {
  const [name, setName] = useState(current);
  const valid = name.trim().length > 0;
  return (
    <BottomSheet
      title="Device name"
      onClose={onClose}
      footer={<button type="button" className={formStyles.primary} disabled={!valid} onClick={() => onSave(name)}>Save</button>}
    >
      <form
        className={s.sheetForm}
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) onSave(name);
        }}
      >
        <TextField label="Name" value={name} onChange={setName} maxLength={40} autoFocus autoComplete="off" />
        <FieldMessage />
      </form>
    </BottomSheet>
  );
}
