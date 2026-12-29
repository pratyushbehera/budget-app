import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { cycle, cardBill } = createRequire(import.meta.url)('../server/utils/cardBill.js');
const card = { statementDay: 15, dueDay: 5 };
const account = { card, openingPaise: 0, createdAt: new Date('2026-01-01T06:00:00Z') };
const bill = (entries, today, extra) => cardBill({ ...account, ...extra }, entries.map(([date, paise]) => ({ date, paise })), today);

test('statement and due dates cross months, years and short months', () => {
  assert.deepEqual(cycle(card, '2026-12-29'), { closedOn: '2026-12-15', nextCloseOn: '2027-01-15', dueDate: '2027-01-05' });
  // The statement day itself still belongs to the open bill.
  assert.equal(cycle(card, '2026-12-15').closedOn, '2026-11-15');
  assert.equal(cycle(card, '2026-12-16').closedOn, '2026-12-15');
  assert.deepEqual(cycle({ statementDay: 31, dueDay: 20 }, '2027-03-01'), { closedOn: '2027-02-28', nextCloseOn: '2027-03-31', dueDate: '2027-03-20' });
  assert.equal(cycle({ statementDay: 31, dueDay: 20 }, '2027-02-10').closedOn, '2027-01-31');
  assert.equal(cycle({ statementDay: 5, dueDay: 25 }, '2026-12-29').dueDate, '2026-12-25');
  assert.equal(cycle({ statementDay: 31, dueDay: 30 }, '2027-02-10').dueDate, '2027-02-28');
});

test('groceries bought this month are paid with next month’s bill', () => {
  const bought = [['2026-11-20', -200000], ['2026-12-15', -50000], ['2026-12-16', -30000]];
  assert.equal(bill(bought, '2026-12-15').billPaise, 0);
  const due = bill(bought, '2026-12-29');
  assert.deepEqual([due.billPaise, due.dueDate, due.overdue], [250000, '2027-01-05', false]);
  assert.equal(bill([...bought, ['2026-12-30', 100000]], '2026-12-31').billPaise, 150000);
  assert.equal(bill([...bought, ['2026-12-30', 260000]], '2026-12-31').billPaise, 0);
  assert.equal(bill(bought, '2027-01-06').overdue, true);
  // A payment before the due date leaves only the newer purchase for the next bill.
  assert.equal(bill([...bought, ['2027-01-05', 250000]], '2027-01-16').billPaise, 30000);
});

test('an opening amount is due now only as far as it was already billed', () => {
  const opening = { openingPaise: -90000, openingBilledPaise: 60000, createdAt: new Date('2026-12-20T06:00:00Z') };
  assert.equal(bill([], '2026-12-29', opening).billPaise, 60000);
  assert.equal(bill([], '2027-01-16', opening).billPaise, 90000);
  assert.equal(bill([['2026-12-10', -1000]], '2026-12-29', { ...opening, openingPaise: 5000 }).billPaise, 0);
});
