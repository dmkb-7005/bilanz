import { auditLine, formatChange, formatPct, formatSigned, prettyExpression, shortDate, trend } from './display';
import { balance } from './testData';

describe('display text', () => {
  it('formats signed changes with a true minus and arrows', () => {
    expect(formatSigned(132750)).toBe('+€1.327,50');
    expect(formatSigned(-43300)).toBe('−€433,00');
    expect(formatSigned(0)).toBe('±€0,00');
    expect(formatChange(132750)).toBe('▲ +€1.327,50');
    expect(formatChange(-43300)).toBe('▼ −€433,00');
    expect(formatChange(0)).toBe('±€0,00');
    expect([5, -5, 0].map(trend)).toEqual(['up', 'down', 'flat']);
  });
  it('formats percentages with a decimal comma', () => {
    expect(formatPct(0.7)).toBe('+0,7 %');
    expect(formatPct(-0.2)).toBe('−0,2 %');
    expect(formatPct(70)).toBe('+70,0 %');
    expect(formatPct(-1)).toBe('−1,0 %');
    expect(formatPct(0)).toBe('±0,0 %');
  });
  it('writes audit lines', () => {
    const at = new Date(2026, 11, 3, 21, 0).toISOString();
    const later = new Date(2026, 11, 4, 9, 0).toISOString();
    const name = (id: string) => (id === 'device-a' ? 'Windows laptop' : 'Android tablet');
    expect(shortDate(at)).toBe('03‑12‑2026');
    const b = balance('s', '2026-11', 1, at);
    expect(auditLine(b, name)).toBe('Entered 03‑12‑2026 · Windows laptop');
    expect(auditLine({ ...b, updatedAt: later, updatedBy: 'device-b' }, name)).toBe('Changed 04‑12‑2026 · Android tablet');
    expect(auditLine({ ...b, origin: 'carried' }, name)).toBe('Carried over 03‑12‑2026 · Windows laptop');
    expect(auditLine({ ...b, origin: 'imported' }, name)).toBe('Imported 03‑12‑2026 · Windows laptop');
  });
});

describe('prettyExpression', () => {
  it('groups thousands and spaces operators', () => {
    expect(prettyExpression('98765+6115,45')).toBe('98.765 + 6.115,45');
    expect(prettyExpression('1200+350,5-49,99')).toBe('1.200 + 350,5 − 49,99');
    expect(prettyExpression('-5*3/2')).toBe('−5 × 3 ÷ 2');
    expect(prettyExpression('1234,5678')).toBe('1.234,5678');
  });
});
