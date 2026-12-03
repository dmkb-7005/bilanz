import { mergePayloads } from './merge';
import { balance, DEVICE_B, payloadOf, source, tombstone } from './testData';

const t = (s: number) => new Date(Date.parse('2026-12-01T00:00:00.000Z') + s * 1000).toISOString();

describe('merge', () => {
  it('takes records that exist on one side only', () => {
    const a = source('A', t(1));
    const b = source('B', t(2));
    const r = mergePayloads(payloadOf({ sources: [a] }), payloadOf({ sources: [b] }));
    expect(r.merged.sources.map((s) => s.id)).toEqual([a.id, b.id]);
    expect(r).toMatchObject({ localChanged: true, remoteChanged: true });
  });
  it('lets the later edit win, per collection', () => {
    const old = balance('src-a', '2026-11', 100, t(1));
    const newer = balance('src-a', '2026-11', 200, t(5), DEVICE_B);
    const r = mergePayloads(payloadOf({ balances: [newer] }), payloadOf({ balances: [old] }));
    expect(r.merged.balances).toEqual([newer]);
    expect(r).toMatchObject({ localChanged: false, remoteChanged: true });
  });
  it('lets a later deletion win over an earlier edit, and a later edit over an earlier deletion', () => {
    const edit = source('A', t(1));
    expect(mergePayloads(payloadOf({ sources: [edit] }), payloadOf({ sources: [tombstone(edit.id, t(2))] })).merged.sources).toEqual([tombstone(edit.id, t(2))]);
    const later = source('A', t(3), { label: 'A2' });
    expect(mergePayloads(payloadOf({ sources: [later] }), payloadOf({ sources: [tombstone(edit.id, t(2))] })).merged.sources).toEqual([later]);
  });
  it('breaks equal timestamps the same way on both sides', () => {
    const x = source('A', t(1), { note: 'x' });
    const y = source('A', t(1), { note: 'y' });
    const one = mergePayloads(payloadOf({ sources: [x] }), payloadOf({ sources: [y] })).merged.sources;
    const two = mergePayloads(payloadOf({ sources: [y] }), payloadOf({ sources: [x] })).merged.sources;
    expect(one).toEqual(two);
  });
  it('reports no change for identical copies', () => {
    const p = payloadOf({ sources: [source('A', t(1))], devices: [{ id: 'd', name: 'Laptop', updatedAt: t(0) }] });
    expect(mergePayloads(p, structuredClone(p))).toMatchObject({ localChanged: false, remoteChanged: false });
  });
});
