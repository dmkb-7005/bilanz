/*
 * Reading a CSV file in memory (DATA-MODEL §7): encoding, separator, RFC 4180 fields. Nothing is stored.
 */

export const MAX_CSV_BYTES = 5 * 1024 * 1024;

export type Encoding = 'utf-8' | 'windows-1252';
export type Separator = ';' | ',' | '\t';

export type CsvRead =
  | { ok: true; rows: string[][]; encoding: Encoding; separator: Separator }
  | { ok: false; problem: 'too-large' | 'empty' | 'unclosed-quote' };

/** UTF-8 (with or without BOM) when the bytes are valid UTF-8, else Windows-1252 (Excel's default on Windows). */
export function decodeCsv(bytes: Uint8Array): { text: string; encoding: Encoding } {
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return { text: new TextDecoder('utf-8').decode(bytes.subarray(3)), encoding: 'utf-8' };
  try {
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(bytes), encoding: 'utf-8' };
  } catch {
    return { text: new TextDecoder('windows-1252').decode(bytes), encoding: 'windows-1252' };
  }
}

/** The one of `;` `,` tab that occurs most often in the first line, outside quotes (`;` wins ties). */
export function detectSeparator(text: string): Separator {
  const counts: Record<Separator, number> = { ';': 0, ',': 0, '\t': 0 };
  let quoted = false;
  for (const ch of text) {
    if (ch === '"') quoted = !quoted;
    else if (!quoted && (ch === '\n' || ch === '\r')) break;
    else if (!quoted && (ch === ';' || ch === ',' || ch === '\t')) counts[ch]++;
  }
  return counts[','] > counts[';'] && counts[','] >= counts['\t'] ? ',' : counts['\t'] > counts[';'] ? '\t' : ';';
}

export class CsvError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CsvError';
  }
}

/** RFC 4180 (from PassMan): quotes ("" inside quotes), line breaks inside quotes; LF, CRLF or CR; optional BOM. */
export function parseCsv(text: string, separator: Separator): string[][] {
  const input = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  let fieldStarted = false;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i]!;
    if (quoted) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"' && !fieldStarted) {
      quoted = true;
      fieldStarted = true;
    } else if (ch === separator) {
      row.push(field);
      field = '';
      fieldStarted = false;
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && input[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      fieldStarted = false;
    } else {
      field += ch;
      fieldStarted = true;
    }
  }
  if (quoted) throw new CsvError('The file ends inside a quoted field');
  if (fieldStarted || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

/** Bytes → rows, with empty lines dropped. */
export function readCsv(bytes: Uint8Array): CsvRead {
  if (bytes.length > MAX_CSV_BYTES) return { ok: false, problem: 'too-large' };
  const { text, encoding } = decodeCsv(bytes);
  const separator = detectSeparator(text);
  let rows: string[][];
  try {
    rows = parseCsv(text, separator);
  } catch {
    return { ok: false, problem: 'unclosed-quote' };
  }
  rows = rows.filter((r) => r.some((f) => f.trim() !== ''));
  if (rows.length === 0) return { ok: false, problem: 'empty' };
  return { ok: true, rows, encoding, separator };
}
