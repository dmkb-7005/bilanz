# Bilanz: data model

Status: **approved** (2026-12-03)

## 1. Vault file

Same structure as PassMan's (its DATA-MODEL §1), with `format: "bilanz-vault"`, `version: 1` and recovery HKDF info `bilanz/recovery/v1`. One file is used in Dropbox (`/bilanz.vault`), in IndexedDB and in backups. The header is validated with Zod before decryption; a foreign format (e.g. `passman-vault`) or a newer version is refused with a clear message and changes nothing.

## 2. Payload (decrypted)

```jsonc
{
  "schemaVersion": 1,
  "sources":  [ Source   | Tombstone ],
  "balances": [ Balance  | Tombstone ],
  "notes":    [ MonthNote | Tombstone ],
  "devices":  [ Device ]
}
```

### Audit fields (on Source, Balance and MonthNote)

| Field | Type | Rules |
|---|---|---|
| `createdAt` | ISO timestamp | Set once |
| `createdBy` | device id | Set once |
| `updatedAt` | ISO timestamp | Every change; always later than the value it replaces (`nextTimestamp(now, previous)`), even with a slow clock. Used by the merge |
| `updatedBy` | device id | Every change |

Device ids resolve to names through `devices`. An unknown id shows as "Unknown device".

### Source

| Field | Type | Rules |
|---|---|---|
| `id` | string | `crypto.randomUUID()` |
| `label` | string | Required, trimmed, 1–60 characters, unique among non-deleted sources ignoring case and accents |
| `color` | string | One of the 12 highlight colours |
| `order` | number | Position in lists and columns. Reordering rewrites the numbers of the moved sources |
| `firstMonth` | `YYYY-MM` | Required |
| `lastMonth` | `YYYY-MM` \| null | null = open; ≥ `firstMonth` |
| `note` | string | Optional, max 500 characters, `''` if none |
| + audit fields | | |

### Balance

| Field | Type | Rules |
|---|---|---|
| `id` | string | **Deterministic:** `<sourceId>:<month>`, so a source has at most one balance per month on every device |
| `sourceId` | string | Must reference an existing source (also a deleted one only if restoring; normal deletion is blocked while values exist) |
| `month` | `YYYY-MM` | Within the source's active range, not after the current month at entry time |
| `amountCents` | integer | Any sign; \|value\| ≤ 10¹³ cents |
| `expression` | string | What was typed on the keypad (`1200+350,5-49,99`), `''` when carried over or imported. Max 40 characters (keypad limit) |
| `origin` | `typed` \| `carried` \| `imported` | Shown in the audit line |
| + audit fields | | |

Clearing a value turns it into a tombstone. Undo (6 s) restores it with a new `updatedAt`, keeping `createdAt`/`createdBy`.

### MonthNote

| Field | Type | Rules |
|---|---|---|
| `id` | `YYYY-MM` | One note per month |
| `text` | string | 1–1 000 characters, trimmed. Saving an empty text turns the note into a tombstone |
| + audit fields | | |

### Device

| Field | Type | Rules |
|---|---|---|
| `id` | string | The device id from `meta.deviceId` |
| `name` | string | 1–40 characters. Default from the platform: "Windows laptop", "Android tablet", else "Device" |
| `updatedAt` | ISO timestamp | For the merge |

Devices are never deleted (a few bytes each). They're needed to resolve old audit lines.

### Tombstone

`{ id, deleted: true, updatedAt, updatedBy }`. Kept forever, as in PassMan.

## 3. Merge (`domain/merge.ts`)

PassMan's rule applied to each collection separately (`sources`, `balances`, `notes`, `devices`): per `id`, present on one side → take it; on both → the later `updatedAt` wins (tombstones included); equal `updatedAt` with different content → the one whose canonical JSON sorts first.

After a merge, cross-record rules can in rare cases be broken by edits made at the same time on two devices (e.g. a balance added offline on the tablet for a source deleted on the laptop, or two sources given the same label). The app **never drops data** for this. `repair()` (`domain/repair.ts`) runs after every merge, is pure and tested, and repairs the same way on every device:
- A balance whose source is a tombstone brings the source back as **"Restored source YYYY-MM"** (grey, open range from its first value). A tombstone keeps no label, so the old one can't be recovered; rename it in Sources.
- A balance outside its source's active range (range narrowed on another device) widens the range.
- Two sources with the same label: the one created later gets " (2)" (or the next free number).

## 4. Calculations (pure functions)

Notation: `B(s, m)` = balance of source `s` in month `m` (non-deleted), or none. `active(s, m)` ⇔ `firstMonth(s) ≤ m ∧ (lastMonth(s) = null ∨ m ≤ lastMonth(s))`. `S` = non-deleted sources.

### `domain/ledger.ts`
- `activeSources(m) = { s ∈ S : active(s, m) }`
- `entered(m) = { s ∈ activeSources(m) : B(s, m) exists }`
- `missing(m) = |activeSources(m)| − |entered(m)|`; `complete(m) ⇔ missing(m) = 0 ∧ |activeSources(m)| > 0`
- `total(m) = Σ B(s, m) over entered(m)`. Shown for incomplete months too, always with the **Incomplete · N missing** badge.
- `delta(m) = total(m) − total(prev(m))` when both months have at least one value; otherwise none ("—"). Marked incomplete if either month is incomplete.
- `deltaPct(m) = delta(m) / |total(prev(m))| × 100`, rounded to 1 decimal; none when `total(prev(m)) = 0`.
- `sourceDelta(s, m) = B(s, m) − B(s, prev(m))` when both exist; else none.
- `change12(m) = total(m) − total(m − 12)` with the same rules.
- Table rows: every month from the earliest balance to the latest balance, plus the default Month-end month if later; months with no value at all inside that span appear as empty rows ("No values").
- **Overview hero month** = the latest month with at least one balance.

### `domain/months.ts`
- `prev`, `next`, `add(m, k)`, `diff(a, b)`, `range(a, b)`, `label(m)` → "November 2026", `short(m)` → "11‑2026" (non-breaking hyphen).
- `defaultMonthEnd(today) = prev(month(today))`.
- Allowed Month-end months: `min(firstMonth)` … `month(today)`.

### `domain/forecast.ts`
- Input: points `(xᵢ, yᵢ)` with `x` = month index (`diff(m, m₀)`) and `y` = cents, the **last N points with a value** up to the last recorded month (gaps are skipped, not filled). For Total, only complete months are points.
- Least squares: `slope = Σ(x−x̄)(y−ȳ) / Σ(x−x̄)²`, `intercept = ȳ − slope·x̄`. Fewer than 3 points, or all `x` equal → no forecast.
- Projection for `k = 1…H` months after the last point: `ŷ = intercept + slope·x`, rounded to cents (half away from zero) at the end.
- Shown: `slope` per month (rounded to €), projected value at the last month.

### `domain/chartScale.ts`
- Y range = min/max of all shown values and forecast values, extended to include 0 when the data range is within 20 % of 0, padded 5 %, ticks at 1/2/5 × 10ⁿ (5–7 ticks). X ticks: every month ≤ 24 months, else every quarter / year.

### Money
Xpence's `money.ts`: integer cents, `evaluateExpression` (`+ − × ÷`, decimal comma, operator precedence, divide-by-zero error), result rounded once half away from zero, formatted `€1.492,76` / `-€424,04`.

## 5. IndexedDB (Dexie `bilanz`)

```ts
db.version(1).stores({ vault: 'key', meta: 'key' });
```

| `meta` key | Value |
|---|---|
| `schemaVersion` | `1` |
| `deviceId` | uuid, created on first start |
| `settings` | see §6 (per device, not synced) |
| `sync` | as PassMan (`accountId`, `email`, encrypted `refreshToken`, `lastSyncedRev`, `syncedVersion`, `lastSyncedAt`) |
| `lastBackupAt` | ISO timestamp |

## 6. Settings (per device)

| Setting | Default | Options |
|---|---|---|
| `lockIdleMinutes` | 5 | 1, 2, 5, 10, 30 |
| `lockBackgroundSeconds` | 60 | 0, 30, 60, 300 |
| `backupReminderDays` | 30 | 7, 14, 30, 90, never |
| `overviewView` | `totals` | `totals`, `all` |
| `graph` | `{ series: ['total'], period: '3y', from: null, to: null, forecast: false, forecastN: 12, forecastH: 12 }` | |

## 7. CSV import (wide)

Reference sample (user's Excel export, 2026-12-03):

```text
Stand am:;Account 1;Debit 1;Cash;…;Foreign currency;Total;Delta prev Month
31. Januar 2020;12.345,00 €;123,00 €;1.234,00 €;…;123,00 €;138.174,00 €;1.654,00 €
29. Februar 2020;14.526,00 €;0,00 €;789,00 €;…;123,00 €;139.857,00 €;1.683,00 €
```

Windows‑1252 (`€` = byte `0x80`), `;`, CRLF, a plain space before `€`.

**Reading the file** (`domain/csv.ts`)
- Encoding: UTF‑8 with BOM → UTF‑8; else decode as strict UTF‑8, and on failure as **Windows‑1252** (`TextDecoder('windows-1252')`). The chosen encoding is shown in the summary.
- Separator: the one of `;` `,` tab that occurs most often in the header row outside quotes.
- RFC 4180 quoting, CRLF or LF, trailing empty lines and trailing empty columns ignored. Max 5 MB.

**Columns**

| CSV | Bilanz |
|---|---|
| Header, column 1 (`Stand am:`) | Ignored |
| Header, columns 2… | Source labels, trimmed → matched to sources by label (case and accents ignored), else a new source |
| Header `Total` / `Gesamt` / `Summe` (case-insensitive) | Skip; used as the check total |
| Header starting with `Delta` | Skip |
| Empty header | Skip ("Column 15 has no name") |
| Any column | The user can switch it between **Import** and **Skip** in the summary |

**Month** (`domain/importPlan.parseMonth`): trimmed, case-insensitive, first match wins → `YYYY-MM`:
1. `D. Monthname YYYY` / `D Monthname YYYY` (`31. Januar 2020`)
2. `Monthname YYYY` (`Januar 2020`, `Jan 2020`)
3. `DD.MM.YYYY` / `D.M.YYYY` (`31.01.2020`)
4. `MM/YYYY`, `MM.YYYY` (`01/2020`)
5. `YYYY-MM` or `YYYY-MM-DD`

Month names: German (`Januar … Dezember`, `Jän`, `März`/`Maerz`/`Mrz`, 3-letter abbreviations with or without a dot) and English (`January … December`, 3-letter). The day is ignored. A row whose month can't be read is skipped and listed ("Row 14: '31. Juno 2021' isn't a month").

**Amount** (`domain/importPlan.parseAmount`): remove `€`, `EUR`, spaces and non-breaking spaces; a leading `-` or `−` (or a trailing `-`) = negative; `.` = thousands separator, `,` = decimal comma (at most 2 decimals; `12.345` = twelve thousand three hundred forty-five). An empty cell or a lone `-` in an imported column = **€0,00** (decided 2026-12-04), except in a month outside an existing source's active range (stays empty, so a closed source isn't reopened by zeros); the summary shows how many cells were filled. Anything else = the cell is skipped and listed.

**Check total:** if a Total column is present, for every row `Σ imported values ≠ Total` (exact, in cents) is listed as a warning with both figures. The Delta column is not checked (it depends on the previous row and is recomputed by Bilanz anyway).

Rules: duplicate month rows → error naming the rows; duplicate header labels → error; a column whose header is empty → skipped with a note; unparsable amount → that cell skipped and listed; a value outside an existing source's active range → the range is widened as part of the import (listed in the summary). New sources: `firstMonth`/`lastMonth` = their first/last non-empty month, `lastMonth` left open if the last value is in the latest month of the file. Imported balances get `origin: 'imported'`, `expression: ''`, audit = this device, now.

## 8. Backup file

The vault file itself, as JSON: `bilanz-backup-YYYY-MM-DD.json.txt` (`text/plain`), download fallback `.json`. Recovery copy before a restore: `bilanz-before-restore-YYYY-MM-DD.json.txt`.

## 9. Future schema changes

A new payload `schemaVersion` with a migration step from the previous one, applied after decryption. Older apps refuse a newer payload with "Made by a newer Bilanz. Update the app first."
