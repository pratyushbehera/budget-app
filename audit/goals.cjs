const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const User = require('../server/models/User');
const Transfer = require('../server/models/Transfer');
const { Contribution } = require('../server/models/Goal');
const { Transaction } = require('../server/models/Budget');

module.exports = async function testGoals({ api }) {
  const people = await Promise.all(['Priya', 'Qadir'].map(firstName => User.create({
    firstName, lastName: 'Example', email: firstName + '@goal.test', password: randomUUID() })));
  const [priya, qadir] = people.map(api);
  const base = 'v1/goals';
  const transactions = await Transaction.countDocuments();
  const trip = { name: ' Japan ', targetPaise: 100001, dueMonth: '2030-02' };
  for (const bad of [{ name: ' ' }, { name: 'x'.repeat(81) }, { targetPaise: 0 }, { targetPaise: 1.5 }, { targetPaise: '5' }, { targetPaise: 1e13 },
    { dueMonth: '2030-13' }, { dueMonth: null }]) await priya('POST', base, { ...trip, ...bad }, 400);
  await priya('POST', base, undefined, 400);
  const { goal } = await priya('POST', base, trip, 201);
  assert.equal(goal.name, 'Japan');
  await priya('POST', base, trip, 409);
  await qadir('POST', base, trip, 201);
  const path = `${base}/${goal._id}`, entries = `${path}/contributions`;
  const saved = async () => (await priya('GET', base)).goals.find(item => item._id === goal._id)?.savedPaise;
  const history = async () => (await priya('GET', entries)).contributions;

  const first = { amountPaise: 33334, date: '2026-01-31', requestId: randomUUID() };
  for (const bad of [{ amountPaise: 0 }, { amountPaise: -5 }, { amountPaise: 0.1 }, { date: '2026-02-30' }, { date: '2026-1-1' }, { date: '2999-01-01' }, { requestId: '' }])
    await priya('POST', entries, { ...first, ...bad }, 400);
  await Promise.all(Array.from({ length: 5 }, () => priya('POST', entries, first, 201)));
  assert.equal(await saved(), 33334);
  await priya('POST', entries, { ...first, amountPaise: 1 }, 409);
  await priya('POST', entries, { amountPaise: 1, date: '2026-02-01', requestId: randomUUID() }, 201);
  assert.deepEqual((await history()).map(item => item.amountPaise), [1, 33334]);
  const [, older] = await history();
  await priya('PUT', `${entries}/${older._id}`, { amountPaise: 20000, date: '2026-03-01' });
  assert.deepEqual((await history()).map(item => [item.amountPaise, item.date]), [[20000, '2026-03-01'], [1, '2026-02-01']]);
  assert.equal(await saved(), 20001);

  // Nobody else can see or change it.
  for (const [method, route, body] of [['PUT', path, trip], ['DELETE', path], ['GET', entries], ['POST', entries, { ...first, requestId: randomUUID() }],
    ['PUT', `${entries}/${older._id}`, { amountPaise: 1, date: '2026-01-01' }], ['DELETE', `${entries}/${older._id}`]]) await qadir(method, route, body, 404);
  await priya('GET', `${base}/nope/contributions`, undefined, 404);
  assert.deepEqual((await qadir('GET', base)).goals.map(item => item.savedPaise), [0]);

  // An optional transfer moves both balances once and stays in step with the contribution.
  const account = async (client, name, type, more) => (await client('POST', 'v1/accounts', { name, type, openingPaise: 50000, ...more }, 201)).account._id;
  const bank = await account(priya, 'Bank', 'bank'), pot = await account(priya, 'Pot', 'wallet');
  const card = await account(priya, 'Card', 'card', { openingPaise: 0, card: { statementDay: 1, dueDay: 20 } });
  const foreign = await account(qadir, 'Cash', 'cash');
  const balances = async () => (await priya('GET', 'v1/accounts')).accounts.filter(item => item._id !== card).map(item => item.balancePaise).sort();
  const moved = move => ({ amountPaise: 5000, date: '2026-03-02', requestId: randomUUID(), move });
  await priya('POST', entries, moved({ from: bank, to: bank }), 400);
  await priya('POST', entries, moved({ from: bank, to: card }), 400);
  await priya('POST', entries, moved({ from: bank }), 400);
  await priya('POST', entries, moved({ from: bank, to: foreign }), 404);
  const body = moved({ from: bank, to: pot });
  await Promise.all(Array.from({ length: 4 }, () => priya('POST', entries, body, 201)));
  assert.deepEqual([await saved(), ...await balances()], [25001, 45000, 55000]);
  const linked = (await history())[0];
  await priya('PUT', `${entries}/${linked._id}`, { amountPaise: 1, date: '2026-03-02' }, 409);
  await priya('PUT', `${entries}/${linked._id}`, { amountPaise: 5000, date: '2026-03-03' });
  await priya('DELETE', `${entries}/${linked._id}`);
  assert.deepEqual([await saved(), ...await balances()], [20001, 50000, 50000]);

  await priya('POST', entries, moved({ from: bank, to: pot }), 201);
  const { transfers } = await priya('GET', 'v1/accounts/transfers');
  await priya('PUT', `v1/accounts/transfers/${transfers[0]._id}/reverse`);
  assert.deepEqual([await saved(), (await history()).length], [20001, 2]);

  // Stopped before the transfer was written: nothing counts until the same request completes it.
  const half = moved({ from: bank, to: pot });
  await Contribution.create({ ...half, userId: people[0].id, goalId: goal._id });
  assert.equal(await saved(), 20001);
  await priya('POST', entries, half, 201);
  assert.deepEqual([await saved(), ...await balances()], [25001, 45000, 55000]);

  await priya('PUT', path, { name: 'Kyoto', targetPaise: 200000 });
  const edited = (await priya('GET', base)).goals[0];
  assert.deepEqual([edited.name, edited.targetPaise, edited.dueMonth], ['Kyoto', 200000, undefined]);
  const kept = await Transfer.countDocuments({ userId: people[0].id });
  await priya('DELETE', path);
  assert.deepEqual((await priya('GET', base)).goals, []);
  assert.equal(await Contribution.countDocuments({ goalId: goal._id }), 0);
  assert.equal(await Transfer.countDocuments({ userId: people[0].id }), kept);
  assert.deepEqual(await balances(), [45000, 55000]);
  assert.equal(await Transaction.countDocuments(), transactions);
  console.log('PASS goals: contributions once, corrections, ownership, optional transfers in step and no spending');
};
