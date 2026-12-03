import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { clearCopiedSecret } from '../app/clipboard';
import { deriveKeyInWorker } from '../crypto/kdfWorkerClient';
import {
  changePassword as rekeyPassword,
  createVault,
  decryptSecret,
  decryptWithSession,
  encryptSecret,
  openWithPassword,
  openWithRecoveryKey,
  replaceRecoveryKey,
  resetPasswordWithRecoveryKey,
  sealPayload,
  withKeyset,
  type VaultFile,
  type VaultSession,
} from '../crypto/vaultFile';
import { db } from '../db/db';
import { withDefaults } from '../db/meta';
import { lockReason as computeLockReason } from '../domain/autolock';
import { carryOver, clearBalance, renameDevice, setBalance, setMonthNote } from '../domain/entries';
import { applyImport, type Decision, type ImportPlan } from '../domain/importPlan';
import { valueFromKeypad } from '../domain/keypad';
import { monthOf } from '../domain/months';
import { defaultDeviceName, emptyPayload, ensureDevice, type Payload } from '../domain/records';
import { addSource, deleteSource, moveSource, reorderSources, updateSource, type SourceInput } from '../domain/sources';
import { applyRestore } from '../domain/restore';
import { fileVersion, integrateRemote } from '../sync/syncEngine';

/*
 * The unlocked vault lives here, in memory only (docs/ARCHITECTURE.md §2.2). IndexedDB keeps just the encrypted
 * vault file. Locking drops the key and all decrypted data.
 */

export type VaultStatus = 'loading' | 'empty' | 'locked' | 'unlocked';
export type LockInfo = { kind: 'idle'; minutes: number } | { kind: 'background' } | { kind: 'manual' } | null;

export interface PendingVault {
  session: VaultSession;
  recoveryKey: string;
  createdAt: Date;
}

interface VaultApi {
  status: VaultStatus;
  /** why the vault was locked (shown on Unlock); null on a fresh start */
  lockInfo: LockInfo;
  /** the decrypted data; empty unless unlocked */
  payload: Payload;
  /** this device's id (audit fields); null until loaded */
  deviceId: string | null;
  unlock: (password: string) => Promise<void>;
  /** Create step 2: derives the keys; nothing is stored until commitVault. */
  prepareVault: (password: string) => Promise<PendingVault>;
  commitVault: (pending: PendingVault) => Promise<void>;
  /** Recover step 1: throws InvalidRecoveryKeyError / WrongSecretError. */
  checkRecoveryKey: (recoveryKey: string) => Promise<void>;
  /** Recover step 2: new master password, then unlocked. */
  recover: (recoveryKey: string, newPassword: string) => Promise<void>;
  lock: (info?: LockInfo) => void;
  /**
   * Serialised change of the data: `change` gets the current payload and this device's id and returns the new
   * payload. Encrypts and stores it; sync follows. The editing actions of phase 2 are built on this.
   */
  update: <T>(change: (payload: Payload, deviceId: string, now: Date) => { payload: Payload; result: T }) => Promise<T>;
  /** Sources (SCOPE §5.5). Returns the new source's id. */
  addSource: (input: SourceInput) => Promise<string>;
  updateSource: (id: string, input: SourceInput) => Promise<void>;
  /** Only without values; returns the undo. */
  deleteSource: (id: string) => Promise<() => Promise<void>>;
  moveSource: (id: string, direction: -1 | 1) => Promise<void>;
  reorderSources: (ids: readonly string[]) => Promise<void>;
  /** Month-end (SCOPE §5.2): the keypad expression is evaluated here; false when it doesn't evaluate. */
  setBalance: (sourceId: string, month: string, expression: string) => Promise<boolean>;
  /** "Same as last month"; false when the previous month has no value. */
  carryOver: (sourceId: string, month: string) => Promise<boolean>;
  /** Clears a value; returns the undo. */
  clearBalance: (sourceId: string, month: string) => Promise<() => Promise<void>>;
  setMonthNote: (month: string, text: string) => Promise<void>;
  renameDevice: (name: string) => Promise<void>;
  /** CSV import: one write, one sync. */
  applyImport: (plan: Extract<ImportPlan, { ok: true }>, decisions: ReadonlyMap<string, Decision>) => Promise<{ created: number; imported: number; replaced: number }>;
  changePassword: (current: string, next: string) => Promise<void>;
  /** Settings › New recovery key: nothing changes until commitRecoveryKey. */
  prepareRecoveryKey: (password: string) => Promise<{ file: VaultFile; recoveryKey: string; createdAt: Date }>;
  commitRecoveryKey: (file: VaultFile) => Promise<void>;
  /** A backup of this vault opens with the open session (no password): its data. Null for another vault. */
  openOwnBackup: (file: VaultFile) => Promise<Payload | null>;
  /** Restore: the data becomes exactly the backup's, as one change. */
  restore: (backup: Payload) => Promise<void>;
  /** Join from Dropbox: opens the downloaded vault with its master password and makes it this device's vault. */
  adoptVault: (file: VaultFile, password: string) => Promise<void>;
  /**
   * Stores a vault file (locked) and continues in the Recover flow: "Forgot it?" when joining from Dropbox, or
   * restoring a backup on Welcome with its recovery key (already checked, so Recover skips to the new password).
   */
  installVault: (file: VaultFile, recovery?: { recoveryKey?: string }) => Promise<void>;
  /** set by installVault until the Recover screen has taken it over */
  recoveryHandoff: { recoveryKey?: string } | null;
  clearRecoveryHandoff: () => void;
  /** fileVersion() of the stored vault while unlocked; changes with every save */
  fileVersion: string | null;
  /** for the Dropbox sync (src/sync/SyncProvider.tsx); every write goes through the vault's queue */
  sync: SyncPort;
}

export interface SyncPort {
  /** null while locked */
  current(): { vaultId: string; file: VaultFile; version: string } | null;
  /** merges another copy of this vault and stores the result */
  integrate(remote: VaultFile): Promise<{ uploadNeeded: boolean }>;
  /** "Use the vault in Dropbox": replaces this device's vault (needs that vault's master password) */
  replaceWith(file: VaultFile, password: string): Promise<void>;
  encryptSecret(purpose: string, text: string): Promise<{ iv: string; ciphertext: string }>;
  decryptSecret(purpose: string, value: { iv: string; ciphertext: string }): Promise<string>;
}

const VaultContext = createContext<VaultApi | null>(null);

export function useVault(): VaultApi {
  const api = useContext(VaultContext);
  if (!api) throw new Error('useVault outside VaultProvider');
  return api;
}

const derive = deriveKeyInWorker;

async function readFile(): Promise<VaultFile | null> {
  return ((await db.vault.get('current'))?.file as VaultFile | undefined) ?? null;
}

async function writeFile(file: VaultFile): Promise<void> {
  await db.vault.put({ key: 'current', file });
}

async function readDeviceId(): Promise<string> {
  const id = (await db.meta.get('deviceId'))?.value;
  if (typeof id !== 'string') throw new Error('No device id');
  return id;
}

export function VaultProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<VaultStatus>('loading');
  const [handoff, setHandoff] = useState<{ recoveryKey?: string } | null>(null);
  const [lockInfo, setLockInfo] = useState<LockInfo>(null);
  const [payload, setPayload] = useState<Payload>(emptyPayload);
  const [deviceId, setDeviceId] = useState<string | null>(null);
  const [version, setVersion] = useState<string | null>(null);
  const session = useRef<VaultSession | null>(null);
  const payloadRef = useRef<Payload>(emptyPayload());
  const deviceIdRef = useRef<string | null>(null);
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  useEffect(() => {
    void readFile().then((file) => setStatus(file ? 'locked' : 'empty'));
    void readDeviceId().then((id) => {
      deviceIdRef.current = id;
      setDeviceId(id);
    });
  }, []);

  /** the session's file changed (saved): keep fileVersion in step */
  const setFile = useCallback((s: VaultSession, file: VaultFile) => {
    s.file = file;
    if (session.current === s) setVersion(fileVersion(file));
  }, []);

  const open = useCallback((s: VaultSession, data: Payload) => {
    session.current = s;
    setVersion(fileVersion(s.file));
    payloadRef.current = data;
    setPayload(data);
    setLockInfo(null);
    setStatus('unlocked');
  }, []);

  const lock = useCallback((info: LockInfo = { kind: 'manual' }) => {
    if (!session.current) return;
    session.current = null;
    setVersion(null);
    payloadRef.current = emptyPayload();
    setPayload(payloadRef.current);
    clearCopiedSecret();
    setLockInfo(info);
    setStatus('locked');
  }, []);

  /** Runs vault writes one after another, so a save never overwrites a password change (or the reverse). */
  const serial = useCallback(<T,>(task: () => Promise<T>): Promise<T> => {
    const run = queue.current.then(task);
    queue.current = run.catch(() => undefined);
    return run;
  }, []);

  /** Serialised save: apply `change` to the current payload, encrypt, store. */
  const mutate = useCallback(<T,>(change: (data: Payload, device: string, now: Date) => { payload: Payload; result: T }): Promise<T> =>
    serial(async () => {
      const s = session.current;
      if (!s) throw new Error('The vault is locked');
      const device = deviceIdRef.current ?? (await readDeviceId());
      const { payload: next, result } = change(payloadRef.current, device, new Date());
      if (next === payloadRef.current) return result; // nothing changed: no save, no sync
      const file = await sealPayload(s, next);
      await writeFile(file);
      if (session.current !== s) return result; // locked meanwhile: saved, but not shown
      setFile(s, file);
      payloadRef.current = next;
      setPayload(next);
      return result;
    }), [serial, setFile]);

  /** First unlock on a device: list it in the vault, so audit lines can name it (DATA-MODEL §2). */
  const registerDevice = useCallback(
    () => mutate((data, device, now) => ({ payload: ensureDevice(data, device, defaultDeviceName(navigator.userAgent), now), result: undefined })),
    [mutate],
  );

  const api = useMemo<VaultApi>(() => {
    /** opens the vault in memory and lists this device in it if it isn't yet */
    const openAndRegister = (s: VaultSession, data: Payload) => {
      open(s, data);
      void registerDevice().catch(() => undefined);
    };
    return {
      status,
      lockInfo,
      payload,
      deviceId,
      unlock: async (password) => {
        const file = await readFile();
        if (!file) throw new Error('No vault on this device');
        const opened = await openWithPassword(file, password, derive);
        openAndRegister(opened.session, opened.payload);
      },
      prepareVault: async (password) => {
        const created = await createVault(password, derive);
        return { session: created.session, recoveryKey: created.recoveryKey, createdAt: new Date() };
      },
      commitVault: async (pending) => {
        await writeFile(pending.session.file);
        openAndRegister(pending.session, emptyPayload());
      },
      checkRecoveryKey: async (recoveryKey) => {
        const file = await readFile();
        if (!file) throw new Error('No vault on this device');
        await openWithRecoveryKey(file, recoveryKey, derive);
      },
      recover: async (recoveryKey, newPassword) => {
        const file = await readFile();
        if (!file) throw new Error('No vault on this device');
        const updated = await resetPasswordWithRecoveryKey(file, recoveryKey, newPassword, derive);
        const opened = await openWithRecoveryKey(updated, recoveryKey, derive);
        await writeFile(updated);
        openAndRegister(opened.session, opened.payload);
      },
      lock,
      update: (change) => mutate(change),
      addSource: (input) => mutate((data, device, now) => {
        const r = addSource(data, input, device, now);
        return { payload: r.payload, result: r.source.id };
      }),
      updateSource: (id, input) => mutate((data, device, now) => ({ payload: updateSource(data, id, input, device, now), result: undefined })),
      deleteSource: (id) => mutate((data, device, now) => {
        const r = deleteSource(data, id, device, now);
        const undo = () => mutate((current) => ({ payload: r.undo(current, new Date()), result: undefined }));
        return { payload: r.payload, result: undo };
      }),
      moveSource: (id, direction) => mutate((data, device, now) => ({ payload: moveSource(data, id, direction, device, now), result: undefined })),
      reorderSources: (ids) => mutate((data, device, now) => ({ payload: reorderSources(data, ids, device, now), result: undefined })),
      setBalance: (sourceId, month, expression) => mutate((data, device, now) => {
        const value = valueFromKeypad(expression);
        if (!value) return { payload: data, result: false };
        return { payload: setBalance(data, sourceId, month, value, device, now, monthOf(now)), result: true };
      }),
      carryOver: (sourceId, month) => mutate((data, device, now) => {
        const payload = carryOver(data, sourceId, month, device, now, monthOf(now));
        return payload ? { payload, result: true } : { payload: data, result: false };
      }),
      clearBalance: (sourceId, month) => mutate((data, device, now) => {
        const r = clearBalance(data, sourceId, month, device, now);
        const undo = () => mutate((current) => ({ payload: r.undo(current, new Date()), result: undefined }));
        return { payload: r.payload, result: undo };
      }),
      setMonthNote: (month, text) => mutate((data, device, now) => ({ payload: setMonthNote(data, month, text, device, now), result: undefined })),
      renameDevice: (name) => mutate((data, device, now) => ({ payload: renameDevice(data, device, name, now), result: undefined })),
      applyImport: (plan, decisions) => mutate((data, device, now) => {
        const r = applyImport(data, plan, decisions, device, now, monthOf(now));
        return { payload: r.payload, result: { created: r.created, imported: r.imported, replaced: r.replaced } };
      }),
      changePassword: (current, next) =>
        serial(async () => {
          const s = session.current;
          if (!s) throw new Error('The vault is locked');
          const file = await rekeyPassword(s.file, current, next, derive);
          await writeFile(file);
          setFile(s, file);
        }),
      prepareRecoveryKey: async (password) => {
        const s = session.current;
        if (!s) throw new Error('The vault is locked');
        const result = await replaceRecoveryKey(s.file, password, derive);
        return { ...result, createdAt: new Date() };
      },
      commitRecoveryKey: (file) =>
        serial(async () => {
          const s = session.current;
          if (!s) throw new Error('The vault is locked');
          // keep the newest payload, take the new keyset
          const merged: VaultFile = { ...s.file, keyset: file.keyset };
          await writeFile(merged);
          setFile(s, merged);
        }),
      openOwnBackup: async (file) => {
        const s = session.current;
        if (!s || file.vaultId !== s.vaultId) return null;
        return (await decryptWithSession(s, file)).payload;
      },
      restore: (backup) => mutate((data, device, now) => ({ payload: applyRestore(data, backup, now, device), result: undefined })),
      adoptVault: (file, password) =>
        serial(async () => {
          const opened = await openWithPassword(file, password, derive);
          await writeFile(opened.session.file);
          openAndRegister(opened.session, opened.payload);
        }),
      installVault: (file, recovery = {}) =>
        serial(async () => {
          if (session.current || (await readFile())) throw new Error('This device already has a vault');
          await writeFile(file);
          setHandoff(recovery);
          setStatus('locked');
        }),
      recoveryHandoff: handoff,
      clearRecoveryHandoff: () => setHandoff(null),
      fileVersion: version,
      sync: {
        current: () => {
          const s = session.current;
          return s ? { vaultId: s.vaultId, file: s.file, version: fileVersion(s.file) } : null;
        },
        integrate: (remote) =>
          serial(async () => {
            const s = session.current;
            if (!s) throw new Error('The vault is locked');
            const merged = await integrateRemote(s, payloadRef.current, remote, deviceIdRef.current ?? (await readDeviceId()));
            if (!merged.localChanged) return { uploadNeeded: merged.uploadNeeded };
            const sealed = withKeyset(await sealPayload(s, merged.payload), merged.keyset);
            await writeFile(sealed);
            if (session.current === s) {
              setFile(s, sealed);
              payloadRef.current = merged.payload;
              setPayload(merged.payload);
            }
            return { uploadNeeded: merged.uploadNeeded };
          }),
        replaceWith: (file, password) =>
          serial(async () => {
            if (!session.current) throw new Error('The vault is locked');
            const opened = await openWithPassword(file, password, derive);
            await writeFile(opened.session.file);
            openAndRegister(opened.session, opened.payload);
          }),
        encryptSecret: async (purpose, text) => {
          const s = session.current;
          if (!s) throw new Error('The vault is locked');
          return encryptSecret(s, purpose, text);
        },
        decryptSecret: async (purpose, value) => {
          const s = session.current;
          if (!s) throw new Error('The vault is locked');
          return decryptSecret(s, purpose, value);
        },
      },
    };
  }, [status, lockInfo, payload, deviceId, version, handoff, open, lock, mutate, serial, setFile, registerDevice]);

  useAutoLock(status === 'unlocked', lock);

  return <VaultContext.Provider value={api}>{children}</VaultContext.Provider>;
}

/** Auto-lock (SCOPE §5.2): idle time and time in the background, from the settings on this device. */
function useAutoLock(active: boolean, lock: (info: LockInfo) => void) {
  useEffect(() => {
    if (!active) return;
    let lastActivity = Date.now();
    let hiddenSince: number | null = document.visibilityState === 'hidden' ? Date.now() : null;
    let settings = withDefaults(undefined);
    let cancelled = false;
    void db.meta.get('settings').then((row) => {
      if (!cancelled) settings = withDefaults(row?.value);
    });
    const settingsWatch = setInterval(() => {
      void db.meta.get('settings').then((row) => {
        if (!cancelled) settings = withDefaults(row?.value);
      });
    }, 5000);

    const check = () => {
      const reason = computeLockReason({
        now: Date.now(),
        lastActivity,
        hiddenSince,
        idleMinutes: settings.lockIdleMinutes,
        backgroundSeconds: settings.lockBackgroundSeconds,
      });
      if (reason === 'idle') lock({ kind: 'idle', minutes: settings.lockIdleMinutes });
      if (reason === 'background') lock({ kind: 'background' });
    };
    const onActivity = () => {
      lastActivity = Date.now();
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        hiddenSince = Date.now();
        if (settings.lockBackgroundSeconds === 0) lock({ kind: 'background' });
      } else {
        check();
        hiddenSince = null;
        lastActivity = Date.now();
      }
    };
    const events = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const;
    for (const e of events) window.addEventListener(e, onActivity, { passive: true, capture: true });
    window.addEventListener('scroll', onActivity, { passive: true, capture: true });
    document.addEventListener('visibilitychange', onVisibility);
    const timer = setInterval(check, 5000);
    return () => {
      cancelled = true;
      clearInterval(timer);
      clearInterval(settingsWatch);
      for (const e of events) window.removeEventListener(e, onActivity, { capture: true });
      window.removeEventListener('scroll', onActivity, { capture: true });
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [active, lock]);
}
