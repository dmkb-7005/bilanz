import { decodeCsv, detectSeparator, parseCsv, readCsv } from './csv';
import { analyseImport, applyImport, parseAmount, parseMonth, planImport, sourceIdByLabel, type ColumnRole } from './importPlan';
import { live, type Balance, type Source } from './records';
import { balance, DEVICE_A, payloadOf, source } from './testData';

const NOW = new Date('2026-12-04T10:00:00.000Z');
const CURRENT = '2026-12';

/** Like Excel's "CSV (Trennzeichen-getrennt)": Windows-1252, `;`, CRLF, `€` = 0x80. */
function windows1252(text: string): Uint8Array {
  return Uint8Array.from([...text].map((ch) => (ch === '€' ? 0x80 : ch === 'ä' ? 0xe4 : ch.charCodeAt(0))));
}

const SAMPLE = [
  'Stand am:;Giro;Cash;Stock;Total;Delta prev Month',
  '31. Januar 2020;1.000,00 €;50,00 €;2.000,00 €;3.050,00 €;0,00 €',
  '29. Februar 2020;1.200,50 €;0,00 €;2.100,00 €;3.300,50 €;250,50 €',
  '31. März 2020;-150,00 €;;2.000,00 €;1.900,00 €;-1.400,50 €',
  '',
].join('\r\n');

describe('reading the file', () => {
  it('decodes Windows-1252 and UTF-8 (with BOM)', () => {
    expect(decodeCsv(windows1252('31. März;12,00 €'))).toEqual({ text: '31. März;12,00 €', encoding: 'windows-1252' });
    expect(decodeCsv(new TextEncoder().encode('März €'))).toEqual({ text: 'März €', encoding: 'utf-8' });
    expect(decodeCsv(Uint8Array.from([0xef, 0xbb, 0xbf, 0x41]))).toEqual({ text: 'A', encoding: 'utf-8' });
  });
  it('detects the separator from the header', () => {
    expect(detectSeparator('a;b;c\n1,5;2,5;3')).toBe(';');
    expect(detectSeparator('a,b,c\n')).toBe(',');
    expect(detectSeparator('a\tb\tc')).toBe('\t');
    expect(detectSeparator('"a;b",c,d')).toBe(',');
  });
  it('parses quotes and drops empty lines', () => {
    expect(parseCsv('"a;b";"c""d"\r\n1;2', ';')).toEqual([['a;b', 'c"d'], ['1', '2']]);
    const r = readCsv(windows1252(SAMPLE));
    expect(r).toMatchObject({ ok: true, encoding: 'windows-1252', separator: ';' });
    if (r.ok) expect(r.rows).toHaveLength(4);
    expect(readCsv(new Uint8Array())).toEqual({ ok: false, problem: 'empty' });
    expect(readCsv(new TextEncoder().encode('"open;x'))).toEqual({ ok: false, problem: 'unclosed-quote' });
    expect(readCsv(new Uint8Array(5 * 1024 * 1024 + 1))).toEqual({ ok: false, problem: 'too-large' });
  });
});

describe('months and amounts', () => {
  it('reads the month formats', () => {
    const cases: [string, string | null][] = [
      ['31. Januar 2020', '2020-01'], ['29. Februar 2020', '2020-02'], ['31. März 2020', '2020-03'], ['31. Maerz 2021', '2021-03'],
      ['Dezember 2020', '2020-12'], ['Jan 2021', '2021-01'], ['Okt. 2022', '2022-10'], ['30 June 2023', '2023-06'],
      ['31.01.2020', '2020-01'], ['1.2.2020', '2020-02'], ['01/2020', '2020-01'], ['12.2020', '2020-12'],
      ['2020-01', '2020-01'], ['2020-01-31', '2020-01'], ['  31.  januar   2020 ', '2020-01'],
      ['31. Juno 2021', null], ['13/2020', null], ['Stand am:', null], ['', null], ['2020', null],
    ];
    for (const [text, month] of cases) expect([text, parseMonth(text)]).toEqual([text, month]);
  });
  it('reads German amounts', () => {
    expect(parseAmount('12.345,00 €')).toEqual({ kind: 'value', cents: 1234500 });
    expect(parseAmount('-1.234,5')).toEqual({ kind: 'value', cents: -123450 });
    expect(parseAmount('−7,05 €')).toEqual({ kind: 'value', cents: -705 });
    expect(parseAmount('7,05-')).toEqual({ kind: 'value', cents: -705 });
    expect(parseAmount('0,00 €')).toEqual({ kind: 'value', cents: 0 });
    expect(parseAmount('-0,00')).toEqual({ kind: 'value', cents: 0 });
    expect(parseAmount('1234567')).toEqual({ kind: 'value', cents: 123456700 });
    expect(parseAmount('12.345')).toEqual({ kind: 'value', cents: 1234500 });
    expect(parseAmount('1 234,00 €')).toEqual({ kind: 'value', cents: 123400 });
    expect(parseAmount('')).toEqual({ kind: 'empty' });
    expect(parseAmount(' - ')).toEqual({ kind: 'empty' });
    for (const bad of ['abc', '1,234', '12,345.00', '1.23,00', '€', '#WERT!']) expect([bad, parseAmount(bad).kind]).toEqual([bad, bad === '€' ? 'empty' : 'invalid']);
  });
});

describe('import plan', () => {
  const rows = (() => {
    const r = readCsv(windows1252(SAMPLE));
    if (!r.ok) throw new Error('sample');
    return r.rows;
  })();

  it('proposes columns: sources imported, Total and Delta skipped, existing labels matched', () => {
    const p = payloadOf({ sources: [source('giro', '2020-01-01T00:00:00.000Z', { firstMonth: '2020-02' })] });
    const a = analyseImport(rows, p, CURRENT);
    if (!a.ok) throw new Error(a.problem);
    expect(a.columns.map((c) => [c.header, c.proposed, c.skipReason, c.sourceId])).toEqual([
      ['Giro', 'import', null, 'src-giro'],
      ['Cash', 'import', null, null],
      ['Stock', 'import', null, null],
      ['Total', 'skip', 'total', null],
      ['Delta prev Month', 'skip', 'delta', null],
    ]);
    expect(a.totalColumn).toBe(4);
    expect(a.rows.map((r) => r.month)).toEqual(['2020-01', '2020-02', '2020-03']);
  });

  it('counts new, identical and different values, checks the Total and widens a range', () => {
    const at = '2020-01-01T00:00:00.000Z';
    const p = payloadOf({
      sources: [source('Giro', at, { firstMonth: '2020-02' })],
      balances: [balance('src-giro', '2020-02', 1_200_50, at), balance('src-giro', '2020-03', -100_00, at)],
    });
    const a = analyseImport(rows, p, CURRENT);
    if (!a.ok) throw new Error(a.problem);
    const plan = planImport(a, new Map(), p);
    if (!plan.ok) throw new Error(plan.problem);
    expect(plan).toMatchObject({ firstMonth: '2020-01', lastMonth: '2020-03', months: 3, counts: { new: 7, identical: 1, different: 1 }, totalChecked: true, filledZeros: 1 });
    // March: -150 + 2000 = 1850, the file's Total says 1900
    expect(plan.totalMismatches).toEqual([{ line: 4, month: '2020-03', sum: 1_850_00, total: 1_900_00 }]);
    expect(plan.values.find((v) => v.status === 'different')).toMatchObject({ key: '1:2020-03', cents: -150_00, existing: -100_00 });
    expect(plan.sources.map((s) => [s.label, s.sourceId, s.firstMonth, s.lastMonth, s.widenTo, s.values])).toEqual([
      ['Giro', 'src-giro', '2020-02', null, { firstMonth: '2020-01', lastMonth: null }, 3],
      ['Cash', null, '2020-01', null, null, 3], // March is empty in the file: imported as €0,00
      ['Stock', null, '2020-01', null, null, 3],
    ]);
  });

  it('applies the plan as one change: new sources, widened range, chosen differences', () => {
    const at = '2020-01-01T00:00:00.000Z';
    const p = payloadOf({
      sources: [source('Giro', at, { firstMonth: '2020-02' })],
      balances: [balance('src-giro', '2020-03', -100_00, at)],
    });
    const a = analyseImport(rows, p, CURRENT);
    if (!a.ok) throw new Error(a.problem);
    const plan = planImport(a, new Map(), p);
    if (!plan.ok) throw new Error(plan.problem);
    let n = 0;
    const keep = applyImport(p, plan, new Map(), DEVICE_A, NOW, CURRENT, () => `new-${++n}`);
    expect(keep).toMatchObject({ created: 2, imported: 8, replaced: 0 });
    expect(live<Balance>(keep.payload.balances).find((b) => b.month === '2020-03' && b.sourceId === sourceIdByLabel(keep.payload, 'Cash'))).toMatchObject({ amountCents: 0, origin: 'imported' });
    expect(live<Source>(keep.payload.sources).find((s) => s.id === 'src-giro')).toMatchObject({ firstMonth: '2020-01' });
    const stock = sourceIdByLabel(keep.payload, 'Stock')!;
    expect(live<Balance>(keep.payload.balances).filter((b) => b.sourceId === stock).map((b) => [b.month, b.amountCents, b.origin, b.expression])).toEqual([
      ['2020-01', 2_000_00, 'imported', ''], ['2020-02', 2_100_00, 'imported', ''], ['2020-03', 2_000_00, 'imported', ''],
    ]);
    expect(live<Balance>(keep.payload.balances).find((b) => b.id === 'src-giro:2020-03')!.amountCents).toBe(-100_00);
    const use = applyImport(p, plan, new Map([['1:2020-03', 'use']]), DEVICE_A, NOW, CURRENT, () => `n-${++n}`);
    expect(use.replaced).toBe(1);
    expect(live<Balance>(use.payload.balances).find((b) => b.id === 'src-giro:2020-03')).toMatchObject({ amountCents: -150_00, origin: 'imported', updatedBy: DEVICE_A });
  });

  it('fills empty cells with €0,00, but not outside an existing source’s range', () => {
    const at = '2020-01-01T00:00:00.000Z';
    const p = payloadOf({ sources: [source('Cash', at, { firstMonth: '2020-01', lastMonth: '2020-02' })] });
    const a = analyseImport([['Month', 'Cash', 'New'], ['Jan 2020', '', '5,00'], ['Feb 2020', '1,00', ''], ['Mar 2020', '', '']], p, CURRENT);
    if (!a.ok) throw new Error(a.problem);
    const plan = planImport(a, new Map(), p);
    if (!plan.ok) throw new Error(plan.problem);
    expect(plan.values.map((v) => [v.column, v.month, v.cents])).toEqual([
      [1, '2020-01', 0], [2, '2020-01', 500], [1, '2020-02', 100], [2, '2020-02', 0], [2, '2020-03', 0],
    ]);
    expect(plan.filledZeros).toBe(3);
    expect(plan.sources.find((x) => x.label === 'Cash')!.widenTo).toBeNull();
  });

  it('lets the user switch columns between import and skip', () => {
    const a = analyseImport(rows, payloadOf(), CURRENT);
    if (!a.ok) throw new Error(a.problem);
    const roles = new Map<number, ColumnRole>([[2, 'skip'], [4, 'import']]);
    const plan = planImport(a, roles, payloadOf());
    if (!plan.ok) throw new Error(plan.problem);
    expect(plan.sources.map((s) => s.label)).toEqual(['Giro', 'Stock', 'Total']);
    expect(plan).toMatchObject({ totalChecked: false, totalMismatches: [] });
  });

  it('reports bad rows, cells, duplicate months, duplicate labels and future months', () => {
    const bad = [
      ['Month', 'A', 'a', ''],
      ['Jan 2020', '1,00', 'x', ''],
      ['Summe', '9,00', '', ''],
      ['Feb 2020', '#WERT!', '', ''],
      ['Jan 2027', '1,00', '', ''],
    ];
    const a = analyseImport(bad, payloadOf(), CURRENT);
    if (!a.ok) throw new Error(a.problem);
    expect(a.skippedRows).toEqual([{ line: 3, text: 'Summe', reason: 'not-a-month' }, { line: 5, text: 'Jan 2027', reason: 'future' }]);
    expect(planImport(a, new Map(), payloadOf())).toEqual({ ok: false, problem: 'duplicate-labels', detail: '“A” and “a”' });
    const plan = planImport(a, new Map([[2, 'skip']]), payloadOf());
    if (!plan.ok) throw new Error(plan.problem);
    expect(plan.skippedCells).toEqual([{ line: 4, header: 'A', text: '#WERT!' }]);
    expect(plan.totalChecked).toBe(false);
    expect(analyseImport([['M', 'A'], ['Jan 2020', '1'], ['31.01.2020', '2']], payloadOf(), CURRENT)).toEqual({ ok: false, problem: 'duplicate-months', detail: 'lines 2 and 3' });
    expect(analyseImport([['M', 'Total']], payloadOf(), CURRENT)).toMatchObject({ ok: false, problem: 'no-columns' });
    expect(analyseImport([['M', 'A'], ['x', '1']], payloadOf(), CURRENT)).toMatchObject({ ok: false, problem: 'no-rows' });
  });
});
