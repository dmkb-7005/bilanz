# Design brief: Overview

> Status: designed (2026-12-04) · [canvas](https://claude.ai/artifact/AbrDgXVfkdjkkXhTxzBXc5) · **implemented in v0.4.0 (2026-12-04)**
>
> **Changed after implementation (2026-12-04):** the table card uses the lighter "light" tone (see "Table tone" under Design decisions). **Implemented in v0.5.1.**
>
> Implementation notes and deviations:
> - Sync chip: the existing one from PassMan (30 px, "Synced" / "Not synced" …), not redrawn at 36 px.
> - Empty state: with sources but no values yet, the card says "No values yet" with **Enter month-end balances** (and the import button).
> - A change of exactly €0 shows `±€0,00` in muted, without an arrow.
> - Hero "≈" whenever this or the previous month is incomplete (the change compares two months); the amber badge only when the latest month itself is incomplete.
> - All sources: the Month cell is the link to Month-end (the row itself holds the hover cells). Audit tooltip on hover (laptop) or a 0.5 s long-press (tablet); the note icon shows its note on hover or tap.
> - The table remembers its scroll position while the app runs (switching the view keeps the vertical position).

## Design system

> Use the established "Xpence night" design system: dark only, background `#1A1F2B` with the night-ridges gradient and mountain silhouettes behind tab screens; glass cards (`rgba(35,42,57,.72)`, 1 px `rgba(255,255,255,.06)` border, radius 20, blur); Inter for UI text, Space Grotesk tabular figures for numbers (hero 48 px bold); accent `#3D9BFF` with on-accent `#0B1A2E`; positive `#5FD4A0`, warn `#F2B34B`, danger `#FF8A90`; text `#E6EAF2` / `#B4BCCA` / muted `#9AA3B5`; pill chips 40–44 px, primary buttons 56 px full-width pills; bottom navigation with an accent pill on the active icon; bottom sheets with radius 24; snackbar with Undo. Portrait 390 × 844, touch targets ≥ 48 px, never colour alone. Reuse these styles; extend only where the screen needs something new.

**Bilanz differences from the block above:**
- **Devices: a Windows laptop (main, 1280 × 800) and an Android tablet (800 × 1280 portrait and 1280 × 800 landscape). No phone layout.** Draw the laptop first, then the tablet in portrait.
- From 900 px wide the navigation is the **88 px left rail** (tabs: Overview · Month-end · Graph · Settings); below that, the bottom bar.
- **Minimal hints:** one user who knows the app. No explanatory lead lines, tips or info notes. Only titles, labels, values, errors, and a warning right before something that can't be undone.
- Numbers: `€1.492,76`, `-€424,04` (dot thousands, decimal comma). Months: "November 2026" in titles, `11‑2026` in tight places. Changes always with sign and arrow: `▲ +€1.204,50` (positive) / `▼ −€310,00` (danger).

Reuse the styles of the PassMan canvases (form screens, notes, fact boxes, segmented control, undecided cards, sync chip) and of Xpence's amount card and keypad. Every screen must look like the same app.

## Purpose

The screen Bilanz opens on (tab **Overview**, route `#/`). The user looks at it right after entering a month-end, and now and then to see how things developed. It answers: what's the total now, how much did it change against last month and over a year, and how did each source move. Used mainly on the **laptop**, where the table uses the **full screen width** (no 560 px column).

## Content

**Header** (tab header): title "Overview", sync chip (as PassMan), lock button.

**Hero** (top, full width on the laptop)

| Element | Required | Notes |
|---|---|---|
| Month label | yes | "November 2026" = the latest month with any value. It's a link to Month-end for that month |
| Total | yes | Hero figure, `€184.210,45` |
| Change vs previous month | yes | `▲ +€1.327,50 · +0,7 %` positive / `▼ −€310,00 · −0,2 %` danger |
| Change over 12 months | yes | Smaller: `12 months ▲ +€14.880,10` |
| Incomplete badge | when needed | Amber badge "Incomplete · 2 missing" next to the month; links to Month-end for that month. The total and changes still show |

**View switch**: segmented control **Totals · All sources** (remembered per device), right-aligned above the table.

**Table** (one glass card, newest month first, every month from the first recorded one, scrolls vertically; sticky header row)

| Column | Required | Notes |
|---|---|---|
| Month | yes | `11‑2026` (or "Nov 2026"), sticky left in "All sources" |
| Total | yes | Space Grotesk, right-aligned |
| Change | yes | € and % with sign and arrow, coloured. "—" (muted) when the previous month has no value |
| Note icon | when present | Small icon after the month; hover (laptop) / tap (tablet) shows the note text |
| Incomplete marker | when needed | Amber "2 missing" under or next to the total; the change of an incomplete month is muted/italic or has a "≈" |
| Per source (All sources only) | yes | One column per source in the user's order, header = label with its colour dot. Cell = value, small change below (`+€120,00` / `−€35,10`). Blank when the source isn't active that month; amber "—" when it is active but has no value. Many sources (11–15): horizontal scroll with Month and Total columns sticky |
| Month with no values | yes | A slim row "No values" (a gap in the history) |

- Hover on a value (laptop) / long-press (tablet) shows its audit line in a small tooltip: "Entered 03‑12‑2026 · Windows laptop", "Changed 04‑12‑2026 · Android tablet", "Carried over · …", "Imported · …".
- Clicking a month row opens **Month-end** for that month.

## Interactions

- Totals ⇄ All sources: instant, no reload; scroll position kept.
- Month click → `#/month-end/2026-11`. Hero month and Incomplete badge → the same.
- No editing on this screen.

## States to design

1. **Laptop 1280 × 800, Totals view**, ~6 years of data (Jan 2020 – Nov 2026), latest month complete.
2. **Laptop, All sources view**, 11 sources (horizontal scroll), with one closed source (blank cells after 08‑2024), one missing value in Oct 2026, one month note, one audit tooltip open.
3. **Latest month incomplete** (hero with the amber badge; table row marked).
4. **Tablet portrait 800 × 1280**, Totals view (bottom bar).
5. **Empty** (no sources yet): two actions, **Add sources** (→ Settings › Sources) and **Import history from CSV** (→ Import). No explanation text.

## Realistic sample data

"Today" is 4 December 2026; the latest month with values is November 2026.

Sources in order (label · colour): Account 1 · `#3D9BFF`, Debit 1 · `#4FB3BF`, Cash · `#A8C66C`, PayPal · `#8A8CF2`, Coins · `#E6C860`, Pending reimbursement · `#F08A5D`, Stock · `#B07FE0`, Account 2 · `#4FBF92`, Real estate · `#C9A27E`, Deposit · `#DD86CF`, Foreign currency · `#9AA3B5`, Old savings (closed 08‑2024) · `#D9606A`.

| Month | Total | Change |
|---|---|---|
| 11‑2026 | €184.210,45 | ▲ +€1.327,50 · +0,7 % |
| 10‑2026 | €182.882,95 (Incomplete · 1 missing: PayPal) | ▼ −€433,00 · −0,2 % |
| 09‑2026 | €183.315,95 | ▲ +€2.410,80 · +1,3 % |
| 08‑2026 | €180.905,15 | ▲ +€640,15 · +0,4 % |
| 11‑2025 | €169.330,35 | (12 months: ▲ +€14.880,10) |
| 02‑2020 | €139.857,00 | ▲ +€1.683,00 · +1,2 % |
| 01‑2020 | €138.174,00 | — |

November 2026 per source: Account 1 €14.526,00 (+€312,40), Debit 1 €0,00, Cash €789,00 (−€40,00), PayPal €156,00, Coins €12,00, Pending reimbursement €0,00, Stock €104.880,45 (+€932,10), Account 2 €3.265,00, Real estate €9.876,00, Deposit €12.345,00, Foreign currency €38.361,00. Note on 06‑2026: "Bonus paid".

## Not wanted

- Charts or sparklines on this screen (the Graph tab has them).
- Filters, search, editing, exports.
- Explanatory text ("This table shows…").

## Design decisions (from the canvas)

Canvas: [Bilanz – Overview](https://claude.ai/artifact/AbrDgXVfkdjkkXhTxzBXc5), designed 2026-12-04. Boards: 1 Laptop Totals · 2 Laptop All sources (audit tooltip) · 2b All sources scrolled right (closed source) · 3 Latest month incomplete · 4 Tablet portrait · 5 Empty, plus a comparison row of the table tones (soft · light). All boards mount one `Overview` component whose Tweaks switch device, view, states and table tone.

**Out of scope:** the left rail and the bottom bar are drawn only as context. They are already implemented and stay as they are.

**Layout**
- Content area: 24 px side padding, header 56 px, then hero card, view switch, table card. The table card fills the remaining height and scrolls inside itself. Laptop and tablet use the same order; no 560 px column.
- Background: night-ridges gradient (`#1F2D45` → `#1A1F2B`) with the three ridge silhouettes at the bottom, behind the glass cards.

**Header**
- "Overview" (22/28, 600) left; right: sync chip (36 px pill, `#2A3242`, green cloud-check icon + "Synced", 13/500 `#B4BCCA`) and a 48 px lock icon button (`aria-label="Lock"`).

**Hero card** (glass, radius 20, padding 18/24/20)
- Line 1: month label "November 2026" (15/600) with a muted chevron, a link to Month-end. When incomplete, an amber badge follows: 28 px pill, `#3A3222` / `#F2B34B`, warning icon + "Incomplete · 2 missing", also a link to Month-end.
- Total: Space Grotesk 48/56, 700, −1.5 px.
- Line 3: change pill (32 px, `#1D3A35` / `#5FD4A0`, Space Grotesk 15/600) `▲ +€1.327,50 · +0,7 %`; then "12 months" (14, muted) + `▲ +€14.880,10` (Space Grotesk 15/600, positive). A negative change uses danger on `#2A2430`.
- Incomplete latest month: the total and both changes are computed without the missing values and the changes get a "≈" prefix (`≈ ▲ +€1.159,50 · +0,6 %`, `12 months ≈ ▲ +€14.712,10`).

**View switch**
- Right-aligned, 14 px above the table: 44 px pill (`#232A39`, 1 px `#343D50`, 2 px inset) with two 38 px segments "Totals" · "All sources"; the selected one is filled accent with on-accent text (14/600), the other `#B4BCCA`.

**Table tone: light** (decided 2026-12-04, replaces the dark glass table, which had too much contrast)
- Only the table card changes; the hero card and the background stay as above. The card is solid (no glass).

| Token | Light (current) | Dark (before) |
|---|---|---|
| Card background | `#343D4F` | `rgba(35,42,57,.72)` |
| Card border | `rgba(255,255,255,.08)` | `rgba(255,255,255,.06)` |
| Header row | `#3C4659` | `rgba(42,50,66,.9)` |
| Header labels | `#BCC3D0` | `#9AA3B5` / `#B4BCCA` |
| Row dividers | `rgba(255,255,255,.07)` | `rgba(255,255,255,.06)` |
| Text (values, months) | `#DCE1EA` | `#E6EAF2` |
| Muted (no values, "—", note icon) | `#A9B1C1` | `#9AA3B5` |
| Pinned block (All sources) | `#394254`, right border `#46506A` | `#222937`, `#343D50` |
| Pinned / source header | `#414B5F` | `#2A3242` |

- Text contrast on the card is about 8.5:1 (was about 14:1); muted labels ≥ 4.7:1. Positive, danger and amber keep their colours.

**Totals table** (radius 20)
- Sticky header row 44 px, labels 13/500: Month · Total · Change · % (numbers right-aligned).
- Columns, laptop: `minmax(180px,1fr) 1.4fr 1.2fr 140px 32px`; tablet: `1fr 1.3fr 1.2fr 90px 24px`. The last column is a muted chevron: the whole row is a link to Month-end for that month.
- Rows: 48 px laptop, 56 px tablet, 1 px dividers. Month `11‑2026` in Space Grotesk 15/600; note icon (16 px, muted) after the month. Total Space Grotesk 15/600. Change 15/600 and % 14/500, both positive or danger with ▲/▼ and sign.
- Incomplete month: amber "1 missing" badge (24 px pill) left of the total; its change and % are muted italic with "≈". "—" (muted) when the previous month has no values.
- Month with no values: slim 36 px row, muted month and italic "No values".

**All sources table**
- Pinned block on the left, 310 px wide (right border and a soft shadow): Month (104 px) and Total (rest, right-aligned). The Total cell shows the change below the value (12/500, sign only, no arrow).
- Source columns 128 px each, in the user's order, scrolling horizontally under the pinned block; a 6 px scrollbar at the bottom of the card. Header: colour dot (8 px) + label (13/500, right-aligned, ellipsis for long labels such as "Pending reimb.").
- Rows 56 px. Cell: value (Space Grotesk 15/600) with the change below (12/500, positive/danger); no change line when the value didn't change. Blank when the source isn't active; amber "—" on a faint amber tint (`rgba(242,179,75,.06)`) when active but missing.
- Audit tooltip: `#2E3647`, radius 12, 13/18 text, shadow `0 8px 24px rgba(0,0,0,.45)`, just below the cell; the hovered cell gets a light accent tint (`rgba(61,155,255,.12)`).

**Empty state**
- Header as above, then one glass card (max 480 px, centred): title "No sources yet" (18/24, 600), primary pill "Add sources" (56 px, accent, plus icon) and secondary pill "Import history from CSV" (56 px, `#2A3242`, upload icon). No other text.

**Sample data note**
- Per-source values before October 2026 on the canvas are illustrative (they add up to the brief's totals, with Stock taking the rest).
