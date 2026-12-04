import { formatCents } from './money';
import type { Balance } from './records';

/*
 * Text for figures on screens (design 01): changes with sign and arrow, percentages, audit lines. Pure.
 */

const MINUS = '−';

/** `+€1.327,50`, `−€433,00` (true minus sign), `±€0,00`. */
export function formatSigned(cents: number): string {
  const sign = cents > 0 ? '+' : cents < 0 ? MINUS : '±';
  return sign + formatCents(Math.abs(cents));
}

/** `▲ +€1.327,50` / `▼ −€433,00`; a zero change has no arrow: `±€0,00`. */
export function formatChange(cents: number): string {
  if (cents === 0) return formatSigned(0);
  return `${cents > 0 ? '▲' : '▼'} ${formatSigned(cents)}`;
}

/** `+0,7 %`, `−1,0 %`, `±0,0 %` (always one decimal, decimal comma). */
export function formatPct(pct: number): string {
  const sign = pct > 0 ? '+' : pct < 0 ? MINUS : '±';
  return `${sign}${Math.abs(pct).toFixed(1).replace('.', ',')} %`;
}

/** Whether a change counts as up, down or flat (for its colour). */
export function trend(cents: number): 'up' | 'down' | 'flat' {
  return cents > 0 ? 'up' : cents < 0 ? 'down' : 'flat';
}

/** `03‑12‑2026` in local time, with non-breaking hyphens. */
export function shortDate(iso: string): string {
  const d = new Date(iso);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${two(d.getDate())}‑${two(d.getMonth() + 1)}‑${d.getFullYear()}`;
}

/**
 * Who set a value and when (Overview tooltip): "Entered 03‑12‑2026 · Windows laptop", "Changed … · …",
 * "Carried over … · …", "Imported … · …".
 */
export function auditLine(b: Balance, deviceName: (id: string) => string): string {
  const verb = b.origin === 'carried' ? 'Carried over' : b.origin === 'imported' ? 'Imported' : b.createdAt === b.updatedAt ? 'Entered' : 'Changed';
  return `${verb} ${shortDate(b.updatedAt)} · ${deviceName(b.updatedBy)}`;
}

/** A keypad calculation for reading: `98765+6115,45` → `98.765 + 6.115,45`, operators `× ÷ −`. */
export function prettyExpression(expr: string): string {
  return expr
    .replace(/(?<![0-9,])(\d+)/g, (digits: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.'))
    .replace(/(?<=[0-9,])([+\-*/])/g, ' $1 ')
    .replace(/\*/g, '×')
    .replace(/\//g, '÷')
    .replace(/-/g, MINUS)
    .trimEnd();
}
