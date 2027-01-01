import test from 'node:test';
import assert from 'node:assert/strict';
import { cashAlert, closedLate, staleSession } from '../src/money.ts';
import { DEFAULT_HOURS, emptyData, type Data } from '../src/domain.ts';
// Lima is UTC-5. 2026-12-28 is Monday.
const at = (local: string) => new Date(local + ':00-05:00');
const opened = (local: string) =>
  ({ ...emptyData, cash_sessions: [{ opened_at: at(local).toISOString(), closed_at: null }] }) as unknown as Data;
test('the register reminder follows the closing time and the local day', () => {
  const close = DEFAULT_HOURS[0]!.close;
  const before = (min: number) => {
    const t = Number(close.slice(0, 2)) * 60 + Number(close.slice(3)) - min;
    return '2026-12-28T' + String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0');
  };
  const data = opened('2026-12-28T09:00');
  assert.equal(cashAlert(emptyData, DEFAULT_HOURS, at(before(0))), null);
  assert.equal(cashAlert(data, DEFAULT_HOURS, at(before(31))), null);
  assert.equal(cashAlert(data, DEFAULT_HOURS, at(before(30))), 'closing');
  assert.equal(cashAlert(data, DEFAULT_HOURS, at('2026-12-28T23:59')), 'closing');
  assert.equal(cashAlert(data, DEFAULT_HOURS, at('2026-12-29T00:00')), 'stale');
  assert.equal(staleSession(data, at('2026-12-28T23:59')), null);
});
test('a register closed on another day is marked', () => {
  const s = (o: string, c: string | null) => ({ opened_at: at(o).toISOString(), closed_at: c && at(c).toISOString() });
  assert.equal(closedLate(s('2026-12-28T09:00', '2026-12-28T23:30')), false);
  assert.equal(closedLate(s('2026-12-28T09:00', '2026-12-29T08:00')), true);
  assert.equal(closedLate(s('2026-12-28T09:00', null)), false);
});
