# Bilanz: scope

Bilanz records the **month-end balance of every account, cash box and other source of money**, shows the total and the change compared with the previous month, and draws the history with a simple forecast. It is a **local-first PWA** for one user on a **Windows laptop** (main device) and an **Android tablet**, end-to-end encrypted and synced through the user's own Dropbox (playbook §13, built from PassMan's code).

Status: **approved** (2026-12-03). Behaviour described here is binding. Anything not listed is out of scope.

## 1. Goals

1. **Enter a month in a few minutes.** One screen lists every active source with last month's value next to it; type a value (with `+ − × ÷`), or take last month's value with one tap.
2. **See where I stand.** A table of totals per month, optionally with every source, and the change against the previous month.
3. **See the trend.** A graph over a chosen period, for the total or chosen sources, with a linear forecast.
4. **Know who changed what.** Every record keeps when it was created and last changed, and on which device.

## 2. Hard constraints

- All data stays on the devices. IndexedDB holds **only the encrypted vault file** and device metadata; decrypted data lives in memory while unlocked.
- Synced as one encrypted file through the user's Dropbox, using **the existing PassMan Dropbox app** (same App key, same App folder). Bilanz's file has its own name, `bilanz.vault`, and Bilanz never reads or writes any other file there.
- Backups are the same encrypted file. **No unencrypted export.**
- Code on GitHub Pages (`dmkb-7005/bilanz`). No personal data in the repo.
- Currency: **€ only**. Money is stored as integer cents and shown as `€1.492,76` / `-€424,04`.
- UI copy in English. Dark theme, shared design system ("Xpence night"), standard blue accent.

## 3. Words used in the app

| Word | Meaning |
|---|---|
| **Source** | Anything with a balance: a bank account, cash, a savings plan, a loan. It has a unique label set by the user (e.g. "ING Giro", "Cash", "Car loan"). No types or groups. |
| **Month** | A calendar month, `YYYY-MM`. The value entered for a month is the source's **balance at the end of that month**. |
| **Balance** | One value: one source in one month. Can be negative (loans, credit cards) or zero. "No value" is different from zero. |
| **Active** | A source is active in the months from its **first month** to its **last month** (empty = still open). |
| **Complete** | A month is complete when every source active in it has a balance. |

## 4. Navigation

Four tabs, as a **left rail** on the laptop and on a landscape tablet (≥ 900 px), as a bottom bar below that:

**Overview** (opens first) · **Month-end** · **Graph** · **Settings**

"Month-end" is the monthly data entry (screen title "Month-end · November 2026"). App shortcut (long-press the icon): **Enter month-end balances** → `./#/month-end`.

The screens before unlocking (Welcome, Create, Join from Dropbox, Unlock, Recover) are PassMan's, renamed; they have no navigation.

## 5. Screens

| Screen | Route |
|---|---|
| Welcome / Create / Join from Dropbox / Restore on Welcome | `#/welcome`, `#/welcome/create`, `#/welcome/dropbox`, `#/welcome/restore` |
| Unlock / Recover | `#/unlock`, `#/recover` |
| Overview (tab) | `#/` |
| Month-end (tab) | `#/month-end`, `#/month-end/:month` |
| Graph (tab) | `#/graph` |
| Settings (tab) | `#/settings` |
| Sources | `#/settings/sources`, `#/settings/sources/new`, `#/settings/sources/:id` |
| Import CSV | `#/settings/import` |
| Change password / New recovery key / Restore backup | as in PassMan, under `#/settings/…` |

### 5.1 Overview (`#/`)
- **Hero:** total of the latest month that has any value, its change against the previous month (`▲ +€1.204,50` green / `▼ −€310,00` red, always with the sign and arrow), and the change over 12 months. If that month is incomplete: an amber **Incomplete · 2 missing** badge that links to Month-end for that month.
- **Table**, newest month first, all months from the first recorded one:
  - **Totals** view: Month · Total · Change vs previous month (€ and %).
  - **All sources** view (toggle, remembered per device): the above plus one column per source (in the user's order) with the value and, under it, its change. A cell of a source not active in that month is blank; a missing value shows "—" in amber.
  - A month with a note shows a note icon (hover/tap shows the note).
  - Hover/tap on a value shows its audit line: "Entered 03‑12‑2026 · Laptop" / "Changed … · Tablet" / "Carried over" / "Imported".
  - Clicking a month opens **Month-end** for that month.
- On the laptop the table uses the **full width** (horizontal scroll with a sticky Month column and sticky header when there are many sources).
- Empty state (no sources yet): "Add your first source" → Sources, and "Import history from CSV" → Import.

### 5.2 Month-end (`#/month-end`, `#/month-end/:month`)
- Opens on the **previous calendar month** (on 3 Dec 2026: November 2026), since balances are month-end values. A month switcher (‹ November 2026 ›, plus a month picker) goes to any month from the earliest source's first month up to the **current** month; future months can't be chosen.
- Header line: "12 of 14 entered" and the month's running total (incomplete total shown with the badge as on Overview).
- **One row per source active in that month**, in the user's order: label, the previous month's value (muted), this month's value, and its change against the previous month.
  - Selecting a row opens the **Xpence keypad** (`÷ × − +`, decimal comma, hold backspace to clear) with the amount card showing the expression and its result. On the laptop the hardware keyboard types into it too (digits, `,` and `.`, `+ - * /`, Backspace, Enter, Esc).
  - **Enter / Done** saves the value and moves to the next source without a value.
  - **Same as last month** (per row, only when the previous month has a value) copies that value in one tap.
  - Each value is **saved immediately** (no Save button for the whole month) and synced 1.5 s later. Clearing a value removes it, with **Undo**.
  - The expression is kept: reopening the value shows `1.200 + 350,50 − 49,99` again.
- **Note for the month** (optional, multi-line, max 1 000 characters) at the bottom, saved when leaving the field.
- Sources not active in the month aren't listed. If there are no active sources: "No sources active in November 2026" with a link to Sources.

### 5.3 Graph (`#/graph`)
- Full screen width on the laptop.
- **Series:** Total, and/or any sources (multi-select chips in each source's colour). Default: Total.
- **Period:** 1 year · 3 years · 5 years · All · Custom (from/to month). Default: 3 years.
- Line chart (hand-written SVG): months on the x axis, € on the y axis (zero line marked if the range crosses zero). Hover/tap shows a crosshair with every shown series' value for that month.
- **Gaps are gaps:** a missing value isn't interpolated. The **Total** line uses complete months only; incomplete months are skipped.
- **Forecast** (toggle, off by default): a linear trend (least squares) over the **last N months** with a value (N = 6 · 12 · 24 · 36, default 12), drawn dashed from the last recorded month for **H months** ahead (6 · 12 · 24 · 60, default 12). Next to the legend: the slope ("+€312/month") and the projected value at the end ("Nov 2027 ≈ €48.300"). Needs at least 3 months with values, otherwise "Not enough data for a forecast".
- Selections are remembered per device.

### 5.4 Settings (`#/settings`)
Cards, in this order:
1. **Dropbox**: connected account, status, **Sync now**, **Disconnect** (with confirmation), as in PassMan.
2. **Sources** → Sources screen (count of active / closed).
3. **Import history from CSV** → Import.
4. **Backup**: last backup, **Export backup** (encrypted file), **Restore backup**, reminder (7 · 14 · 30 · 90 days · never, default 30).
5. **Security**: auto-lock after idle / in the background, **Lock now**, **Change master password**, **New recovery key**.
6. **This device**: device name (used in the audit lines), persistent-storage status with a request button.
7. **App**: version, build commit and deploy date, **Check for updates**.

### 5.5 Sources (`#/settings/sources`)
- List in the user's order, with active range ("since 03‑2019", "03‑2019 – 08‑2024 · closed") and colour. Reorder with drag (laptop) or up/down buttons.
- **Add / edit**: label (required, unique ignoring case and accents, max 60 characters), colour (highlight palette, default the next unused one), **first month** (required, default the current month), **last month** (empty = open), optional note.
- **Close** = set a last month. A closed source disappears from Month-end for later months but keeps its history in Overview and Graph.
- The active range can't exclude months that already have values ("3 values outside this range: 2019‑01 … 2019‑03"). Delete the values first, or widen the range.
- **Delete** only while the source has no values, with Undo. Otherwise only closing is possible.

### 5.6 Import history from CSV (`#/settings/import`)
- **Wide format:** one row per month, the first column the month, one column per source with the source label in the header row.
- Read in the app, in memory only (max 5 MB); never stored. The user's Excel export works **as saved, without editing** (see DATA-MODEL §7 for the exact rules):
  - encoding UTF‑8 (with or without BOM) or Windows‑1252 (Excel's default; its `€` is byte `0x80`), separator `;` (also `,` or tab), CRLF or LF;
  - month column: German dates as Excel writes them (`31. Januar 2020`, `29. Februar 2020`), also `31.01.2020`, `Januar 2020`, `01/2020`, `2020-01`, English month names. Only month and year count, the day is ignored;
  - amounts in German format with or without `€`: `12.345,00 €`, `-1.234,50`, `0,00 €`. An empty cell is imported as €0,00 (except outside an existing source's active range); the summary says how many cells were filled.
- **Columns:** every column after the month becomes a source, except columns the user switches to **Skip** in the summary. Columns named `Total`, `Gesamt`, `Summe` or starting with `Delta` are set to Skip automatically. A skipped **Total** column is used as a **check**: rows where the imported values don't add up to it are listed (warning, not a blocker).
- **Summary:** months found (first–last), columns matched to existing sources (by label, ignoring case and accents), new columns (become new sources, first/last month from their first/last value), skipped columns, values new / identical / different, Total check result, cells and rows skipped with the reason (row number and column).
- **Differences review** (only values that differ from what's stored): Keep existing · Use imported, per value or "Apply to all remaining", in the playbook's long-review-list pattern.
- **Import** writes everything in one save (one sync). Imported balances are marked "Imported". Reminder afterwards: "Delete the CSV file now".

## 6. Audit

Every source, balance and month note records **created at / on which device** and **last changed at / on which device**. Deletions keep the time and device of the deletion. Each device has a name, set when the vault is created or joined on it (default "Windows laptop" / "Android tablet", from the platform), changeable in Settings and synced so all devices show the same names. There is **no change history**: only the latest state is kept.

## 7. PWA behaviour

Installable, fully offline after the first load, `orientation: any`. **Approved-build gate** (as in PassMan): the approved build keeps running until **Update now**; the dialog shows version, deploy date, deployer and commit. Auto-lock (defaults 5 min idle, 1 min in the background). Reloading starts locked.

## 8. Out of scope

- A phone layout (the app works at phone width but isn't designed for it).
- Account types or groups, subtotals, currencies other than €.
- Transactions, budgets, categories, any per-transaction data.
- Change history of values.
- Any unencrypted export (CSV, Excel, PDF), printing reports.
- Other forecast methods (average change, growth rates): maybe later.
- A chart library (hand-written SVG first; revisit after use).
- Biometric unlock, other cloud providers.

## 9. Open points

- None. (Resolved 2026-12-03: tab name "Month-end"; CSV format from the user's sample.)

## 10. Status

- **v0.1.0 (scaffold, phase 1):** built from PassMan's code. Welcome, Create, Join from Dropbox, Unlock, Recover, Restore, Change password, New recovery key, Settings (Dropbox, backup, security, storage, version) work as in PassMan. The vault holds the Bilanz payload (sources, balances, month notes, devices); each device lists itself on first unlock. Overview, Month-end and Graph are placeholders (Overview shows record counts and devices). Laptop rail, full width for Overview and Graph from 900 px. Placeholder icons from the playbook starter.
- **v0.1.1:** Done screen no longer offers a Chrome import; explanatory hints removed throughout (see Decisions).
- **v0.2.0 (phase 2, logic only):** all calculations and editing rules as pure, tested functions (`domain/`): keypad and money (from Xpence) with laptop keys, audit fields, sources, Month-end edits, month table with totals and changes, forecast, chart axes, CSV import (checked with the user's sample: 11 sources, 22 values, Total matches), repair after sync. The vault offers them as actions. No new screens yet.
- **v0.3.0:** Sources screens (list with range and value count, ↑/↓ order, add/edit with colour, first/last month ("Open"), note, delete only without values with Undo) and Settings rows **Sources** and **This device › Device name**, built without a canvas. Design briefs 01–04 written.
- **v0.4.0:** Overview as designed (design 01): hero with total, change and 12-month change, Totals / All sources table with sticky columns, incomplete months, notes and audit tooltips; full width on laptop and tablet.
- **v0.5.0:** Month-end (keypad beside the list on the laptop with keyboard entry, docked on the tablet; carry-over, clear with Undo, month note, complete card), Graph (series chips and sheet, periods incl. Custom, linear forecast, SVG chart with crosshair, legend), Import from CSV (summary with Import/Skip per column and Total check, differences review, done) as designed (designs 02–04). All SCOPE screens now exist.
- Also in v0.5.0: Settings › Backup › **Backup reminder** (7 · 14 · 30 · 90 days · Never).
- **v0.5.1:** Overview table in the light tone; CSV import fills empty cells with €0,00.
- 2026-12-04: the Bilanz icon (`public/icons/`), made by the user.
- 2026-12-05: device checks (phase 5, `docs/DEVICE-CHECKS.md`) passed on the laptop and the tablet with v0.5.1; no issues.
- **v1.0.0 (2026-12-05):** cleanup (unused starter/PassMan leftovers removed), docs brought up to date. Everything in this SCOPE is built.

## 11. Decisions

- 2026-12-03: SCOPE, ARCHITECTURE and DATA-MODEL approved by the user without remarks.
- 2026-12-03: answers to the first questions: encrypted variant reusing PassMan; laptop + Android tablet only; approved-build gate; € only; free sources with unique labels, no types; source lifecycle (first/last month); missing values make a month incomplete; optional note per month; Xpence keypad, carry-over per source only; audit attributes without history; full-width Overview and Graph on the laptop; linear trend forecast over the last N months; hand-written SVG chart; Overview opens first; wide CSV import; reuse PassMan's Dropbox app with a separate file name.
- 2026-12-03: the monthly entry tab is called **Month-end** (replaces the proposed "Record"); shortcut "Enter month-end balances", route `#/month-end`.
- 2026-12-03: CSV import follows the user's Excel export (`BilanzSample.csv`): Windows‑1252, `;`, German long dates in the first column, German amounts with `€`, `Total` and `Delta prev Month` columns skipped, `Total` used as a check. The file needs no editing before import.
- 2026-12-05: v1.0.0 released.
- 2026-12-04: The Bilanz icon (night ridges, blue trend line, white dot, dotted green forecast), made by the user; replaces the starter placeholder.
- 2026-12-04: CSV import: an empty cell is a balance of **€0,00** (replaces "empty = no value"); not outside an existing source's active range.
- 2026-12-04: Overview table in the lighter "light" tone (design 01, Table tone).
- 2026-12-03: **Minimal hints.** One user who knows the app: no explanatory leads, tips or info notes. Only titles, labels, values, errors, and warnings before something that can't be undone (replacing a vault, a new recovery key, "shown only now"). Applies to all future screens and design briefs (replaces the PassMan copy style).
