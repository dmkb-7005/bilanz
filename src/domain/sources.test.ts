import { addSource, canDeleteSource, deleteSource, isActive, labelKey, moveSource, nextColor, sortedSources, updateSource, validateSource, type SourceInput } from './sources';
import { isTombstone, SOURCE_COLORS } from './records';
import { balance, DEVICE_A, DEVICE_B, payloadOf, source } from './testData';

const NOW = new Date('2026-12-03T20:00:00.000Z');
const LATER = new Date('2026-12-03T20:00:05.000Z');
const input = (label: string, extra: Partial<SourceInput> = {}): SourceInput => ({ label, color: '#3D9BFF', firstMonth: '2020-01', lastMonth: null, note: '', ...extra });

describe('labels', () => {
  it('compares ignoring case, accents and spaces', () => {
    expect(labelKey('  Konto  Ä ')).toBe(labelKey('konto a'));
    expect(labelKey('Cash')).not.toBe(labelKey('Cash 2'));
  });
});

describe('validateSource', () => {
  const p = payloadOf({ sources: [source('Cash', '2026-01-01T00:00:00.000Z')] });
  it('trims and accepts a valid source', () => {
    expect(validateSource(p, input('  ING   Giro '), null)).toEqual({ ok: true, value: input('ING Giro') });
  });
  it('requires a unique label', () => {
    expect(validateSource(p, input('cash'), null)).toMatchObject({ ok: false, errors: { label: 'Another source has this label' } });
    expect(validateSource(p, input('Cash'), 'src-cash')).toMatchObject({ ok: true });
    expect(validateSource(p, input(''), null)).toMatchObject({ ok: false, errors: { label: 'Enter a label' } });
    expect(validateSource(p, input('x'.repeat(61)), null)).toMatchObject({ ok: false });
  });
  it('checks the months', () => {
    expect(validateSource(p, input('A', { firstMonth: '' }), null)).toMatchObject({ ok: false, errors: { firstMonth: 'Choose the first month' } });
    expect(validateSource(p, input('A', { firstMonth: '2024-05', lastMonth: '2024-04' }), null)).toMatchObject({ ok: false, errors: { lastMonth: 'Can’t be before the first month' } });
  });
  it('refuses a range that would leave values outside it', () => {
    const at = '2026-01-01T00:00:00.000Z';
    const q = payloadOf({ sources: [source('Giro', at)], balances: [balance('src-giro', '2019-12', 1, at), balance('src-giro', '2020-01', 1, at), balance('src-giro', '2020-03', 1, at)] });
    expect(validateSource(q, input('Giro', { firstMonth: '2020-02' }), 'src-giro')).toMatchObject({ ok: false, errors: { range: '2 values are outside this range: 2019-12 … 2020-01' } });
    expect(validateSource(q, input('Giro', { firstMonth: '2019-01', lastMonth: '2020-02' }), 'src-giro')).toMatchObject({ ok: false, errors: { range: '1 value is outside this range: 2020-03' } });
  });
});

describe('editing sources', () => {
  it('adds at the end of the list with audit fields', () => {
    const a = addSource(payloadOf(), input('Giro'), DEVICE_A, NOW, 'g');
    const b = addSource(a.payload, input('Cash'), DEVICE_B, LATER, 'c');
    expect(sortedSources(b.payload).map((s) => s.label)).toEqual(['Giro', 'Cash']);
    expect(b.source).toMatchObject({ order: 2, createdBy: DEVICE_B, updatedBy: DEVICE_B, createdAt: LATER.toISOString() });
  });
  it('keeps createdAt/By on update and moves updatedAt forward', () => {
    const a = addSource(payloadOf(), input('Giro'), DEVICE_A, NOW, 'g').payload;
    const u = updateSource(a, 'g', input('Giro 2', { lastMonth: '2024-08' }), DEVICE_B, NOW);
    expect(u.sources[0]).toMatchObject({ label: 'Giro 2', lastMonth: '2024-08', createdBy: DEVICE_A, updatedBy: DEVICE_B, updatedAt: '2026-12-03T20:00:00.001Z' });
  });
  it('deletes only without values, with undo', () => {
    const at = '2026-01-01T00:00:00.000Z';
    const p = payloadOf({ sources: [source('Giro', at), source('Cash', at)], balances: [balance('src-giro', '2020-01', 1, at)] });
    expect(canDeleteSource(p, 'src-giro')).toBe(false);
    expect(() => deleteSource(p, 'src-giro', DEVICE_A, NOW)).toThrow();
    const d = deleteSource(p, 'src-cash', DEVICE_A, NOW);
    expect(isTombstone(d.payload.sources[1]!)).toBe(true);
    const back = d.undo(d.payload, LATER);
    expect(back.sources[1]).toMatchObject({ label: 'Cash', createdAt: at, updatedAt: LATER.toISOString() });
  });
  it('moves a source and touches only the two that swapped', () => {
    let p = payloadOf();
    for (const [id, l] of [['a', 'A'], ['b', 'B'], ['c', 'C']] as const) p = addSource(p, input(l), DEVICE_A, NOW, id).payload;
    const moved = moveSource(p, 'c', -1, DEVICE_B, LATER);
    expect(sortedSources(moved).map((s) => s.id)).toEqual(['a', 'c', 'b']);
    expect(moved.sources.filter((s) => s.updatedAt === LATER.toISOString()).map((s) => s.id).sort()).toEqual(['b', 'c']);
    expect(moveSource(p, 'a', -1, DEVICE_B, LATER)).toBe(p);
  });
  it('picks the first unused colour', () => {
    expect(nextColor(payloadOf())).toBe(SOURCE_COLORS[0]);
    const p = addSource(payloadOf(), input('A', { color: SOURCE_COLORS[0] }), DEVICE_A, NOW, 'a').payload;
    expect(nextColor(p)).toBe(SOURCE_COLORS[1]);
  });
  it('knows the active range', () => {
    const s = { firstMonth: '2020-03', lastMonth: '2024-08' };
    expect(['2020-02', '2020-03', '2024-08', '2024-09'].map((m) => isActive(s, m))).toEqual([false, true, true, false]);
    expect(isActive({ firstMonth: '2020-03', lastMonth: null }, '2099-01')).toBe(true);
  });
});
