# Local-first PWA playbook

How to build a personal, local-first Progressive Web App the way **Xpence v2** and **PassMan** were built: React + TypeScript + Vite, data in IndexedDB on the device, hosted on GitHub Pages, backed up as a file the user keeps. Xpence is the **basic pattern** (one phone, plain data, backup file). PassMan is the **multi-device, encrypted variant** (phone, tablet and laptop, end-to-end encrypted, synced through the user's own Dropbox, §13). Every rule here was either a deliberate decision or a lesson from a real bug.

**For the AI agent:** read this whole file before planning. It overrides your defaults. Where the project's own `docs/SCOPE.md` says something different, the project wins and should say why (PassMan's `ARCHITECTURE.md` §1 has a deviations table: copy that habit). Files under `starter/` in this kit are proven code: copy them, don't rewrite them. PassMan's repo (`dmkb-7005/passman`) is the reference for everything in §13.

---

## 0. Starting from the starter

The repo was created from `starter/` (see the kit README). Before building features:

- Check the renames are done: `REPO` and manifest names in `vite.config.ts`, `<title>` in `index.html`, `APP_NAME`/`APP_VERSION` in `src/app/version.ts`, `APP_ID` in `src/backup/app.ts`, `name` in `package.json` (and the `name` entries in `package-lock.json`).
- Replace the example tables (`categories`, `items`) in `src/db/schema.ts`, `DATA_TABLES`, `src/backup/schema.ts` (table schemas, integrity checks, `TABLE_LABEL`/`FIELD_LABEL`) and the table labels in `RestoreSheet.tsx`. Keep the generic parts.
- Set the bottom-nav tabs in `src/app/TabLayout.tsx` and the shortcut route in `vite.config.ts`.
- Replace the placeholder icons in `public/icons/` once the user has designed real ones: `icon.svg` (rounded), `icon-maskable.svg` (full bleed, content within the central 80 %), `apple-touch-icon.svg` (full bleed), `shortcut-add.svg`, rendered to `icon-192/512.png`, `icon-maskable-192/512.png`, `apple-touch-icon.png` (180), `favicon-32.png`, `shortcut-add-96/192.png`.
- If the app needs several devices, sync or secrets, read §13 **before** the planning docs: it changes the data model, the service worker and the security section.

## 1. Hard constraints (non-negotiable unless the project says otherwise)

- **One user.** Basic pattern: **one Android phone**, installed as a PWA from Chrome, portrait, 360–412 px wide, must not break at 320 px. Multi-device variant (§13): phone + tablet + Windows laptop, `orientation: any`, a laptop layout from 900 px.
- **All data stays on the user's devices** in IndexedDB. No server, no accounts of our own, no analytics.
- **No third-party requests at runtime**, with one allowed exception: the multi-device variant may talk to **the user's own Dropbox** (App-folder access, only encrypted data, §13). Every other cloud provider was rejected (pCloud blocks downloads from web apps).
- **Backups are files the user creates** and sends through the share sheet (Android) or downloads (laptop) to wherever he wants.
- **Static hosting on GitHub Pages** from a public repo. The code is public; **personal data is never committed** (see §4).
- **Fully offline** after the first load, including fonts and WASM.
- **Dark theme only**, using the shared design system (§7). UI copy in English unless the project says otherwise.

## 2. How we work together (process)

1. **Ask before planning.** Ask the user every question whose answer changes the data model or a screen (edge cases in legacy data, what counts in totals, what is optional). Suggest alternatives where you see a simpler or more robust option. Batch questions; don't drip them.
2. **Spike anything external before planning on it.** A one-page test the user runs on his own devices (PassMan: a sign-in + upload + download page for pCloud and for Dropbox) settles in an hour what docs can't: pCloud's API worked except downloads (`7010 Invalid link referer`), which ruled it out. Write the results to `docs/<topic>-spike-results.md`.
3. **Write the plan as three docs and get them approved** before scaffolding: `docs/SCOPE.md`, `docs/ARCHITECTURE.md`, `docs/DATA-MODEL.md` (templates in `docs-templates/`). Behaviour in SCOPE is binding; screens are listed with routes. When behaviour changes later, **record the decision with a date** in SCOPE and say what it replaces.
4. **Scaffold first, deploy immediately.** Get an installable, offline, empty shell onto GitHub Pages and confirmed on the phone before building features. Hosting and update problems are cheapest to find with no features in the way.
5. **Pure logic first, with tests**: `domain/`, `crypto/`, `sync/`, `backup/` before screens. Logic that doesn't depend on the design (a sync engine, a restore plan, an import plan) is built while the user designs.
6. **Design pass per screen or per flow.** Write one design brief per screen or per flow (`docs/design/NN-name.md`, template in `docs-templates/design/`): purpose, content tables (element, required, notes), interactions, **states to design**, realistic sample data, "not wanted". The user designs it in Claude Design and adds the canvas link plus a **"Design decisions (from the canvas)"** section to the brief; you implement *that design*. Legacy screenshots show **functionality, not the look**. Never invent a new visual style; reuse the design system.
   - Brief only what isn't designed yet; say which existing cards/screens stay as they are.
   - If a design asks for something the data can't give (PassMan: a login count of a vault encrypted with another key), build the nearest honest version and note the **deviation** in the brief's status block.
   - The user may simplify a brief (PassMan dropped the "how to export from Chrome" steps): update the brief and the project doc before designing.
7. **Implement a screen, verify it against the design**: render the canvas and your screen at 390 × 844, put them side by side, fix differences, then hand over (§10).
8. **The user verifies on his devices.** Give a short, concrete checklist of what to try (§11) after every change that touches device behaviour. Say plainly which parts only a real device can confirm (keyboard, share sheet, OAuth round trip in the installed app).
9. **Cleanup and docs at the end of each milestone**: remove dead code and placeholder "arrives in the next version" handlers, rewrite the docs to describe what is built (not what was planned), mark design briefs as implemented (with any implementation notes), bump `APP_VERSION`, update the project copies of the docs.
10. **After real use, iterate in small releases** (PassMan 0.6.1: docked Unlock button, list remembers its place). The user's first day with the app finds things no test does.

### Handing over code

- Deliver changed files as a **zip that unzips over the repo root**, plus an explicit list of **files to delete** (a zip can't delete), and the version number in the file name (`passman-v0.6.1.zip`).
- **Never describe a config change in prose only** (package.json scripts, tsconfig, vite.config, workflows). Ship the file. A described-but-not-shipped `"migrate"` script caused a "Missing script" error once.
- **`package-lock.json`:** if your npm version differs from the user's, a full `npm install` rewrites the whole lockfile. Patch only the entries that changed (new dependency, name) instead.
- If you can't run the full `tsc`, say so plainly. Either way, the user runs **`npm run typecheck && npm test && npm run build`** before pushing. A syntax check is not a typecheck: a real `tsc` caught a narrowing bug that a parser check passed (§8).
- Don't overwrite files the user changed himself (e.g. a dependency version he bumped): leave them out of the zip and say so.
- Report results honestly: what was tested, how (unit, browser against a simulated service, real device), what wasn't, and which failures were **test mistakes vs app bugs**.

## 3. Stack

| Concern | Choice | Notes |
|---|---|---|
| Build | Vite 6, React 19, TypeScript ~5.8 | `strict`, `noUncheckedIndexedAccess`, `noUnusedLocals/Parameters`. `npm run build` = typecheck + build |
| Routing | React Router 7, **`HashRouter`** | Pages has no SPA fallback; deep links and the app shortcut use `#/…`. OAuth redirects come back **without** a hash (§13.4) |
| Storage | Dexie 4 + `dexie-react-hooks` | Basic: `useLiveQuery`, the DB is the source of truth. Encrypted variant: two tables (`vault` = the encrypted file, `meta`), decrypted data in memory |
| Validation | Zod 4 | Backup/vault files. Keep code compatible with Zod 4 (`code: 'custom'`, no `issue.received`) |
| Dates | date-fns or small own helpers | Calendar dates as `YYYY-MM-DD` strings |
| Tests | Vitest (+ `fake-indexeddb` for DB tests) | `domain/`, `crypto/`, `sync/`, `backup/` fully covered |
| Browser tests | Playwright + local Chrome, **outside the repo** | Not a project dependency; scripts live next to the repo (§10) |
| PWA | `vite-plugin-pwa` | Basic: `registerType: 'prompt'`. Recommended for anything sensitive: `strategies: 'injectManifest'` with the approved-build gate (§6) |
| Crypto (variant) | WebCrypto (AES-256-GCM, HKDF, SHA-256) + **`hash-wasm`** for Argon2id | Argon2 in a Web Worker; WASM precached; CSP needs `'wasm-unsafe-eval'` |
| Cloud (variant) | Dropbox HTTP API with plain `fetch` | No SDK; four calls (§13.3) |
| Styling | CSS Modules + CSS variables | No UI kit, no Tailwind |
| Fonts | `@fontsource/inter`, `@fontsource/space-grotesk` | Bundled and precached; no Google Fonts at runtime |
| Charts | none by default | Prefer typography, colour, badges, a thin range bar |

**Rejected on purpose:** global state libraries (Redux, Zustand), server caches, SQLite/OPFS, Dexie Cloud, cloud SDKs, Google Drive and pCloud for sync (pCloud: downloads blocked for web apps; Drive: broader scopes and account friction), `eval`/mathjs for expressions (write a tiny parser), list virtualisation for a few thousand rows (chunked infinite scroll is enough), a JS-only Argon2 (too slow; use the WASM one).

## 4. Repository, GitHub Pages and deploy hardening

- Vite **`base` must equal `'/<repo-name>/'`**. Renaming the repo means changing `base`, or the manifest 404s and the app won't install.
- Deploy with GitHub Actions on every push to `main`. One-time setup: **Settings → Pages → Source: GitHub Actions**. Commit `package-lock.json` (the workflow uses `npm ci`).
- **Hardening (do it for every app, it costs minutes):** the `github-pages` deployment environment with **required reviewer = the user** (every deploy waits for his approval), **2FA** with a passkey or security key, Actions **pinned to commit SHAs**, no long-lived personal access tokens.
- The workflow passes build metadata as env vars (`BUILD_COMMIT`, `BUILD_DEPLOYED_BY` = `github.actor`, `BUILD_REPO_URL`, `BUILD_RUN_URL`); `vite.config.ts` writes them, plus version and commit message from `git log`, to **`version.json`** and compiles them into the bundle (`__BUILD_INFO__`). The update dialog and Settings show them (§6).
- **Content Security Policy** as a `<meta http-equiv>` tag added by a small Vite plugin at build time only (GitHub Pages can't send headers; dev needs inline scripts): `default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self' <only the APIs you call>; object-src 'none'; base-uri 'none'; form-action 'none'`. Plus `<meta name="referrer" content="no-referrer">`. OAuth sign-in is a full-page navigation and doesn't need to be in `connect-src`.
- `.gitignore` must exclude personal data: `legacy-data/*`, `*-backup-*.json`, `*.json.txt`, `*.csv` (see `starter/.gitignore`).
- `index.html`: `viewport-fit=cover`, **`interactive-widget=resizes-content`** (so `100dvh` shrinks with the Android keyboard, §7), `theme-color` = background colour, `color-scheme: dark`, SVG favicon + 32 px PNG + apple-touch icon.
- Manifest: `start_url: './'`, `scope: './'`, `display: standalone`, `orientation: portrait` (or `any` for tablet/laptop), `theme_color` and `background_color` = the bg token, icons **192 + 512 as `any` and as `maskable`** (separate files; maskable art keeps a safe zone), and optional **`shortcuts`** for the main action (long-press on the home-screen icon), with their own 96/192 icons. A shortcut's `short_name` is what Android shows: make it the full action ("Add login", not "Add").
- **Android WebAPK caveat:** the installed app keeps the icon, name and system-bar colour from install time. After changing any of them, the user must **back up, uninstall and reinstall**. A green Android nav bar after a colour change was exactly this.
- A public repo means anyone can open the site and run the code, **not** reach the user's data: with the Dropbox variant every visitor signs in to *their own* Dropbox, and the Dropbox app stays in "Development" with **only the owner** as user.

## 5. Data model rules

- **Primary keys are strings.** New rows get `crypto.randomUUID()`; imported legacy ids are kept as strings.
- **Money is integer cents.** Round once, at the end of a calculation, half away from zero. Format with a custom formatter, not `Intl` with `es-ES` (it drops the thousands separator for 4-digit numbers): `€1.492,76`, `-€424,04`.
- **Calendar dates are `YYYY-MM-DD` strings**, never timestamps (no timezone drift). Timestamps (`createdAt`, `updatedAt`) are ISO strings.
- **Derived values are computed, not stored** (e.g. how often a category is used, a site key for duplicate detection), so they can't drift.
- **Lookup lists** (types, groups, colours, tags…): rename and **hide/unhide**; delete only while unused, with **Undo**. Hidden items vanish from pickers but still resolve on old rows. Names are unique ignoring case and accents.
- A `meta` key/value table holds `schemaVersion`, settings, device state (`lastBackupAt`, `deviceId`) and, in the variant, the sync state. `ensureDefaults()` fills missing settings on start and never overwrites. **Settings are per device** and not synced.
- **Schema changes** = a new Dexie `version(n)` with an upgrade, *and* a file migration step from the previous file version. Bump `SCHEMA_VERSION` in one place.
- Recurring entries are **real rows** sharing a `seriesId`. Edits/deletes ask "this one / this and later ones"; later rows keep their own dates.
- **Data that syncs between devices** (variant): every record has `updatedAt`; a change always gets an `updatedAt` **later than the one it replaces**, even if the device clock is behind (`nextTimestamp(now, previous)`); deletions are **tombstones** `{ id, deleted: true, updatedAt }` kept forever (≈80 bytes each), so an offline device can't bring a deleted record back. Undo turns a tombstone back into the record with a new `updatedAt`.
- Put every calculation in `domain/` as a pure function with tests. Screens only render.

## 6. PWA behaviour and updates

- **The service worker precaches the app shell only** (including WASM and `version.json`) and never touches IndexedDB.
- **Updates are never applied silently.** Basic pattern: `registerType: 'prompt'` and a centred **Update available** dialog (`starter/src/app/UpdateBanner.tsx`); a small banner was too easy to miss.
- **Lesson from PassMan: a "prompt" service worker isn't enough when updates must be approved.** The browser activates a waiting worker on its own as soon as every window of the app is closed, so "Later" only lasts until the next restart. For anything sensitive use the **approved-build gate**: a custom worker (`injectManifest`, `src/sw.ts` + pure, tested `src/sw/gate.ts`):
  - each build gets a **build id** (hash of its precache manifest) and **its own cache**;
  - the worker stores the **approved build id** in Cache Storage and answers every request from the approved build's cache, whichever worker version is running; first install approves itself;
  - a new build installs alongside and the app shows **Update available** with the build's `version.json`: new and installed version, when it was deployed and by which GitHub account, commit (short id + message) and a **View on GitHub** link to the commit and deploy run;
  - **Update now** = approve → switch → delete old caches → reload; **Later** keeps the old build through reloads and restarts; after an update a snackbar says "Updated to vX.Y.Z";
  - if the browser evicted the approved cache, the newest build is approved and announced.
  - Be honest about the limit (write it in SCOPE): the metadata comes from the new build itself, so this helps notice an unwanted deploy; real protection is the deploy hardening in §4.
- On start, call `navigator.storage.persist()`. Show the `persisted()` result in Settings with a "Request persistent storage" button. It is not a guarantee, so backups are part of the product.
- Show `APP_VERSION` and the build's commit in Settings, plus **Check for updates**; bump the version every release, so the user can confirm the device runs the new build.

## 7. Design system and UI rules

The visual system is in `design-system.md` (tokens, type, components) and implemented in `starter/src/styles/global.css` plus the starter components. **New apps must look like siblings of Xpence**: same tokens, fonts, radii, components, night-ridges background, bottom navigation. A new app may pick a different **accent hue** only if the user asks; everything else stays.

Layout and interaction rules learned the hard way:

- **Nothing may shift the layout.** Hint/error lines above buttons have a fixed height (20 px; 40 px for two-line errors). (A "Enter an amount" hint made the keypad jump.)
- **Form screens pin their primary button in a footer** (`FormScreen`: header, scrolling body, footer). With `interactive-widget=resizes-content` and `height: 100dvh` the footer **docks right above the Android keyboard**. Use the same layout for any screen whose main action follows typing (PassMan had to move Unlock into a pinned footer after a day of use). When the keyboard is open, a `@media (max-height: 560px)` rule shrinks the hero so the field stays visible; put such media blocks **after** the base rules they override.
- **Bottom sheets and dialogs render into `<body>` via a portal**, otherwise the bottom nav's stacking context hides them.
- **Snackbar** for confirmations, with **Undo** for destructive actions (6 s, one at a time, survives navigation). Each screen sets its offset with `useSnackbarPlacement` so it never covers the bottom button, the nav or a total bar (form screens: 92 px).
- **Lists remember their place.** Coming back from a detail screen (chevron, Android back, another tab) restores the search text and scroll position; keep them in a small in-memory module, reset when the query changes, and forget them when the app locks or reloads.
- **Long press** has a move tolerance (doesn't fire while scrolling), a short vibration, and swallows the following click (`useLongPress`).
- Touch targets ≥ 48 px. Primary actions in the lower half (thumb reach). Respect `env(safe-area-inset-*)`. Use `100dvh`.
- **Laptop/tablet** (variant): the single column stays (max 560 px, centred); from 900 px the bottom bar becomes a **left rail**; keyboard: **Enter** = primary, **Esc** = back/close, **`/`** = search.
- **Never use colour alone** for meaning: pair with a word, sign or icon. Colour meaning: accent blue = action/selection, green = money in / better / done, amber = warning, red = error / delete / irreversible (red primary for "Replace all …").
- **Numbers** in Space Grotesk with tabular figures. Dates in running text use non-breaking hyphens (`‑`) so `05-01-2027` never wraps; "today · 10:12" for recent times.
- **Avoid generic CSS Module class names** that may also exist elsewhere (`.empty`, `.row`): give them specific names. A clash once made table cells too tall.
- **Use links between screens with filters in the URL** (`/#/items?month=2026-10&type=4`): the target reads them once, then clears the query.
- **Secrets on screen** (variant): passwords masked by default with an eye toggle; copy shows a snackbar and **clears the clipboard after 30 s** while the app is in the foreground (say so honestly when it can't).
- **Long review lists** (imports, duplicates): one card per item with a segmented control, **undecided items first** in a fixed order (cards must not jump while deciding), a progress line, "Apply to all remaining", and a disabled primary that says how many are left.
- For a custom number keypad: phone order (`1 2 3` on top), operators in a column, hold backspace to clear, never open the Android keyboard for amounts.
- `<input type="date">` works fine on Android; use it rather than a custom picker.

## 8. Code organisation and React/TypeScript traps

```text
src/
  main.tsx        fonts, global.css, ensureDefaults, storage.persist, OAuth redirect capture, render
  app/            App.tsx (routes behind the gate), TabLayout, update dialog, version.ts, clipboard, format
  db/             Dexie schema, db instance, meta/defaults, hooks
  domain/         pure logic + tests (no React, no Dexie)
  crypto/         (variant) pure crypto + tests; Argon2 worker
  sync/           (variant) Dropbox auth/client, sync engine + tests, SyncProvider
  backup/         file format, read/validate, share/download + tests (no React)
  vault/          (variant) VaultProvider: unlocked state in memory, serial write queue, auto-lock
  features/<x>/   one folder per screen or flow: Page.tsx, sheets, Page.module.css
  components/     icons, BottomSheet, Snackbar, form/ (FormScreen, fields, notes, dialogs)
  styles/         global.css (tokens, reset)
  sw.ts, sw/      (gate) custom service worker + pure gate logic
tools/            one-off Node scripts (e.g. legacy migration), never shipped
```

- **Narrowing doesn't reach inner functions.** After `if (x === undefined) return …`, functions declared below still see `x` as possibly `undefined`. Copy it into a typed `const` after the guard and use that inside handlers.
- All hooks run before any early `return` (loading guards come after the last hook).
- `useLiveQuery` returns `undefined` while loading: render nothing or a skeleton, not an empty state.
- **Don't put context objects in effect dependencies** when their identity changes on every update. PassMan's sync ran in an **endless loop** because a callback depended on the snackbar object, which changed whenever a snackbar showed, which re-ran "sync after unlock". Keep such objects in a `useRef` and make long-lived callbacks stable.
- **Gated route trees keep component instances.** When `App.tsx` swaps route trees by state (empty / locked / unlocked) and the same path renders the same component in both, React keeps the instance and its state. Restoring on Welcome hung on "Unlocking…" because of this. Capture the mode a page started in (`useState(() => …)`) and move on yourself; don't rely on a remount.
- **A state switch can redirect before your `navigate()` runs.** Storing a vault switched the app to "locked", whose catch-all redirected to Unlock before the page could open Recover. Pass the intent through the provider (a "handoff" the target route reads), not through a navigate after an `await`.
- **One-shot async work in effects** (an OAuth code exchange) must be memoised in a module-level promise: React StrictMode runs effects twice in development.
- **Serialise all writes** of the single encrypted file through one queue (`serial()`), including sync merges, so an edit during a sync is never lost.
- Don't name non-hook functions `useSomething` (lint and readers treat them as hooks).
- Prefer one big `toArray()` and in-memory filtering for a few thousand rows; it is fast and simpler than index gymnastics.
- Dependencies: `npm audit --omit=dev` must be clean. Dev-only findings (Vite's esbuild dev server) don't reach the built app; explain rather than force-upgrade.

## 9. Backup, restore and import

Use `starter/src/backup/` and keep this behaviour:

**Export**
- Basic pattern: one JSON file containing every table, plus `app`, `schemaVersion`, `exportedAt` and settings; rows sorted for stable diffs. Encrypted variant: the backup **is the encrypted vault file**, byte for byte the same format as in IndexedDB and Dropbox; it opens with the master password or recovery key **that were current when it was saved** (say so in the UI).
- `lastBackupAt` is device state and is *not* in the file.
- Share with `navigator.share({ files })` on touch devices so the user can pick Drive, Dropbox, Files, etc.; download on the laptop and whenever sharing isn't available. **Chrome on Android refuses `.json` files**, so name it **`<app>-backup-YYYY-MM-DD.json.txt` with `text/plain`** (content is plain JSON).
- Set `lastBackupAt` **only** when sharing or downloading completed, **not** when the share sheet was cancelled (`AbortError`).
- Home and Settings show the backup status with the **same function** (today / N days ago / overdue after the reminder setting / never), so the screens never disagree.

**Restore**
- File picker with **`accept=".json,.txt"`** (the Android picker reaches the cloud drives). Strip a UTF-8 BOM before `JSON.parse`.
- Parse, then validate with Zod, including **referential integrity** and duplicate ids. Reject an unknown or newer version with a clear message ("made by a newer version of <App>. Update <App> first."), and name the picked file in every error.
- Show what the file contains and **what will change** (counts, last change dates); ask to confirm with a red "Replace all …". If nothing would change, say "Nothing to restore" and offer **Done** instead.
- **Save a recovery copy of the current data first** (`<app>-before-restore-YYYY-MM-DD.json.txt`, as a download), then replace **in one transaction / one write** (all or nothing).
- **Synced data (variant): restore = "make the data equal to the backup" as one ordinary change**, not "replace the database": every record that differs gets a fresh `updatedAt`, every record not in the backup a fresh tombstone. It then wins the merge on every other device and syncs without prompts; keys and the cloud connection stay. (PassMan first planned a new vault id with every device re-entering a password; this is simpler and safer.)
- On a fresh device (Welcome), the backup becomes the device's data (variant: opened with its password, or with its recovery key followed by a new master password).

**CSV export** (optional, basic pattern only, for Excel): one file per table, UTF-8 **with BOM**, `;` separator, decimal-comma amounts, ISO dates, `true/false`, quoted where needed; add human-readable name columns next to foreign-key ids. **Never an unencrypted export in the encrypted variant.**

**Legacy data**: migrate with a one-off Node script in `tools/` that reads the old export (check the encoding, e.g. Windows-1252), applies documented decisions for every anomaly, validates with **the app's own Zod schema**, prints a report and writes a normal backup file. The user restores it with the normal restore.

**In-app import** (exception, PassMan): when imported data must go straight into encrypted storage, import in the app instead: an RFC 4180 CSV parser (BOM, CRLF, quotes, line breaks in quotes), columns found **by header name**, a summary (new / possible duplicates / skipped, with reasons), a **duplicates review** (same site + same username, against the stored data and within the file; Keep existing · Use imported · Keep both; identical ones pre-set to Keep existing), one write at the end, the file contents in memory only, and a prominent **"Delete the file now"** reminder. Size limit (5 MB) and a clear "doesn't look like a … export" error.

## 10. Testing and verification

- Unit tests for every `domain/`, `crypto/`, `sync/` and `backup/` module, including a file round trip, malformed files and edge dates (month ends, leap years). Crypto: a **published reference vector** for the KDF, tampering (header and payload) must fail, wrong password vs wrong recovery key, re-keying keeps the data key.
- **External services get an in-memory fake that behaves like the real one** (PassMan's `FakeDropbox`: revs, 409 on a stale rev, content hash, "another device uploads in between"). The spike results define its behaviour.
- **Browser tests in the sandbox** (Playwright + local Chrome against `vite preview`, scripts outside the repo): create a vault, import, sync between several browser profiles as several devices, intercept the cloud API and the OAuth authorize page with route handlers, check what is stored at rest (IndexedDB must hold ciphertext only), collect console errors. They found bugs that unit tests didn't (the sync loop, the route-instance trap, a broken "Forgot it?" path). When one fails, decide first whether the **test or the app** is wrong, and say which.
- Simulate the keyboard by shrinking the viewport (390 × 480) to check docked footers; check the laptop layout at 1280 × 800.
- Render each implemented screen at 390 × 844 and compare side by side with the design canvas before handing over.
- The user runs `npm run typecheck && npm test && npm run build` locally, then pushes.

## 11. Device checklist (give the user the relevant items)

- Install from Chrome; open in **airplane mode**; long-press the icon for the shortcut (label is the full action).
- Icon, name and system-bar colour correct (reinstall if they changed).
- Settings shows persistent storage granted and the new version and commit.
- After a deploy: the **Update available** dialog shows version, date, deployer and commit; **Later**, then close and reopen → still the old version; **Update now** → new version and "Updated to …" snackbar.
- Forms: the primary button docks right above the keyboard (also on Unlock); nothing hides behind the nav bar or the keyboard.
- Export backup opens the **share sheet** and the file arrives where chosen; restore from that file (`.json.txt`) and from a `.json`.
- Variant: unlock speed acceptable (Argon2 target 0.5–1 s on the phone); auto-lock after idle and in the background; copy + clipboard clearing; print of the recovery key fits one A4 page.
- Variant, sync: connect Dropbox in the **installed** app (the OAuth round trip leaves and re-enters the app); join from a second device; edit on both; airplane mode on one, edit, back online → syncs; a device with its own test vault gets the "Dropbox already has a vault" choice.
- Date pickers, long-press, keypad and bottom sheets behave; lists keep their place when going back.

## 12. Definition of done for a release

- Typecheck, tests and build pass on the user's machine; `npm audit --omit=dev` clean.
- Browser tests (where they exist) pass, with no unexpected console errors.
- Device checklist passed for anything device-related.
- Docs describe what is built; design briefs marked implemented (with deviations); decisions dated in SCOPE.
- `APP_VERSION` bumped; zip delivered with the list of files to delete.

---

## 13. Variant: multi-device, end-to-end encrypted, synced through Dropbox (PassMan)

Use this when the data is sensitive and/or must be on several devices. Everything above still applies; this section replaces the "plain tables + `useLiveQuery`" storage model.

### 13.1 Security model (write it in ARCHITECTURE first)
- **Protects against:** a lost or stolen device while locked; anyone with access to the cloud account or a backup file; something reading IndexedDB.
- **Does not protect against:** malware on an unlocked device; someone using it while unlocked; a malicious build from a compromised GitHub account or dependency (made unlikely and noticeable by §4 and §6, not impossible). Say this plainly.
- Nothing readable at rest: IndexedDB holds **only the encrypted file** plus device metadata; decrypted data lives **in memory** while unlocked; locking drops every reference (JS can't wipe strings: accepted limitation).

### 13.2 Keys and file format
- Random 256-bit **data key (DEK)** encrypts the payload with **AES-256-GCM** (fresh 96-bit IV every time, header fields as additional authenticated data).
- The DEK is **wrapped twice**: with **Argon2id(master password)** (hash-wasm, m = 64 MiB, t = 3, p = 1, in a **Web Worker**; parameters stored in the file so they can be raised later; passwords **NFC-normalised** so Android and Windows derive the same key) and with **HKDF-SHA256(recovery key)** (160 random bits shown as 32 Crockford Base32 characters in 8 groups of 4; typing ignores case, spaces and dashes, `O→0`, `I/L→1`). Changing the password or recovery key only re-wraps the DEK (new **keyset id**).
- Normal use unwraps the DEK as a **non-extractable** `CryptoKey`. Small secrets (the cloud refresh token) are encrypted with the DEK too, with their own AAD purpose string.
- One file format for IndexedDB, the cloud and backups: `{ format, version, vaultId, keyset, payload }`, header validated with Zod before any decryption; a newer version gives a clear message and changes nothing.
- Master password ≥ 12 characters (suggest a passphrase). Losing both password and recovery key = data lost: say so at setup, show the recovery key once with **Print** and **Copy**, confirm by typing its last group.
- **Auto-lock** after idle (default 5 min) and after time in the background (default 1 min), decided from timestamps (timers are throttled in the background); "Lock now" always one tap away; reloading always starts locked.

### 13.3 Dropbox (the only cloud that passed the spike)
- App Console: **Scoped access + App folder** (the app sees only `Apps/<App>/`), scopes `files.content.read`, `files.content.write`, `files.metadata.read`, `account_info.read`; redirect URIs = the Pages base URL **with trailing slash** plus `http://localhost:4173/<repo>/` for local tests; keep status **Development** (only the owner can connect).
- The **App key is public** (in the code, in the repo); PKCE needs no app secret, and Dropbox only redirects to registered URIs. Never put the App secret anywhere.
- Calls (plain `fetch`, `cache: 'no-store'`): `files/get_metadata` (409 `path/not_found` = no file yet), `files/download` (metadata in the readable `Dropbox-API-Result` header; **check `content_hash`** = SHA-256 over the SHA-256 of each 4 MiB block), `files/upload` with `mode: add` or `update(rev)` and `strict_conflict` (409 `path/conflict` = someone uploaded first), `users/get_current_account`, `auth/token/revoke`. `Dropbox-API-Arg` must be ASCII (escape as `\uXXXX`).
- Tokens: access token (4 h) in memory only, refreshed a minute before expiry or once after a 401, with **one shared refresh promise** for concurrent callers; refresh token **encrypted with the DEK** in `meta`. `invalid_grant` / repeated 401 = "Dropbox rejected the sign-in" → Reconnect.

### 13.4 OAuth round trip in a HashRouter PWA
- PKCE (`S256`) with `token_access_type=offline`; verifier, state and the route to return to in **`localStorage`** (an installed app may come back in a new window), max. 30 min.
- Dropbox returns to the **base URL with `?code&state`** (no hash). In `main.tsx`, **before the router starts**, take them out of the address with `history.replaceState` and restore the saved hash route.
- The page reloads, so the app comes back **locked**: exchange the code right away (it needs no vault key), keep the tokens **in memory until unlock**, then encrypt and store the refresh token. Memoise the exchange (StrictMode).
- Verified on Android: the installed PWA leaves for Dropbox and comes back into the app.

### 13.5 Sync engine
- One sync at a time per window; **only while unlocked**. Triggers: unlock, 1.5 s after a change, **Sync now**, back to the foreground (max. every 30 s), back online, every 5 minutes.
- Loop: `get_metadata` → none: upload `add` · same rev as last synced and no local changes: done · same rev with local changes: upload `update(rev)` · other rev: download, verify hash, check **vault id** and keyset, **merge per record** (later `updatedAt` wins, tombstones included, ties broken deterministically by canonical JSON), store the merge **inside the write queue**, upload `update(remote rev)` if the cloud lacks something. A 409 → start again, max. 3 rounds, then "Sync problem".
- **Local changes** = the stored file's version (`keysetId:payloadIv`, changes with every save) differs from the version recorded at the last sync. No separate dirty flag to forget.
- **Keyset:** the newer one wins (password or recovery key changed on another device; the DEK stays, so the open session continues).
- **Different vault id in the cloud** (another device's own vault): never merge or overwrite automatically. Ask: **Use the vault in the cloud** (enter its password; this device's data is replaced) or **Keep this device's vault** (replaces it on all devices, red); Cancel disconnects. The cloud vault's contents can't be counted without its key: show "Another vault" and its change date.
- Errors: offline → "Not synced yet" and sync when back online; network failure while online → 2 retries (2 s, 6 s) then "Sync problem · Try again"; rejected sign-in → "Reconnect". Data is never lost because the local file is always saved first.
- UI: a sync chip in the list header (Synced · Syncing… · Not synced yet · Sync problem → sheet with cause and one action · Not synced → Settings), a Settings card (connected / connecting / problem, Sync now, Disconnect with confirm), a second-device **join flow** from Welcome (connect → looking → vault found → master password, or "Forgot it?" → recovery key on the downloaded vault).
- **Create the real vault only after sync works**: vaults created separately on two devices never merge (different vault ids).

### 13.6 What PassMan deliberately left out
Autofill (impossible from a PWA: copy and paste only), biometric unlock (maybe later, via WebAuthn PRF), notes/cards/TOTP/attachments, password health reports, any unencrypted export, other cloud providers, a native shell (Tauri would be the route to signed releases).
