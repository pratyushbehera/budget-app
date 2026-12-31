const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { Transaction } = require('../server/models/Budget');
const Group = require('../server/models/Group');
const GroupActivity = require('../server/models/GroupActivity');
const Notification = require('../server/models/Notification');
const RepaymentPosting = require('../server/models/RepaymentPosting');
const User = require('../server/models/User');
const { recordedMoney } = require('../server/utils/statementMatches');
const Account = require('../server/models/Account');

// Two people who share several groups, with a third member who must see only their own group.
module.exports = async function testSettleAll({ api }) {
  const people = await Promise.all(['Dev', 'Esha', 'Farid'].map(firstName => User.create({
    firstName, lastName: 'Example', email: firstName + '@all.test', password: randomUUID() })));
  const [d, e, f] = people;
  const [dev, esha, farid] = people.map(api);
  const member = user => ({ userId: user.id, email: user.email, status: 'accepted' });
  const make = (name, users) => Group.create({ name, createdBy: users[0].id, members: users.map(member) });
  const goa = await make('Goa', [d, e, f]), flat = await make('Flat', [d, e]), office = await make('Office', [e, f]);
  let next = 0;
  const spend = (group, paidBy, shares) => Transaction.create({ id: 'all-' + next++, userId: paidBy.id, paidBy: paidBy.id,
    groupId: group.id, date: '2026-02-01', category: 'Dinner', amount: shares.reduce((sum, [, n]) => sum + n, 0),
    splitDetails: shares.map(([user, shareAmount]) => ({ userId: user.id, email: user.email, shareAmount })) });
  await spend(goa, e, [[d, 500.25], [e, 100], [f, 50]]);
  await spend(flat, d, [[d, 10], [e, 200]]);
  await spend(office, e, [[f, 70]]);
  const invited = await make('Invited', [e]);
  await Group.updateOne({ _id: invited.id }, { $push: { members: { userId: d.id, email: d.email, status: 'pending' } } });

  const balances = 'groups/balances';
  const seen = async client => (await client('GET', balances)).people.map(p => [p.name, p.netPaise, p.groups.map(g => [g.name, g.deltaPaise])]);
  assert.deepEqual(await seen(dev), [['Esha', -30025, [['Goa', -50025], ['Flat', 20000]]]]);
  assert.deepEqual(await seen(esha), [['Dev', 30025, [['Goa', 50025], ['Flat', -20000]]], ['Farid', 12000, [['Goa', 5000], ['Office', 7000]]]]);

  const legs = [{ groupId: goa.id, deltaPaise: -50025 }, { groupId: flat.id, deltaPaise: 20000 }];
  const settle = `${balances}/${e.id}/settle`;
  const pay = { id: randomUUID(), legs };
  await esha('POST', `${balances}/${d.id}/settle`, { id: randomUUID(), legs: legs.map(l => ({ ...l, deltaPaise: -l.deltaPaise })) }, 403);
  for (const bad of [{ legs }, { id: 'x', legs }, { ...pay, legs: [] }, { ...pay, legs: [legs[0], legs[0]] },
    { ...pay, legs: [{ groupId: { $ne: 1 }, deltaPaise: -1 }] }, { ...pay, legs: [{ groupId: goa.id, deltaPaise: -0.5 }] }])
    await dev('POST', settle, bad, 400);
  await dev('POST', `${balances}/${d.id}/settle`, pay, 400);
  await dev('POST', settle, { ...pay, legs: [legs[0]] }, 409);
  await dev('POST', settle, { ...pay, legs: [{ ...legs[0], deltaPaise: -50026 }, legs[1]] }, 409);
  await farid('POST', settle, pay, 409);
  assert.equal(await Transaction.countDocuments({ 'batch.id': pay.id }), 0);

  const account = async (client, name) => (await client('POST', 'v1/accounts', { name, type: 'bank', openingPaise: 100000 }, 201)).account._id;
  const devBank = await account(dev, 'Bank'), eshaBank = await account(esha, 'Secret bank');
  const cash = async client => (await client('GET', 'v1/accounts')).accounts[0].balancePaise;
  const results = await Promise.all(Array.from({ length: 5 }, () => dev('POST', settle, pay)));
  assert.equal(new Set(results.map(r => r.transactionId)).size, 1);
  assert.equal(results[0].paidPaise, 30025);
  await dev('POST', settle, { ...pay, legs: [{ ...legs[0], deltaPaise: -50026 }, legs[1]] }, 409);
  await farid('POST', settle, pay, 409);
  assert.equal(await Transaction.countDocuments({ 'batch.id': pay.id }), 2);
  assert.equal(await GroupActivity.countDocuments({ groupId: { $in: [goa.id, flat.id] }, type: 'settle' }), 2);
  const [note, ...extra] = await Notification.find({ recipient: e.id, title: 'All settled up' });
  assert.equal(extra.length, 0);
  assert.match(note.message, /₹300\.25.*2 shared groups/);
  assert.deepEqual(await seen(dev), []);
  assert.deepEqual((await dev('GET', `groups/${goa.id}/summary`)).rawBalances, { [d.id]: 0, [e.id]: 50, [f.id]: -50 });
  assert.deepEqual((await dev('GET', `groups/${flat.id}/summary`)).rawBalances, { [d.id]: 0, [e.id]: 0 });
  const shown = JSON.stringify([await farid('GET', `groups/${goa.id}/transactions`), await farid('GET', `groups/${goa.id}/activity`)]);
  assert.ok(!shown.includes('batch') && !shown.includes('30025') && !shown.includes('Flat'), 'Other members must not see the wider payment');
  console.log('PASS settle all: net amount, every shared group cleared once, stale amounts and strangers refused');

  // One payment is one account entry for each side, from whichever group it is opened.
  const path = 'v1/accounts/repayments';
  const [mine, ...rest] = (await dev('GET', path)).repayments;
  assert.equal(rest.length, 0);
  assert.deepEqual([mine.deltaPaise, mine.canReverse, mine.across.length], [-30025, true, 2]);
  const [inFlat] = (await esha('GET', `${path}?groupId=${flat.id}`)).repayments;
  const [inGoa] = (await esha('GET', `${path}?groupId=${goa.id}`)).repayments;
  assert.deepEqual([inFlat.deltaPaise, inGoa.deltaPaise, inFlat.canReverse], [30025, 30025, false]);
  await dev('PUT', `${path}/${results[0].transactionId}`, { accountId: devBank });
  await esha('PUT', `${path}/${inFlat._id}`, { accountId: eshaBank });
  await esha('PUT', `${path}/${inGoa._id}`, { accountId: eshaBank });
  assert.deepEqual([await cash(dev), await cash(esha)], [69975, 130025]);
  assert.equal(await RepaymentPosting.countDocuments({ userId: e.id }), 1);
  assert.ok(!JSON.stringify(await dev('GET', path)).includes(eshaBank));
  const today = new Date().toISOString().slice(0, 10);
  const recorded = await recordedMoney(e.id, await Account.findById(eshaBank), [{ date: today }], new Map());
  assert.deepEqual(recorded.filter(row => row.kind === 'repayment').map(row => row.units), [30025]);

  const flatRow = (await Transaction.findOne({ 'batch.id': pay.id, groupId: flat.id })).id;
  const reverse = `groups/${flat.id}/settlements/${encodeURIComponent(flatRow)}/reverse`;
  await esha('PUT', reverse, undefined, 403);
  await farid('PUT', reverse, undefined, 404);
  await Promise.all(Array.from({ length: 3 }, () => dev('PUT', reverse)));
  assert.deepEqual((await seen(dev))[0].slice(0, 2), ['Esha', -30025]);
  assert.equal(await GroupActivity.countDocuments({ groupId: { $in: [goa.id, flat.id] }, type: 'settle_reversed' }), 2);
  assert.equal(await Notification.countDocuments({ recipient: e.id, title: 'Repayment reversed' }), 1);
  await dev('POST', settle, pay);
  assert.equal((await seen(dev)).length, 1, 'A late retry must not settle again');
  await esha('PUT', `${path}/${inFlat._id}`, { accountId: null });
  assert.equal(await cash(esha), 100000);
  console.log('PASS settle all: one private account entry per side, statement matching and full reversal');

  // A retry finishes an interrupted payment.
  const again = { id: randomUUID(), legs };
  await dev('POST', settle, again);
  await Transaction.deleteOne({ 'batch.id': again.id, 'batch.lead': false });
  assert.equal((await seen(dev)).length, 1);
  await dev('POST', settle, again);
  assert.deepEqual(await seen(dev), []);

  // Equal amounts cancel out with no money moved, and a group on hold is left alone.
  const trek = await make('Trek', [d, e]);
  await spend(trek, d, [[e, 40]]);
  await spend(flat, e, [[d, 40]]);
  const held = await make('Held', [d, e]);
  await Transaction.create({ id: 'all-held', userId: d.id, paidBy: d.id, groupId: held.id, date: '2026-02-01', category: 'Dinner',
    amount: 100, splitDetails: [{ userId: e.id, shareAmount: 60 }] });
  const { people: [even], review } = await esha('GET', balances).then(r => ({ ...r, people: r.people.filter(p => p.name === 'Dev') }));
  assert.deepEqual([even.netPaise, review.map(g => g.name)], [0, ['Held']]);
  const cancelled = await esha('POST', `${balances}/${d.id}/settle`, { id: randomUUID(),
    legs: even.groups.map(({ groupId, deltaPaise }) => ({ groupId, deltaPaise })) });
  assert.equal(cancelled.paidPaise, 0);
  await esha('PUT', `${path}/${cancelled.transactionId}`, { accountId: eshaBank }, 400);
  assert.deepEqual(await seen(dev), []);
  console.log('PASS settle all: interrupted payment, amounts that cancel out and a group on hold');
};
