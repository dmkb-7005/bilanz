# <App>: Architecture

Follows `docs/PLAYBOOK.md`. This file records only this app's specifics and any deviations.

## Deviations from the playbook

| Playbook rule | <App> | Why |
|---|---|---|
| <none> | | |

## Security model (variant only, playbook §13)

- Protects against: <…>. Does not protect against: <…>.
- Keys: <DEK, password KDF parameters, recovery key>. What is where: <table: cloud file, IndexedDB, memory while unlocked/locked>.

## Stack

As in the playbook (Vite, React 19, TypeScript strict, HashRouter, Dexie + `useLiveQuery`, Zod 4, Vitest, `vite-plugin-pwa` with prompt updates, CSS Modules, bundled Inter + Space Grotesk). Additions: <none | library and why>.

## Hosting

- Repo `<owner>/<repo>`, https://<owner>.github.io/<repo>/, Vite `base: '/<repo>/'`.
- Deploy: `.github/workflows/deploy.yml` on push to `main`; Pages source = GitHub Actions; `github-pages` environment with required reviewer; Actions pinned to commit SHAs; `version.json` with build metadata.
- CSP meta tag at build time: `connect-src 'self'<plus any API>`.
- Manifest: name `<App>`, theme/background `#1a1f2b`, icons any + maskable 192/512, shortcut `<label>` → `./#/<route>`.

## Storage and backup

- Dexie database `<name>`, schema in DATA-MODEL.md.
- Backup: share as `<app>-backup-YYYY-MM-DD.json.txt` (`text/plain`), download fallback `.json`; restore accepts `.json,.txt`; recovery copy before replacing; one transaction.
- CSV export: <tables | none (never in the encrypted variant)>.
- Sync (variant): <Dropbox calls, merge rule, triggers, conflict handling, what happens with a different vault>.

## Folder layout

As in the playbook. Feature folders: `features/<home|…|setup>`.

## Legacy migration

<None | `tools/migrate-legacy/`: source files, encoding, output backup file, documented decisions in DATA-MODEL.md.>

## Build phases

0. Spike any external service on the real devices (results in `docs/<topic>-spike-results.md`).
1. Scaffold + deploy + install check on the phone (+ update dialog check with a second deploy).
2. `domain/`, `backup/` (and `crypto/`, `sync/`) with tests; browser tests against simulated services.
3. <Legacy migration and first restore.>
4. Design briefs → Claude Design.
5. <Screens, one per phase, in priority order.>
6. Setup and backup UI; icons; phone checklist.
7. Cleanup, docs, version bump.

## Risks

- Data loss on site-data clear or uninstall: backup reminders, persistent storage, export before reinstalling.
- <App-specific risks.>
