# Bilanz: architecture

Status: **approved** (2026-12-03) · reflects **v1.0.0** (2026-12-05)

Follows `docs/PLAYBOOK.md`, using the multi-device, encrypted variant (§13). Built from **PassMan's code** (`dmkb-7005/passman`), not from the plain starter: crypto, sync, vault provider, update gate, welcome/unlock flows and the Dropbox card are copied and renamed; the login-specific parts are removed. The amount keypad comes from **Xpence v2** (`dmkb-7005/xpence-v2`).

## 1. Deviations from the playbook

| Playbook rule | Bilanz | Why |
|---|---|---|
| Phone first, 360–412 px | **Laptop + Android tablet**; no phone layout | User's devices |
| One centred 560 px column on every screen | **Overview and Graph use the full width** from 900 px; Month-end and Settings keep the column | A table of many sources × months and a chart need the space |
| Charts: none by default | **Hand-written SVG line chart** (no library) | Graph is a core screen; no dependency first, revisit after use |
| Keypad never opens the Android keyboard; on-screen only | On-screen keypad **plus hardware keyboard** on the laptop | Typing on the laptop must work without the mouse |
| One Dropbox app per project | **Reuses PassMan's Dropbox app** (same App key, App folder `Apps/<PassMan app folder>/`); Bilanz's file is `bilanz.vault` | User's choice: one connection to manage. Consequences in §5.3 |
| Plain tables with `useLiveQuery` | Encrypted vault in memory (as PassMan) | §13 variant |
| Lookup lists: hide/unhide | Sources have an **active range** (first/last month) instead of hide | Lifecycle of accounts is the real need |
| Backup: CSV export optional | **No CSV export** | §13: never unencrypted |

## 2. Security model

As PassMan (its ARCHITECTURE §2), with the names changed:

- **Protects against:** a lost or stolen device while locked; anyone with access to the Dropbox account or a backup file; something reading IndexedDB.
- **Does not protect against:** malware on an unlocked device; someone using it while unlocked; a malicious build through a compromised GitHub account, workflow or dependency (made unlikely and noticeable by the deploy hardening and the update gate, not impossible).
- Keys: random DEK (AES-256-GCM), wrapped with Argon2id(master password) (m = 64 MiB, t = 3, p = 1, in a worker) and with HKDF(recovery key, info `bilanz/recovery/v1`). The Dropbox refresh token is encrypted with the DEK.
- Bilanz's vault is **separate from PassMan's**: its own vault id, its own master password (recommended to differ from PassMan's) and recovery key.

| Place | Content |
|---|---|
| Dropbox `Apps/<PassMan folder>/bilanz.vault` | Vault file (DATA-MODEL §1) |
| IndexedDB `bilanz` → `vault` | The same file (latest local version) |
| IndexedDB `bilanz` → `meta` | Device id, settings, sync state, refresh token (encrypted) |
| Memory while unlocked | DEK (non-extractable), decrypted sources, balances, notes, devices |
| Memory while locked | Nothing secret |

## 3. Stack

As in the playbook and PassMan: Vite 6, React 19, TypeScript strict, HashRouter, Dexie 4 (two tables), Zod 4, Vitest (+ `fake-indexeddb`), `vite-plugin-pwa` with `injectManifest` (approved-build gate), CSS Modules + shared design system, bundled Inter + Space Grotesk, `hash-wasm` for Argon2id. **No new dependencies.**

## 4. Module layout

```text
src/
  main.tsx              as PassMan (fonts, ensureDefaults, storage.persist, OAuth redirect capture)
  app/                  App.tsx (vault gate + routes), TabLayout (bottom bar / left rail ≥ 900 px),
                        UpdateProvider/UpdateDialog, buildInfo, version.ts, format.ts      ← PassMan
  crypto/               bytes, aes, kdf (+ worker), recoveryKey, vaultFile                 ← PassMan, renamed
  domain/
    money.ts            parse/format cents, expression evaluator                           ← Xpence
    keypad.ts           keypad key handling, amount view, laptop keys, value from keypad   ← Xpence + new
    display.ts          signed changes, %, audit lines, readable calculations             new
    months.ts           YYYY-MM arithmetic, ranges, labels, default Month-end month         new
    records.ts          types + Zod schemas: Source, Balance, MonthNote, Device, Tombstone new
    audit.ts            created / changed / deleted / undeleted: audit fields on every change new
    sources.ts          label rules, active range checks, add/edit/delete/reorder, colour   new
    entries.ts          set / carry over / clear a balance, month note, device name         new
    repair.ts           rules between records after a merge (DATA-MODEL §3)                 new
    ledger.ts           month table: totals, completeness, deltas (€ and %), 12-month change new
    forecast.ts         least-squares trend over the last N points, projection             new
    chartScale.ts       nice y ticks, x ticks by available width, short axis labels        new
    graph.ts            period, series (Total = complete months), forecast, y axis         new
    csv.ts              RFC 4180 parser (BOM, CRLF, quotes), separator detection            ← PassMan chromeCsv, generalised
    importPlan.ts       wide CSV → months × sources, matching, new/identical/different     new
    merge.ts            per-collection merge by id (later updatedAt wins, tombstones)      ← PassMan, generalised
    restore.ts          backup → target as one change                                      ← PassMan, generalised
    autolock.ts, backupStatus.ts, masterPassword.ts                                        ← PassMan
  sync/                 dropboxAuth, dropboxClient (VAULT_PATH = '/bilanz.vault'), contentHash,
                        syncEngine, signIn, syncMeta, SyncProvider, sheets                  ← PassMan
  vault/VaultProvider   unlocked state; actions: setBalance, clearBalance (+undo), carryOver,
                        setMonthNote, add/update/move/reorder/delete source (+undo), renameDevice,
                        applyImport, restore; serial write queue; auto-lock; lists this device
                        in the vault on first unlock                                       ← PassMan, new actions
  backup/               backupFile (name `bilanz-backup-YYYY-MM-DD.json.txt`)              ← PassMan
  db/                   Dexie `vault` + `meta`                                              ← PassMan
  features/
    welcome/, unlock/, restore/      ← PassMan (copy edited for Bilanz, hints removed)
    overview/           OverviewPage: hero, Totals / All sources table, tooltips          design 01
    month-end/          MonthEndPage (rows, keypad panel, note), Keypad                    design 02 (keypad ← Xpence)
    graph/              GraphPage, LineChart (SVG), Sources sheet                         design 03
    import/             ImportPage: choose, summary, differences review, done             design 04
    sources/            SourcesPage, SourceEditPage                                       existing style, no canvas
    settings/           SettingsPage (+ device name, backup reminder), DropboxCard,
                        password/recovery pages                                            ← PassMan
    shared/             TabHeader, tab screen styles
  components/           icons, NightRidges, BottomSheet, Snackbar, form/                   ← PassMan
  sw.ts, sw/gate.ts     approved-build gate                                                 ← PassMan (cache prefix `bilanz-`)
```

Everything PassMan-specific is removed: logins, generator, Chrome import. Clipboard clearing stays for the recovery key.

## 5. Main flows

### 5.1 Saving a value
Month-end → `VaultProvider.setBalance(sourceId, month, expression)` → evaluate with `domain/money` → stamp audit fields (`domain/audit`) → update the in-memory payload → re-encrypt and write the vault file to IndexedDB (inside the serial queue) → sync 1.5 s later. The vault is re-encrypted on every change, as in PassMan. Expected size: 30 sources × 20 years ≈ 7 200 balances ≈ 2 MB JSON, encrypted in a few milliseconds. Measured on the tablet during phase 2; if it ever matters, saves are debounced (300 ms).

### 5.2 Sync
Unchanged from PassMan (playbook §13.5): one file, per-record merge, revs, conflict retry, vault-id check, keyset check, offline handling, triggers. Only `merge.ts` changes: it merges each collection (`sources`, `balances`, `notes`, `devices`) by id with the same rule. Balance ids are **deterministic** (`<sourceId>:<YYYY-MM>`), so entering the same source and month on both devices while offline gives one record: the later edit wins.

### 5.3 Sharing PassMan's Dropbox app
- Same App key in `dropboxAuth.ts`. **Add redirect URIs** in the Dropbox App Console: `https://dmkb-7005.github.io/bilanz/` and `http://localhost:4173/bilanz/`.
- Each app signs in on its own and gets its own refresh token. **Disconnect** in Bilanz revokes only Bilanz's token (Dropbox revokes the refresh token behind the access token used for the call, and its access tokens), so PassMan stays connected. Removing the app under Dropbox → Settings → Connected apps disconnects **both**.
- Both files sit in the same App folder. Bilanz only touches `/bilanz.vault` (a constant, covered by a test), and opening a file checks `format: "bilanz-vault"`, so a PassMan file can never be merged into Bilanz or the other way round. Accepted risk: a bug in either app could in principle write the other's file. The file format check and the test make that very unlikely, and both files are encrypted.
- The Dropbox consent screen still says "PassMan". This is cosmetic.
- No new spike is needed (PassMan's spike covers the API). Phase 1 confirms the sign-in round trip from the installed Bilanz on both devices.

### 5.4 Month-end screen input
The keypad component is Xpence's (`Keypad.tsx`, `AmountCard.tsx`, `domain/keypad.ts`, `domain/money.ts`) without changes to its logic. A small `useKeypadKeys` hook maps hardware keys to `pressKey` (`.` → `,`, `Enter` = Done, `Esc` = close) while a row is selected. On the tablet the keypad is a panel docked at the bottom of the Month-end screen. On the laptop it sits beside the list. The exact placement is decided in the design pass.

### 5.5 Overview and Graph
Both render from pure functions: `ledger.buildTable(payload, options)` → rows; `forecast.trend(points, n, h)` → line + slope; `chartScale` → ticks and paths. The SVG chart is one component (`LineChart.tsx`): series as `<path>`, dashed forecast, axis ticks, a crosshair on pointer move, keyboard ←/→ to move the crosshair. No animation.

### 5.6 CSV import
File → `csv.ts` (text in memory) → `importPlan.ts` (match headers to sources, parse months and amounts, compare with stored balances) → summary + differences review (`features/settings/import`) → `VaultProvider.applyImport(plan, decisions)`: one write, one sync. The file contents are dropped when leaving the screen or locking.

### 5.7 Backup and restore
As PassMan: export = the encrypted vault file (`bilanz-backup-YYYY-MM-DD.json.txt`); restore = "make the data equal to the backup" as one change (fresh `updatedAt` on every differing record, tombstones for the rest), after downloading a recovery copy.

## 6. Hosting

- Repo `dmkb-7005/bilanz` (public), served at `https://dmkb-7005.github.io/bilanz/`, Vite `base: '/bilanz/'`.
- Deploy workflow from PassMan (Actions pinned to SHAs, `version.json` with build metadata). `github-pages` environment with required reviewer = the user.
- CSP as PassMan: `connect-src 'self' https://api.dropboxapi.com https://content.dropboxapi.com`, `script-src 'self' 'wasm-unsafe-eval'`.
- Manifest: name "Bilanz", `orientation: any`, theme/background `#1a1f2b`, icons any + maskable: the **Bilanz icon** (night ridges, blue trend line ending in a white dot, dotted green forecast; made by the user, 2026-12-04, `public/icons/`), shortcut **Enter month-end balances** → `./#/month-end`.

## 7. Build phases

1. **Scaffold + deploy:** new repo from PassMan's code with the renames (`passman` → `bilanz` in DB name, vault format, recovery info, sync path, cache prefixes, storage keys, manifest), login features removed, empty Overview/Month-end/Graph tabs. Add the Dropbox redirect URIs. Deploy, install on laptop and tablet, connect Dropbox, check the update gate with a second deploy.
2. **Domain + tests:** `months`, `records`, `audit`, `sources`, `ledger`, `forecast`, `chartScale`, `csv`, `importPlan`, generalised `merge` and `restore`, Xpence keypad and money; sync tests with the fake Dropbox (two devices editing the same month).
3. **Design briefs** (`docs/design/01-overview.md`, `02-month-end.md`, `03-graph.md`, `04-settings-sources.md`, `05-import.md`) → Claude Design. Welcome/Unlock/Dropbox screens stay as in PassMan.
4. **Screens** in order: Sources (to have data) → Month-end → Overview → Graph → Import → Settings.
5. **Device checks** on laptop and tablet (playbook §11 + Month-end keypad with hardware keyboard, sync of the same month on two devices).
6. **Cleanup, docs, v1.0.0.**

## 8. Testing

- Copied PassMan tests keep passing (crypto, sync engine, gate, merge, restore, backup), adapted to the new payload.
- New unit tests: month arithmetic (year boundaries), completeness and deltas (missing previous month, closed sources, negative balances, zero), 12-month change, forecast (exact line, fewer than 3 points, gaps), axis ticks (all-negative, crossing zero, flat), CSV (separators, BOM, Windows‑1252, quoted values, empty cells, unknown month format), import plan (new/identical/different, new sources, duplicate headers, duplicate months), audit stamping (clock behind), source range rules.
- Browser tests (Playwright, outside the repo): create vault, add sources, enter a month with the keypad and hardware keys, two devices syncing against a simulated Dropbox, import a CSV, render Overview at 1280 × 800 and the tablet at 800 × 1280 / 1280 × 800.

## 9. Risks

- Data loss on site-data clear or uninstall: Dropbox sync, backup reminders, persistent storage.
- Forgotten master password and recovery key = data lost (said at setup, as PassMan).
- Removing the Dropbox app connection affects PassMan and Bilanz together (§5.3).
- Large CSV import with many differences: the review list must stay usable (undecided first, "Apply to all remaining").
