# Design brief: Import history from CSV

> Status: designed (2026-12-04) · [canvas](https://claude.ai/artifact/EKtkmDiomnX9TTaSCt5hLy) · **implemented in v0.5.0 (2026-12-04)**
>
> Implementation notes and deviations:
> - More error texts on step 1: "… is empty." and "… has no columns to import."
> - Skipped columns other than Total read "Skipped"; Total reads "Total · used as check". The Total check is off while Total is switched to Import.
> - With nothing new and nothing different, the primary reads "Nothing new to import" (disabled).
> - Done: "Imported N values" counts new and replaced values; the breakdown lists only parts that aren't zero.
> - v0.5.1: empty cells are imported as €0,00 (not outside an existing source's range); the summary adds a muted line "N empty cells imported as €0,00".

## Design system

> Use the established "Xpence night" design system: dark only, background `#1A1F2B` with the night-ridges gradient and mountain silhouettes behind tab screens; glass cards (`rgba(35,42,57,.72)`, 1 px `rgba(255,255,255,.06)` border, radius 20, blur); Inter for UI text, Space Grotesk tabular figures for numbers (hero 48 px bold); accent `#3D9BFF` with on-accent `#0B1A2E`; positive `#5FD4A0`, warn `#F2B34B`, danger `#FF8A90`; text `#E6EAF2` / `#B4BCCA` / muted `#9AA3B5`; pill chips 40–44 px, primary buttons 56 px full-width pills; bottom navigation with an accent pill on the active icon; bottom sheets with radius 24; snackbar with Undo. Portrait 390 × 844, touch targets ≥ 48 px, never colour alone. Reuse these styles; extend only where the screen needs something new.

**Bilanz differences from the block above:**
- **Devices: a Windows laptop (main, 1280 × 800) and an Android tablet (800 × 1280 portrait and 1280 × 800 landscape). No phone layout.** Draw the laptop first, then the tablet in portrait.
- From 900 px wide the navigation is the **88 px left rail** (tabs: Overview · Month-end · Graph · Settings); below that, the bottom bar.
- **Minimal hints:** one user who knows the app. No explanatory lead lines, tips or info notes. Only titles, labels, values, errors, and a warning right before something that can't be undone.
- Numbers: `€1.492,76`, `-€424,04` (dot thousands, decimal comma). Months: "November 2026" in titles, `11‑2026` in tight places. Changes always with sign and arrow: `▲ +€1.204,50` (positive) / `▼ −€310,00` (danger).

Reuse the styles of the PassMan canvases (form screens, notes, fact boxes, segmented control, undecided cards, sync chip) and of Xpence's amount card and keypad. Every screen must look like the same app.

## Purpose

Bring the user's balance history from his Excel sheet into Bilanz, once (and maybe again later to fill gaps). Entry point: Settings › **Import history from CSV**, route `#/settings/import`, form screens (back chevron, title "Import from CSV", pinned primary). The file is the user's own Excel export: one row per month, one column per source, a Total and a Delta column. Everything happens in memory; the result syncs to the other device. Mainly on the **laptop**; form screens keep the 560 px column.

## Content

**1 · Choose file** ("Step 1 of 3")

| Element | Required | Notes |
|---|---|---|
| Title "Import from CSV" | yes | No lead text |
| **Choose CSV file** | yes | Primary, pinned |
| Error note | when needed | "Bilanz couldn't read Bilanz.csv." · "Bilanz.csv has no month rows." · "Bilanz.csv has the same month twice (lines 14 and 15)." · "Bilanz.csv is larger than 5 MB." The same button picks another file |

**2 · Summary** ("Step 2 of 3")

| Element | Required | Notes |
|---|---|---|
| File line | yes | "Bilanz.csv · 83 months · 01‑2020 – 11‑2026" |
| Fact boxes | yes | **914 new values** (positive), **12 differ** (warn), **40 identical** (muted). Space Grotesk numbers |
| Columns list | yes | One row per CSV column: header label, what it becomes, and an **Import / Skip** segmented control. "becomes": "New source · 01‑2020 – open", "Account 1 (existing)", "Existing · range widened to 01‑2019", or for skipped "Total · used as check", "Delta prev Month". Total and Delta are pre-set to Skip |
| Total check | yes | Positive line "Total matches in all 83 months", or warn: "Total differs in 2 months" with the months and both figures (`03‑2021: sum €151.230,00 · Total €151.330,00`) |
| Skipped cells / rows | when any | Muted list: "Line 37 · PayPal: '#WERT!'", "Line 85: 'Summe' isn't a month" |
| Error | when needed | "Two columns have the same name: “Cash” and “cash”." (primary disabled) |
| Primary | yes | With differences: **Review 12 differences**. Without: **Import 914 values** |
| Secondary | yes | "Choose another file" text button |

**3 · Differences review** ("Step 3 of 3"), only values that differ from what's stored

| Element | Required | Notes |
|---|---|---|
| Progress | yes | "12 differences · 5 decided" + thin bar |
| Apply to all remaining | yes | Sets the choice on every undecided card (sheet or two buttons) |
| One card per difference | yes | Source label with colour dot, month "March 2021", **In Bilanz `€9.876,00`** vs **In the file `€9.976,00`**, segmented **Keep existing · Use imported**. Undecided = the PassMan undecided card (dashed outline, "Not decided yet"). Undecided first, order fixed while deciding |
| Pinned primary | yes | **Import 914 values** (disabled until all decided, label "3 left to decide") |

**4 · Done**

| Element | Required | Notes |
|---|---|---|
| Done hero | yes | "Imported 914 values" + breakdown "11 new sources · 3 values replaced · 9 kept" |
| Reminder | yes | Warn note "Delete Bilanz.csv now." (the file is unencrypted) |
| Primary | yes | **Go to Overview** |

## States to design

1. Choose file (default) and with an error.
2. Summary of a **first import** (empty vault): 11 new sources, Total and Delta skipped, Total matches.
3. Summary of a **second import** into existing data: 2 existing sources matched, 1 range widened, 12 differ, Total differs in 2 months, 1 skipped cell.
4. Differences review: 12 cards, 5 decided, one undecided at the top.
5. Done.
6. All at **laptop 1280 × 800** (form column centred); one screen at tablet portrait.

## Realistic sample data

Header of the user's file: `Stand am:;Account 1;Debit 1;Cash;PayPal;Coins;Pending reimbursement;Stock;Account 2;Real estate;Deposit;Foreign currency;Total;Delta prev Month`. Rows "31. Januar 2020" … "30. November 2026", amounts like `12.345,00 €`.

## Not wanted

- Column mapping beyond Import/Skip (no renaming, no merging columns), format settings (detected automatically).
- Explanations of the CSV format.
- Any export.

## Design decisions (from the canvas)

Canvas: [Bilanz – Import from CSV](https://claude.ai/artifact/EKtkmDiomnX9TTaSCt5hLy), designed 2026-12-04. Boards: 1a Choose file · 1b Choose file with error · 2 Summary, first import · 3 Summary, second import · 4 Differences review · 5 Done · 6 Tablet portrait (summary, second import). Summary and review boards are drawn tall to show the whole scroll. All boards mount one `Import` component (Tweaks: device, step, second import, errors).

**Out of scope:** the left rail is drawn only as context (Settings active). On the tablet the import is a full-screen form without the bottom bar, as the design system does for forms.

**Form frame**
- One 560 px column, centred. Header 56 px: back chevron (48 px, `aria-label="Back to Settings"`), "Import from CSV" (18/24, 600), step label right ("Step 2 of 3", 13/500 muted; none on Done).
- Pinned primary at the bottom of the column: 56 px accent pill on a fade (`rgba(26,31,43,0)` → `.9`), 16 px above, 24 px below. Disabled: `#283041` / `#6B7488`.

**1 · Choose file**
- A dashed box (200 px high, radius 20, 1.5 px dashed `#4A5468`) with a file icon and "No file chosen" (muted). No other text.
- Error: danger note under it (`#2A2430`, 1 px `#5A3038`, radius 14, icon + "Bilanz couldn't read Bilanz.csv."). The primary stays **Choose CSV file**.

**2 · Summary**
- File card (glass): file icon in a 40 px `#1F2D45` tile, "Bilanz.csv" (15/600), "83 months · 01‑2020 – 11‑2026" (Space Grotesk 13 muted).
- Three fact boxes in a row (radius 16): number Space Grotesk 28/700 over a 13/500 label: "914 new values" (positive on `#1D3A35`), "12 differ" (warn on `#3A3222`, muted on `#232A39` when 0), "40 identical" (muted on `#232A39`).
- "Columns" label, then one glass list: per CSV column a 60 px row with the header label (15/500), what it becomes (13, muted; existing matches in `#B4BCCA`) and a small **Import · Skip** segmented control (36 px). Selected Import = accent; selected Skip = `#4A5468` with light text, and the row's label turns muted. Total ("Total · used as check") and Delta ("Delta prev Month") start on Skip.
- Total check: positive note "Total matches in all 83 months", or warn note "Total differs in 2 months" followed by one line per month (`03‑2021: sum €151.230,00 · Total €151.330,00`).
- Skipped cells: muted "Skipped" with one line each (`Line 37 · PayPal: '#WERT!'`).
- "Choose another file" accent text button at the end of the content.
- Duplicate column names: danger note under the fact boxes; the primary is disabled.

**3 · Differences review**
- Progress "12 differences · 5 decided" (Space Grotesk 15/600) over a 4 px accent bar.
- "All remaining" label + two 40 px buttons **Keep existing** · **Use imported** (`#2A3242`).
- Cards (radius 20): colour dot + source (15/600) + month (muted); two value boxes "In Bilanz" / "In the file" (`#232A39`, Space Grotesk 18/600); a full-width segmented **Keep existing · Use imported** (44 px). The chosen value box gets a 2 px accent ring.
- Undecided cards: transparent with a 1.5 px dashed `#4A5468` outline and "Not decided yet" (12/600 muted) at the right of the header; undecided first.
- Pinned primary disabled with the count: "7 left to decide"; it becomes **Import 914 values** when all are decided.

**4 · Done**
- Glass hero, centred: green check circle (56 px), "Imported 914 values" (Space Grotesk 24/700), breakdown (15, `#B4BCCA`) "8 new sources · 3 values replaced · 9 kept" (matches the second-import sample; the brief's "11 new sources" applies to a first import).
- Warn note "Delete Bilanz.csv now." (15/600).
- Primary **Go to Overview**.
