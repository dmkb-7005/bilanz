import { changed, created, deleted, undeleted, upsert } from './audit';
import type { MonthNote } from './records';

const NOW = new Date('2026-12-03T20:00:00.000Z');

describe('audit fields', () => {
  it('stamps create, change, delete and undo', () => {
    const n = created<MonthNote>({ id: '2026-11', text: 'a' }, 'd1', NOW);
    expect(n).toEqual({ id: '2026-11', text: 'a', createdAt: NOW.toISOString(), createdBy: 'd1', updatedAt: NOW.toISOString(), updatedBy: 'd1' });
    const c = changed(n, { text: 'b' }, 'd2', NOW);
    expect(c).toMatchObject({ text: 'b', createdBy: 'd1', updatedBy: 'd2', updatedAt: '2026-12-03T20:00:00.001Z' });
    const d = deleted(c, 'd3', NOW);
    expect(d).toEqual({ id: '2026-11', deleted: true, updatedAt: '2026-12-03T20:00:00.002Z', updatedBy: 'd3' });
    expect(undeleted(c, d, 'd1', NOW)).toMatchObject({ text: 'b', createdBy: 'd1', updatedAt: '2026-12-03T20:00:00.003Z', updatedBy: 'd1' });
  });
  it('upserts by id', () => {
    expect(upsert([{ id: 'a', v: 1 }], { id: 'a', v: 2 })).toEqual([{ id: 'a', v: 2 }]);
    expect(upsert([{ id: 'a', v: 1 }], { id: 'b', v: 2 })).toHaveLength(2);
  });
});
