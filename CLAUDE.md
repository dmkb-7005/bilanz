# Bilanz

Records the month-end balance of every account, cash box and other source of money, with totals, monthly changes, a graph and a forecast. Local-first PWA for one user on a Windows laptop and an Android tablet, end-to-end encrypted and synced through Dropbox.

## Read first

1. `docs/PLAYBOOK.md`: how all my local-first PWAs are built (§13 for the multi-device, encrypted variant). Follow it unless this file or `docs/SCOPE.md` says otherwise.
2. `docs/design-system.md`: the shared dark design system.
3. `docs/SCOPE.md`, `docs/ARCHITECTURE.md`, `docs/DATA-MODEL.md`: this app's plan.
4. `docs/design/`: one brief per screen or flow, with the Claude Design canvas link and "Design decisions (from the canvas)" once designed.

## Project facts

- Repo: `dmkb-7005/bilanz`, served at `https://dmkb-7005.github.io/bilanz/` → Vite `base: '/bilanz/'`. Deploys wait for my approval (`github-pages` environment, required reviewer).
- Built from **PassMan's code** (`dmkb-7005/passman`: crypto, sync, vault, update gate, welcome/unlock) and **Xpence v2's keypad** (`dmkb-7005/xpence-v2`: `domain/keypad.ts`, `domain/money.ts`, `components/amount/`).
- Devices: Windows laptop + Android tablet, `orientation: any`, left rail from 900 px. No phone layout. Overview and Graph use the full width.
- Data: encrypted vault file (playbook §13), master password + recovery key, auto-lock.
- Sync: Dropbox using **PassMan's Dropbox app** (same App key), file `/bilanz.vault` in its App folder. Never touch any other file there.
- Updates: approved-build gate with build metadata (playbook §6).
- Icon: the Bilanz icon in `public/icons/` (made by the user). Don't replace it; keep all sizes in sync if it ever changes.
- Main action (app shortcut): **Enter month-end balances** → `./#/month-end`.
- Backup file name: `bilanz-backup-YYYY-MM-DD.json.txt` (encrypted vault file).
- UI copy: English. Currency: € only.
- Import: in-app wide CSV import (one row per month, one column per source).

## Deviations from the playbook

See `docs/ARCHITECTURE.md` §1.

## Decisions after approval

- 2026-12-05: v1.0.0 released after the device checks (`docs/DEVICE-CHECKS.md`).
- 2026-12-04: Overview table in the light tone; CSV import fills empty cells with €0,00 (not outside an existing source's range).
- 2026-12-04: The Bilanz icon, made by the user (`public/icons/`).
- 2026-12-03: Minimal hints: no explanatory leads, tips or info notes; only errors and warnings before irreversible actions (SCOPE §11).

## How to hand over work

- Zip of changed files named with the version (`bilanz-vX.Y.Z.zip`, unzips over the repo root) + a list of files to delete. Never describe a config change only in prose.
- Say what you tested and how, what only a real device can confirm, and whether a failure was the test or the app.
- I run `npm run typecheck && npm test && npm run build`, push, approve the deploy, update the app, and test on my devices with the checklist you give me.
