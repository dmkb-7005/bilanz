# Design brief: Graph

> Status: designed (2026-12-04) · [canvas](https://claude.ai/artifact/AcFTMHyRNxEZ1NKK5xD26P) · **implemented in v0.5.0 (2026-12-04)**
>
> Implementation notes and deviations:
> - Clicking a filled chip hides that series; the **Sources ▾** sheet lists Total and every source with checkboxes. With nothing chosen the chart says "No series chosen".
> - Custom period: "From" / "To" month fields in the second row, right-aligned, next to the forecast settings.
> - Presets end at the last month with a value.
> - Month labels thin out by width (month → quarter → half year → year, at least 64 px apart), so the tablet and long forecasts don't overlap.
> - Crosshair: hover, or tap and drag; ←/→ when the chart has focus, Esc hides it.

## Design system

> Use the established "Xpence night" design system: dark only, background `#1A1F2B` with the night-ridges gradient and mountain silhouettes behind tab screens; glass cards (`rgba(35,42,57,.72)`, 1 px `rgba(255,255,255,.06)` border, radius 20, blur); Inter for UI text, Space Grotesk tabular figures for numbers (hero 48 px bold); accent `#3D9BFF` with on-accent `#0B1A2E`; positive `#5FD4A0`, warn `#F2B34B`, danger `#FF8A90`; text `#E6EAF2` / `#B4BCCA` / muted `#9AA3B5`; pill chips 40–44 px, primary buttons 56 px full-width pills; bottom navigation with an accent pill on the active icon; bottom sheets with radius 24; snackbar with Undo. Portrait 390 × 844, touch targets ≥ 48 px, never colour alone. Reuse these styles; extend only where the screen needs something new.

**Bilanz differences from the block above:**
- **Devices: a Windows laptop (main, 1280 × 800) and an Android tablet (800 × 1280 portrait and 1280 × 800 landscape). No phone layout.** Draw the laptop first, then the tablet in portrait.
- From 900 px wide the navigation is the **88 px left rail** (tabs: Overview · Month-end · Graph · Settings); below that, the bottom bar.
- **Minimal hints:** one user who knows the app. No explanatory lead lines, tips or info notes. Only titles, labels, values, errors, and a warning right before something that can't be undone.
- Numbers: `€1.492,76`, `-€424,04` (dot thousands, decimal comma). Months: "November 2026" in titles, `11‑2026` in tight places. Changes always with sign and arrow: `▲ +€1.204,50` (positive) / `▼ −€310,00` (danger).

Reuse the styles of the PassMan canvases (form screens, notes, fact boxes, segmented control, undecided cards, sync chip) and of Xpence's amount card and keypad. Every screen must look like the same app.

## Purpose

The trend view (tab **Graph**, route `#/graph`). The user looks at how the total or chosen sources developed over a period and, optionally, where a straight-line trend leads. Mainly on the **laptop**, **full screen width**. The chart is a hand-written SVG line chart (no library), so keep the drawing simple: lines, points, axes, a crosshair.

## Content

**Header**: title "Graph", sync chip, lock.

**Controls** (one row on the laptop, wrapping on the tablet)

| Element | Required | Notes |
|---|---|---|
| Series chips | yes | **Total** and one chip per source (colour dot + label), multi-select, active = filled in the series colour (or accent for Total). Default: Total. 12+ chips: wrap, or a "Sources ▾" chip that opens a sheet with checkboxes (designer's choice) |
| Period | yes | Segmented: **1 y · 3 y · 5 y · All · Custom**. Custom shows two month fields "From" / "To". Default 3 y |
| Forecast | yes | Toggle **Forecast**; when on: **Based on** 6 · 12 · 24 · 36 months, **Ahead** 6 · 12 · 24 · 60 months (segmented or chips) |

**Chart** (one glass card, as large as the space allows; on the laptop ≈ 1100 × 520)

| Element | Required | Notes |
|---|---|---|
| Lines | yes | One per series, 2 px, series colour, small dots at each month; a missing month is a **gap** (no interpolation). Total uses complete months only |
| Y axis | yes | Short labels `€150k`, `€175k`, `€1,25M`, `-€3k`; light grid lines; the zero line stronger when the range crosses zero |
| X axis | yes | Months: every month up to 2 years, quarters up to 6 years, then years ("Jan 2024") |
| Forecast | when on | Dashed continuation of each line from the last month for the chosen months ahead, same colour, lighter |
| Crosshair | on hover (laptop) / tap-drag (tablet) | Vertical line + a tooltip listing the month and each shown series' value (and "Forecast" values past the last month) |

**Legend / forecast summary** (under the chart, one line per shown series)

- Colour dot, label, value in the last month of the period: "Total · €184.210,45".
- With forecast: "+€1.240/month · Nov 2027 ≈ €199.100".
- Not enough data for a series (fewer than 3 months with values): muted "Not enough data for a forecast".

## Interactions

- Chips, period and forecast settings apply immediately and are remembered per device.
- ←/→ on the laptop move the crosshair month by month.
- No zoom, no pan, no animation.

## States to design

1. **Laptop 1280 × 800**: Total, 3 years (Dec 2023 – Nov 2026), no forecast, crosshair at Jun 2025.
2. **Laptop**: Total + Stock + Account 1 + Foreign currency, 5 years, **forecast on** (12 months based on, 12 ahead).
3. **A series with a gap** (PayPal missing Oct 2026) and a source that crosses zero (a loan going from `-€8.000` up to `€0`).
4. **Tablet portrait 800 × 1280**, Total only, controls wrapped.
5. **Not enough data** (only 2 months recorded), and **empty** (no values yet: "No values yet" + link to Month-end).

## Realistic sample data

Total by month: Jan 2020 €138.174, steady growth with dips, Nov 2023 €156.020, Jun 2025 €171.450, Nov 2025 €169.330, Nov 2026 €184.210. Stock is the largest and most volatile (€98.765 → €104.880 with ±3 % moves); Account 1 €12.000–€15.000; Foreign currency €36.000–€38.400. Forecast for Total (12 months on 12): +€1.240/month, Nov 2027 ≈ €199.100.

## Not wanted

- Pie, bar, stacked or area charts; dual y axes.
- Animation, zoom, pan.
- Other forecast methods (decided: linear trend only).
- Explanations of the forecast method in the UI.

## Design decisions (from the canvas)

Canvas: [Bilanz – Graph](https://claude.ai/artifact/AcFTMHyRNxEZ1NKK5xD26P), designed 2026-12-04. Boards: 1 Laptop, Total, 3 years, crosshair at Jun 2025 · 2 Laptop, Total + Stock + Account 1 + Foreign currency, 5 years, forecast on · 3 PayPal gap and a car loan crossing zero (1 year, crosshair at Oct 2026) · 4 Tablet portrait, Total · 5a Not enough data · 5b Empty. All boards mount one `Graph` component (Tweaks: device, state, crosshair).

**Out of scope:** the left rail and the bottom bar are drawn only as context; they are already implemented.

**Controls**
- Row 1 (wraps on the tablet): series chips, Period, Forecast switch.
  - Series chips (40 px pills): one filled chip per shown series in its colour with dark text (`#0B1A2E`) and a small dark dot; Total is filled accent. Then a **Sources ▾** chip (`#2A3242`) that opens a sheet with checkboxes for all sources (sheet not drawn; standard bottom sheet / centred panel).
  - Period: segmented 44 px **1 y · 3 y · 5 y · All · Custom**, selected = accent. Custom adds "From" / "To" month fields (not drawn).
  - Forecast: switch (48 × 28; on = accent track with dark knob, off = `#343D50` with muted knob) + "Forecast" (14/600).
- Row 2, only when Forecast is on, right-aligned: "Based on" **6 · 12 · 24 · 36** "months" and "Ahead" **6 · 12 · 24 · 60** "months" (same segmented style, labels 13/500 muted).

**Chart card** (glass, radius 20, padding 16/24; fills the remaining height)
- Plot: 76 px left for y labels, 30 px at the bottom for x labels. Laptop drawing area 1094 × 540 (450 with the forecast row), tablet 702 × 880.
- Lines: 2 px in the series colour, round joins; dots at each month (3 px radius, 2 px above 40 months). A missing month is a gap. Total uses complete months only, so incomplete months (e.g. Oct 2026) and months without values (Mar 2026) are gaps in Total.
- Series colours: Total is drawn **white (`#E6EAF2`)** so it doesn't clash with Account 1 (`#3D9BFF`); its chip stays accent. Sources use their own colours.
- Grid: light lines `rgba(255,255,255,.07)` at each y step; the zero line `#9AA3B5`, 1.5 px, when the range crosses zero. Steps are round numbers (500 … 100k) giving at most 6 intervals; a range with several series starts at €0.
- **Axis labels on every step** (HTML labels over the SVG, 12/16):
  - Y: every grid line, right-aligned in the left margin, Space Grotesk 500 muted: `€155k`, `€2,5k`, `−€8k`, `€1,25M`.
  - X: a 5 px tick and a centred label at each step: every month up to 2 years, every quarter above (`Jan 2024 · Apr · Jul · Oct`). January labels carry the year and are 600 / `#B4BCCA`; others 500 muted; forecast months faint (`#6B7488`). Two-month ranges show full month names (`Oct 2026`, `Nov 2026`).
- Forecast: dashed (6/5) continuation from the last month, same colour at 60 % opacity; the forecast part of the plot is lightly shaded (`rgba(255,255,255,.025)`) with a "Forecast" label (12/500 muted) at its top left.
- Crosshair: 1 px `#B4BCCA` vertical line, a ring (5 px, 2.5 px stroke in the series colour on the background) on each line, and a tooltip (`#2E3647`, radius 12, shadow, min 180 px, flips to the left near the right edge): month title (13/600; "May 2027 · Forecast" past the last month), then one row per series: dot, label (`#B4BCCA`), value (Space Grotesk 600). Missing values show "—" (muted); forecast values "≈ €191.500" rounded to €100.

**Legend** (under the chart; two columns on the laptop with several series, one on the tablet)
- Dot (10 px) + label (14/600) + value in the last month (Space Grotesk 15/600) + forecast summary (`+€1.210/month · Nov 2027 ≈ €198.700`, `#B4BCCA`; slope rounded to €10, target to €100). Fewer than 3 months with values: muted italic "Not enough data for a forecast", and no dashed line.

**Empty**
- No controls and no chart: one glass card (max 480 px, centred) with "No values yet" (18/600) and an accent link "Month-end ›".

**Sample data note**
- The canvas draws Total from the brief's anchors and the Overview figures (Aug 2025 – Nov 2026). The Total forecast comes out at +€1.210/month · Nov 2027 ≈ €198.700 (brief: +€1.240, ≈ €199.100). Stock, Account 1, Foreign currency and PayPal are generated within the brief's ranges; the car loan (`#F08A5D`) is a sample source going from −€8.000 to €0.
