import { applyRestore, planRestore } from './restore';
import { isTombstone } from './records';
import { balance, DEVICE_B, payloadOf, source } from './testData';

const t = (s: number) => new Date(Date.parse('2026-12-01T00:00:00.000Z') + s * 1000).toISOString();
const NOW = new Date('2026-12-03T12:00:00.000Z');

describe('restore', () => {
  const giro = source('Giro', t(1));
  const cash = source('Cash', t(2));
  const backup = payloadOf({ sources: [giro], balances: [balance(giro.id, '2026-10', 100, t(3))] });

  it('says what changes', () => {
    const current = payloadOf({
      sources: [giro, cash],
      balances: [balance(giro.id, '2026-10', 999, t(9)), balance(giro.id, '2026-11', 5, t(9))],
    });
    expect(planRestore(current, backup)).toMatchObject({ removed: 2, added: 0, reverted: 1, same: false });
    expect(planRestore(backup, structuredClone(backup))).toMatchObject({ same: true });
  });

  it('makes the data equal to the backup with fresh timestamps, so it wins the merge everywhere', () => {
    const current = payloadOf({ sources: [giro, cash], balances: [balance(giro.id, '2026-10', 999, t(9))] });
    const result = applyRestore(current, backup, NOW, DEVICE_B);
    const cashNow = result.sources.find((s) => s.id === cash.id)!;
    expect(isTombstone(cashNow)).toBe(true);
    expect(cashNow.updatedAt > cash.updatedAt).toBe(true);
    const value = result.balances.find((b) => b.id === `${giro.id}:2026-10`)!;
    expect(value).toMatchObject({ amountCents: 100, updatedBy: DEVICE_B, updatedAt: NOW.toISOString() });
    // unchanged records stay as they are
    expect(result.sources.find((s) => s.id === giro.id)).toEqual(giro);
  });
});
