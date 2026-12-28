const assert = require('node:assert/strict');
const { Transaction } = require('../server/models/Budget');
const Account = require('../server/models/Account');
const Category = require('../server/models/Category');
const HistoryBatch = require('../server/models/HistoryBatch');

// Runs last with its own accounts and dates, so it can compare whole reports before and after.
module.exports = async function testHistory({ alex, riya, a, b, category, income, bank, groupId }) {
  const accounts = async () => (await alex('GET', 'v1/accounts')).accounts;
  const account = (await alex('POST', 'v1/accounts', { name: 'Salary', type: 'bank', openingPaise: 1000000 }, 201)).account._id;
  const path = `v1/accounts/${account}/history`;
  await Account.collection.updateOne({ _id: new (Account.base.Types.ObjectId)(account) }, { $set: { createdAt: new Date('2023-06-30T19:00:00Z') } });
  const row = { userId: a.id, paidBy: a.id, category: 'Food', categoryId: category.id, date: '2023-05-10', amount: 500 };
  const add = async (id, patch = {}) => String((await Transaction.create({ ...row, id: `history-${id}`, ...patch }))._id);
  const expense = await add('expense');
  const pay = await add('pay', { category: 'Pay', categoryId: income.id, amount: 1200.5, date: '2023-05-31', paidBy: undefined });
  const edge = await add('edge', { date: '2023-07-01', amount: 1.01 });
  // Everything below must stay out of the list.
  const excluded = [
    await add('late', { date: '2023-07-02' }),
    await add('settled', { kind: 'settlement' }),
    await add('group', { groupId, kind: 'expense', categoryId: undefined, splitDetails: [{ userId: a.id, shareAmount: 500 }] }),
    await add('split', { splitDetails: [{ userId: a.id, shareAmount: 500 }] }),
    await add('taken', { posting: { userId: a.id, accountId: bank, categoryId: category.id, deltaPaise: 0 } }),
  ];
  const strange = await add('strange', { amount: 1.005 });
  const other = await Category.create({ userId: b.id, name: 'Food', type: 'Expense', group: 'Needs' });
  excluded.push(await add('riya', { userId: b.id, paidBy: b.id, categoryId: other.id }));

  const state = async () => JSON.stringify([
    (await accounts()).map(item => [item._id, item.balancePaise]),
    await alex('GET', 'dashboard?month=2023-05'), await alex('GET', 'dashboard?month=2023-06'),
  ]);
  const before = await state();
  // Earlier suites leave older entries behind.
  const listed = async (query = '') => {
    const list = await alex('GET', path + query);
    return { ...list, entries: list.entries.filter(e => e.date >= '2023-05-01') };
  };
  const list = await listed();
  assert.equal(list.cutoff, '2023-07-01');
  assert.deepEqual(list.entries.map(e => [e._id, e.deltaPaise]), [[edge, -101], [pay, 120050], [expense, -50000]]);
  assert.equal(list.needsReview, 1);
  assert.deepEqual((await alex('GET', path + '?month=2023-05')).entries.map(e => e._id), [pay, expense]);
  assert.deepEqual((await alex('GET', path + '?month=2023-07')).entries.map(e => e._id), [edge]);
  assert.deepEqual((await alex('GET', path + '?month=2023-08')).entries, []);
  assert.deepEqual((await listed('?categoryId=' + income.id)).entries.map(e => e._id), [pay]);
  await alex('GET', path + '?month=2023-13', undefined, 400);
  await alex('GET', path + '?categoryId=x', undefined, 400);
  await riya('GET', path, undefined, 404);

  const pick = (...ids) => ids.map(id => ({ id, version: 0 }));
  const body = { requestId: 'one', entries: pick(expense, pay) };
  await riya('POST', path, body, 404);
  for (const patch of [{ requestId: ' ' }, { entries: [] }, { entries: pick(pay, pay) }, { entries: [{ id: pay }] }, { entries: [{ id: { $ne: 1 }, version: 0 }] }])
    await alex('POST', path, { ...body, ...patch }, 400);
  for (const id of [...excluded, strange])
    assert.deepEqual((await alex('POST', path, { requestId: 'bad', entries: pick(expense, id) }, 409)).conflicts, [id]);
  await alex('PUT', 'transactions/history-expense', { notes: 'Edited' });
  assert.deepEqual((await alex('POST', path, body, 409)).conflicts, [expense]);
  assert.equal(await HistoryBatch.countDocuments({ userId: a.id }), 0);
  body.entries = (await listed()).entries.filter(e => e._id !== edge).map(e => ({ id: e._id, version: e.version }));

  const reference = await state();
  const results = await Promise.all(Array.from({ length: 4 }, () => alex('POST', path, body, [200, 201])));
  assert.equal(new Set(results.map(r => r.batch._id)).size, 1);
  const { batch } = await alex('POST', path, body);
  assert.deepEqual([batch.count, batch.linked, batch.totalPaise], [2, 2, 70050]);
  assert.equal(await state(), reference);
  assert.equal(JSON.parse(before)[0].find(([id]) => id === account)[1], 1000000);
  await alex('POST', path, { ...body, entries: pick(edge) }, 409);
  assert.deepEqual((await listed()).entries.map(e => e._id), [edge]);
  const shown = (await alex('GET', 'transactions?month=2023-05')).find(tx => tx._id === expense);
  assert.equal(shown.accountId, account);
  console.log('PASS linked history: eligibility, ownership, stale rows, retries, unchanged balance and reports');

  const balance = async (id = account) => (await accounts()).find(item => item._id === id).balancePaise;
  const bankBalance = await balance(bank);
  await alex('PUT', 'transactions/history-expense', { amount: 600, notes: 'Later edit' });
  await alex('PUT', 'transactions/history-pay', { categoryId: category.id });
  assert.equal(await balance(), 1000000);
  await alex('PUT', 'transactions/history-pay', { accountId: bank });
  assert.equal(await balance(bank), bankBalance);
  const statement = { accountId: account, confirm: false, rows: [{ date: '2023-05-10', units: -60000, notes: 'Shop', reference: 'x1' }] };
  assert.deepEqual((await alex('POST', 'v1/imports', statement)).statuses, ['possible']);

  const second = (await alex('POST', path, { requestId: 'two', entries: pick(edge) }, 201)).batch;
  await alex('DELETE', 'transactions/history-edge');
  assert.equal(await balance(), 1000000);
  assert.equal((await alex('PUT', `${path}/batches/${second._id}/undo`)).conflicts.deleted, 1);

  const undo = `${path}/batches/${batch._id}/undo`;
  await riya('PUT', undo, undefined, 404);
  const undone = await alex('PUT', undo);
  assert.equal(undone.restored, 1);
  assert.deepEqual(undone.conflicts.moved.map(tx => [tx._id, tx.accountId]), [[pay, bank]]);
  assert.equal((await alex('PUT', undo)).restored, 0);
  const restored = await Transaction.findById(expense).select('+posting');
  assert.deepEqual([restored.posting, restored.amount, restored.notes], [undefined, 600, 'Later edit']);
  assert.equal(await balance(), 1000000);
  assert.equal((await alex('POST', path, body)).batch.linked, 0, 'A late retry must not relink an undone batch');
  assert.deepEqual((await alex('GET', `${path}/batches`)).batches.map(item => [item._id, item.linked, !!item.undoneAt]),
    [[second._id, 0, true], [batch._id, 0, true]]);
  await riya('GET', `${path}/batches`, undefined, 404);

  // Finish a batch that stopped after it was recorded but before its rows were written.
  const { __v } = await Transaction.findById(expense);
  const entries = [{ id: expense, version: __v }];
  await HistoryBatch.create({ userId: a.id, accountId: account, requestId: 'crash', totalPaise: -60000,
    entries: [{ transactionId: expense, version: __v }] });
  assert.equal((await alex('POST', path, { requestId: 'crash', entries })).batch.linked, 1);

  // An edit and an undo at once end in one of two clean states, never a half-written row.
  const [current] = (await alex('GET', `${path}/batches`)).batches;
  await Promise.all([alex('PUT', 'transactions/history-expense', { amount: 700 }, [200, 409]),
    alex('PUT', `${path}/batches/${current._id}/undo`)]);
  assert.equal(await balance(), 1000000);
  assert.equal((await Transaction.findById(expense).select('+posting')).posting, undefined);

  // Rows written before versioning have no __v.
  await Transaction.collection.updateOne({ id: 'history-expense' }, { $unset: { __v: 1 } });
  assert.equal((await alex('POST', path, { requestId: 'legacy', entries: pick(expense) }, 201)).batch.linked, 1);
  assert.equal(await balance(), 1000000);
  console.log('PASS linked history: later edits, moves, deletion, imports, undo conflicts and interrupted retries');
};
