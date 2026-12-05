# Bilanz: device checks (phase 5)

**Result (2026-12-05): all checks passed on the laptop and the tablet with v0.5.1; no issues found.**

Version under test: **v0.5.1**. Devices: Windows laptop (Chrome or Edge) and Android tablet (Chrome). Playbook §11 plus the Bilanz-specific points.

Mark each line ✅ / ❌ and add a few words for anything that fails ("what I did · what I expected · what happened"). Screenshots help for layout problems.

**Your real vault first:** if you haven't yet, create the real vault on the laptop (or keep the existing one), connect Dropbox, join on the tablet, and import your real CSV. The checks below are meant to run on real data. Delete the CSV afterwards.

## A. Install, start, update (both devices)

- [ ] A1 Installed app opens in **airplane mode** (laptop: Wi-Fi off; tablet: airplane mode).
- [ ] A2 Icon, name "Bilanz" and title-bar / system-bar colour look right (placeholder icon is expected).
- [ ] A3 Long-press the icon (tablet) / right-click the taskbar icon (laptop): shortcut **Enter month-end balances** opens Month-end, after unlocking.
- [ ] A4 Settings › This device shows **persistent storage granted**; Settings › App shows v0.5.1 and the commit.
- [ ] A5 After the next deploy: dialog shows version, date, deployer, commit · **Later**, close the app completely, reopen → still the old version · **Update now** → new version and "Updated to …".

## B. Security

- [ ] B1 Unlock takes about 1 s or less on the tablet (laptop faster).
- [ ] B2 Auto-lock after the idle time (Settings › Security) and after the background time (switch apps on the tablet / minimise on the laptop).
- [ ] B3 Reload (F5 on the laptop) starts locked.
- [ ] B4 Unlock form: on the tablet the button sits right above the keyboard; nothing hidden behind it.

## C. Sync (both devices, real vault)

- [ ] C1 Enter a value on the laptop → appears on the tablet after its next sync (open the app or tap the sync chip).
- [ ] C2 Change the same source and month on both devices while the tablet is offline → back online: one value, the later edit wins, Overview equal on both.
- [ ] C3 Edit on the tablet in airplane mode, go back online → syncs without asking.
- [ ] C4 Overview audit tooltip on that value names the right device ("Changed … · Android tablet").
- [ ] C5 Rename a device (Settings › This device) → the new name shows on the other device too.
- [ ] C6 PassMan still syncs normally on both devices.

## D. Month-end

Laptop:
- [ ] D1 Opens on the previous month with the first empty source selected; typing on the keyboard goes into the keypad (digits, `,` and `.`, `+ - * /`), Enter saves and jumps to the next empty source.
- [ ] D2 ↑/↓ move between sources; Esc closes without saving; Backspace / Delete work.
- [ ] D3 A calculation (e.g. `1200+350,5`) is saved and shown again when you reopen the value.
- [ ] D4 **= Oct** (same as last month) sets the value; **Clear value** → Undo brings it back.
- [ ] D5 Month picker (click the month name) opens Chrome/Edge's month picker; ‹ › stop at the first month and at the current month.
- [ ] D6 Typing in the **Note** field doesn't go into the keypad; the note is kept after leaving the month.
- [ ] D7 After the last source: "… complete" card with the total and change.

Tablet:
- [ ] D8 Tapping a source docks the keypad at the bottom; **the Android keyboard does not open** (only for the note).
- [ ] D9 Hold backspace clears the amount; the list scrolls above the keypad and the selected row stays visible.
- [ ] D10 Portrait and landscape both usable (landscape = laptop layout with the keypad beside the list).

## E. Overview

- [ ] E1 Hero: latest month, total, change and 12-month change look right for your real data (compare one month with your Excel sheet).
- [ ] E2 Totals view: rows link to Month-end; incomplete months show "N missing" and "≈".
- [ ] E3 All sources view: horizontal scroll (laptop: Shift + wheel or touchpad; tablet: swipe) with Month and Total pinned; header stays on top.
- [ ] E4 Audit tooltip: hover (laptop) / long-press (tablet); note icon shows the note.
- [ ] E5 Going to Month-end and back keeps the table's scroll position.
- [ ] E6 The light table tone reads comfortably on both screens.

## F. Graph

- [ ] F1 Total for 1 y / 3 y / 5 y / All; Custom with From/To.
- [ ] F2 Sources ▾ sheet adds sources; tapping a filled chip removes it.
- [ ] F3 Forecast on: dashed line, shaded area, legend "+€…/month · … ≈ €…"; Based on / Ahead change it.
- [ ] F4 Crosshair: hover (laptop), tap and drag (tablet); ←/→ after clicking the chart (laptop).
- [ ] F5 Month labels don't overlap (tablet portrait, 60 months ahead).
- [ ] F6 Settings are remembered after closing the app.

## G. Sources, import, backup

- [ ] G1 Sources: add, edit (colour, first/last month with "Open" and ✕), reorder with ↑/↓, delete a new unused source + Undo; the month picker works.
- [ ] G2 Import your real CSV **as Excel saved it**: summary counts, Total matches (or the listed months are really different), empty cells imported as €0,00; then delete the file.
- [ ] G3 Export backup: the file arrives where chosen (tablet: share sheet / Downloads).
- [ ] G4 Restore that backup (`.json.txt`) on the laptop: "Nothing to restore" for an unchanged vault.
- [ ] G5 Print the recovery key (Settings › Security › New recovery key) fits one A4 page. Only if you want a new key: this replaces the old one.

## Results

| Check | Device | Result | Notes |
|---|---|---|---|
| A–G | Windows laptop, Android tablet | ✅ all passed | Tested by the user on 2026-12-05 |
