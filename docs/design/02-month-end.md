# Design brief: Month-end

> Status: designed (2026-12-04) · [canvas](https://claude.ai/artifact/KtCsp6gYDaQJvagMv5uUGB) · **implemented in v0.5.0 (2026-12-04)**
>
> Implementation notes and deviations:
> - Laptop: opens with the first source without a value selected, so typing can start at once.
> - ↑/↓ move to the previous/next source; a changed value is saved first (an invalid calculation keeps the row selected). Clicking another row also saves first; Esc and ✕ discard.
> - Done on an emptied value doesn't delete it; **Clear value** does (with Undo).
> - The amount card shows the result as Xpence does while typing (`€789`, `€104.880,45`); the list shows the full format.
> - Month picker: the browser's own month picker (Chrome on Windows and Android).
> - The month bar's change pill shows € only; the "complete" card shows € and %. Both get "≈" when the previous month is incomplete.

## Design system

> Use the established "Xpence night" design system: dark only, background `#1A1F2B` with the night-ridges gradient and mountain silhouettes behind tab screens; glass cards (`rgba(35,42,57,.72)`, 1 px `rgba(255,255,255,.06)` border, radius 20, blur); Inter for UI text, Space Grotesk tabular figures for numbers (hero 48 px bold); accent `#3D9BFF` with on-accent `#0B1A2E`; positive `#5FD4A0`, warn `#F2B34B`, danger `#FF8A90`; text `#E6EAF2` / `#B4BCCA` / muted `#9AA3B5`; pill chips 40–44 px, primary buttons 56 px full-width pills; bottom navigation with an accent pill on the active icon; bottom sheets with radius 24; snackbar with Undo. Portrait 390 × 844, touch targets ≥ 48 px, never colour alone. Reuse these styles; extend only where the screen needs something new.

**Bilanz differences from the block above:**
- **Devices: a Windows laptop (main, 1280 × 800) and an Android tablet (800 × 1280 portrait and 1280 × 800 landscape). No phone layout.** Draw the laptop first, then the tablet in portrait.
- From 900 px wide the navigation is the **88 px left rail** (tabs: Overview · Month-end · Graph · Settings); below that, the bottom bar.
- **Minimal hints:** one user who knows the app. No explanatory lead lines, tips or info notes. Only titles, labels, values, errors, and a warning right before something that can't be undone.
- Numbers: `€1.492,76`, `-€424,04` (dot thousands, decimal comma). Months: "November 2026" in titles, `11‑2026` in tight places. Changes always with sign and arrow: `▲ +€1.204,50` (positive) / `▼ −€310,00` (danger).

Reuse the styles of the PassMan canvases (form screens, notes, fact boxes, segmented control, undecided cards, sync chip) and of Xpence's amount card and keypad. Every screen must look like the same app.

## Purpose

Where the user enters the month-end balances (tab **Month-end**, routes `#/month-end` and `#/month-end/2026-11`, app shortcut "Enter month-end balances"). Once a month, about 11–15 values in a row, mostly on the **laptop with the keyboard**, sometimes on the tablet with the on-screen keypad. It must be fast: select a source, type, Enter, next.

## Content

**Header**: title "Month-end", sync chip, lock.

**Month bar**

| Element | Required | Notes |
|---|---|---|
| Month switcher | yes | ‹ **November 2026** › . Opens on the previous calendar month. Clicking the month opens a month picker. › disabled at the current month (no future months); ‹ stops at the first source's first month |
| Progress | yes | "9 of 11 entered" |
| Running total | yes | Sum of the entered values and the change vs the previous month. While incomplete: amber "Incomplete · 2 missing" (state 1: `€184.054,45 · Incomplete · 2 missing`; complete: `€184.210,45 ▲ +€1.327,50`) |

**Source list** (one glass group, rows in the user's order, only sources active in that month)

| Element | Required | Notes |
|---|---|---|
| Colour dot + label | yes | |
| Previous month's value | yes | Muted, small: "Oct €14.213,60" |
| This month's value | yes | Space Grotesk, right. Empty: dashed placeholder "—" |
| Change vs previous month | when both exist | `+€312,40` / `−€40,00`, coloured, small |
| Origin mark | when not typed | Small muted icon or word for **Carried over** and **Imported** |
| Expression | when the value was calculated | Muted line under the value: `1.200 + 350,50 − 49,99` |
| **Same as last month** | when the previous month has a value | Compact button per row (icon + short label or "= Oct"), one tap sets the value |
| Selected row | yes | Accent outline/tint; this row's value is what the keypad edits |

**Keypad** (Xpence's amount card + keypad, unchanged in look)

- Amount card: the expression on the small line and the result big (`€1.500,51`), error state "Cannot divide by zero" / "Check the calculation".
- Keypad: `÷ × − +` column on the left, digits in phone order, decimal comma, backspace (hold to clear).
- **Done** (= Enter): saves and jumps to the **next source without a value**. **Clear value** (danger text button, with Undo snackbar).
- **Laptop:** the keypad panel sits **beside** the list (right column), always visible while a row is selected; typing on the hardware keyboard goes into it (digits, `,` `.`, `+ - * /`, Backspace, Enter, Esc). Keyboard focus moves with ↑/↓ between rows.
- **Tablet:** the keypad is a panel **docked at the bottom** of the screen (above the bottom bar), the list scrolls above it; tapping the selected row again or ✕ closes it.

**Month note** (below the list): a multi-line field "Note" (optional, max 1 000 characters), saved when leaving the field. No helper text.

## Interactions

- Click/tap a row → selects it and shows the keypad with its current value (calculation shown again if there was one).
- Enter / Done → save, select the next empty row; after the last one, the keypad closes and the progress reads "11 of 11 entered" with the total complete.
- Esc / ✕ → close without saving changes to that row.
- Same as last month → saves immediately (snackbar "Carried over" is not needed; the row updates).
- Clear value → snackbar "Value cleared · Undo".
- Each value is saved immediately (no Save button for the month).

## States to design

1. **Laptop 1280 × 800**, November 2026, 9 of 11 entered, row "Stock" selected with a calculation in the keypad (`104.880,45` typed as `98.765+6.115,45`), list on the left, keypad on the right.
2. **Laptop, all entered**: "11 of 11 entered", total complete, no row selected, keypad area empty or collapsed (design what it shows then).
3. **Tablet portrait 800 × 1280**, keypad docked at the bottom, row "Cash" selected.
4. **Keypad error**: "Cannot divide by zero".
5. **Month without active sources** (e.g. before the first source): "No sources active in March 2019" and a link to Sources.
6. **Month note** filled in ("Bonus paid in November").

## Realistic sample data

Same sources as the Overview brief. November 2026 (previous month October 2026):

| Source | Oct 2026 | Nov 2026 |
|---|---|---|
| Account 1 | €14.213,60 | €14.526,00 (typed) |
| Debit 1 | €0,00 | €0,00 (carried over) |
| Cash | €829,00 | €789,00 |
| PayPal | — | — (missing; €156,00 once entered) |
| Coins | €12,00 | €12,00 (carried over) |
| Pending reimbursement | €123,00 | — (missing; €0,00 once entered) |
| Stock | €103.948,35 | €104.880,45 (= `98.765+6.115,45`, selected) |
| Account 2 | €3.216,00 | €3.265,00 |
| Real estate | €9.876,00 | €9.876,00 (carried over) |
| Deposit | €12.345,00 | €12.345,00 (carried over) |
| Foreign currency | €38.320,00 | €38.361,00 (imported) |

## Not wanted

- A Save button for the whole month, confirmation dialogs.
- The Android keyboard for amounts (on the tablet only the keypad).
- "Carry over all" (decided: per source only).
- Helper texts ("Tap a source to enter its balance").

## Design decisions (from the canvas)

Canvas: [Bilanz – Month-end](https://claude.ai/artifact/KtCsp6gYDaQJvagMv5uUGB), designed 2026-12-04. Boards: 1 Laptop editing Stock · 2 Laptop all entered · 3 Tablet portrait, Cash selected · 4 Keypad error · 5 No active sources · 6 Month note. All boards mount one `MonthEnd` component (Tweaks: device, state, note scrolled into view).

**Out of scope:** the left rail and the bottom bar are drawn only as context; they are already implemented.

**Layout**
- Laptop: header 56 px, month bar card, then two columns 16 px apart: the list column (list card + note card, scrolling together) and the keypad panel (372 px, fixed) on the right.
- Tablet portrait: header, month bar (wraps to two lines), the list scrolls, the keypad is docked at the bottom above the bottom bar (full width, `#232A39`, top radius 24, shadow `0 -12px 32px rgba(0,0,0,.4)`).

**Month bar** (glass, radius 20, padding 12/16, wraps)
- ‹ and › are 44 px round buttons (`#2A3242`); ‹ is muted (`#6B7488`) when it can't go further back. The month ("November 2026", 18/600) is a button with a ▾ that opens the month picker.
- Progress: "9 of 11 entered" (13/500 `#B4BCCA`) over a 4 px bar (max 220 px, accent; positive when complete).
- Running total: Space Grotesk 24/700. Incomplete: amber badge "Incomplete · 2 missing" (28 px pill, `#3A3222` / `#F2B34B`, warning icon). Complete: green pill `▲ +€1.327,50`.

**Source rows** (one glass group; rows 64 px inside 2/8 px padding; columns `1fr · 104px · 210px`)
- Left: colour dot (10 px) + label (15/500); under it the previous value "Oct €14.213,60" (Space Grotesk 13, muted), or "Oct —".
- Middle: **= Oct** button (32 px pill, 1 px `#343D50` outline, return-arrow icon, 13/600 `#B4BCCA`, `aria-label="Same as last month: €…"`). Shown only when last month has a value **and** it differs from this month's (empty rows included); hidden on rows already equal to last month.
- Right: value (Space Grotesk 17/600, right-aligned). The line below (12 px) holds, as applicable: the calculation (muted, e.g. `98.765 + 6.115,45`), the change (`+€312,40` positive / `−€40,00` danger, none when unchanged), and the origin mark (muted icon + "Carried over" or "Imported").
- Empty value: dashed placeholder (104 × 36, radius 12, 1.5 px dashed `#4A5468`) with a muted "—".
- Selected row: tint `rgba(61,155,255,.10)` and a 2 px inset accent ring, radius 14.

**Keypad panel** (Xpence look)
- Head: colour dot + source label (15/600) + muted "Nov 2026", ✕ close (40 px).
- Amount card (`#232A39`, radius 20, min 96 px): calculation on the small line (Space Grotesk 15, muted), result 36/700. Error: the result line becomes a danger icon + "Cannot divide by zero" (15/600), the card border turns `#5A3038`, and Done is disabled (`#283041` / `#6B7488`).
- Keys: 4 × 4 grid, 56 px high, 8 px gaps, radius 14. Operator column `÷ × − +` on `#1F2D45` in accent; digits in phone order with `,` and backspace on `#242B3A` (Space Grotesk 22/500).
- Actions: **Done** (56 px accent pill, check icon) and **Clear value** (44 px danger text button). On the tablet they sit in a 200 px column to the right of the keys, Done 128 px tall.

**All entered (laptop)**
- No row selected; the keypad area becomes a "complete" card (372 px, glass): green check circle (48 px), "November 2026 complete" (18/600), the total (36/700), the change pill `▲ +€1.327,50 · +0,7 %`, and a secondary "Overview" button (48 px, `#2A3242`).

**Month note**
- Glass card under the list: label "Note" (13/500 muted), a textarea (min 96 px, `#232A39`, 1 px `#343D50`, radius 14, 15/22), and a faint counter "22 / 1.000" bottom right.

**No active sources**
- Month bar shows only the switcher ("March 2019", ‹ muted). Below it one glass card (max 480 px, centred): "No sources active in March 2019" (18/600) and an accent link "Sources ›". No list, no keypad.
