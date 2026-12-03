# Design brief: <Screen or flow name>

> Status: <to design | designed (YYYY-MM-DD). Canvas: [<App> · <name>](<link>) | implemented in vX.Y.Z (date)>
>
> <Deviations / implementation notes, e.g. something the data can't provide, and what was built instead.>

One brief per screen or per flow (e.g. "Import from Chrome": choose → summary → review → done). Brief only what isn't designed yet; name the existing screens and cards that stay as they are.

## Design system

Paste the **Brief block** from `docs/design-system.md` here, unchanged. If an existing canvas already defines the app's look, name it: "Reuse the styles of canvas *<name>*; every screen must look like the same app."

## Purpose

<Why the user opens this screen, how often, from where (tab, FAB, shortcut, link from another screen). What must be fast.>

## Content

| Element | Required | Notes |
|---|---|---|
| <field / figure / list> | <yes/no> | <source, sort order, default, format> |

## Interactions

- <Taps, long-press modes, filters, sheets, what each opens; links to other screens with preset filters.>
- Primary action within thumb reach; Save always visible; hints never move the layout.

## States to design

- Default with realistic data.
- Empty / first run.
- <Loading is instant (local data) — no spinner needed.>
- <Key interaction state, e.g. selection mode, sheet open, keypad in use.>
- <Error and warning states.>

## Realistic sample data

<Real numbers and names from the user's data, so the mockup looks true to life. "Today" is <date>.>

## Not wanted

<Explicitly excluded features or visuals, e.g. charts.>

## Design decisions (from the canvas)

<Added by the user after designing: header and steps, layout per state, exact wording, sizes and colours that differ from the defaults, anything not drawn separately ("reuse 1c"). The implementation follows this section.>
