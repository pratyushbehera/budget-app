const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { Transaction } = require('../server/models/Budget');
const Account = require('../server/models/Account');
const Group = require('../server/models/Group');
const GroupActivity = require('../server/models/GroupActivity');
const Notification = require('../server/models/Notification');
const RepaymentPosting = require('../server/models/RepaymentPosting');
const User = require('../server/models/User');

// Two participants and an unrelated third user, each with their own accounts.
module.exports = async function testRepayments({ api }) {
  const people = await Promise.all(['Asha', 'Bala', 'Chitra'].map(firstName => User.create({
    firstName, lastName: 'Example', email: firstName + '@repay.test', password: randomUUID() })));
  const [a, b, c] = people;
  const [asha, bala, chitra] = people.map(api);
  const base = 'v1/accounts', path = base + '/repayments';
  const open = async (client, name) => (await client('POST', base, { name, type: 'bank', openingPaise: 100000 }, 201)).account._id;
  const [ashaBank, ashaCash, balaBank, chitraBank] = [await open(asha, 'Bank'), await open(asha, 'Cash'),
    await open(bala, 'Secret savings'), await open(chitra, 'Bank')];
  const balances = async client => (await client('GET', base)).accounts
    .sort((x, y) => x.createdAt.localeCompare(y.createdAt)).map(item => item.balancePaise);

  const member = user => ({ userId: user.id, email: user.email, status: 'accepted' });
  const group = await Group.create({ name: 'Flat', createdBy: b.id, members: [member(a), member(b)] });
  const g = 'groups/' + group.id;
  await bala('POST', 'transactions', { id: 'repay-rent', date: '2026-02-01', amount: 1000, groupId: group.id, paidBy: b.id,
    splitDetails: [a, b].map(user => ({ userId: user.id, shareAmount: 500 })) }, 201);
  const debt = async () => (await asha('GET', g + '/summary')).rawBalances;
  const reports = async () => JSON.stringify(await Promise.all([asha, bala].flatMap(client =>
    [client('GET', 'dashboard?month=2026-02'), client('GET', 'dashboard'), client('GET', 'transactions')])));
  const before = await reports();

  // A ₹300 partial repayment, sent several times at once.
  const pay = { id: 'repay-1', from: a.id, to: b.id, amount: 300 };
  const settle = g + '/settle';
  const sent = await Promise.all(Array.from({ length: 5 }, () => asha('POST', settle, pay)));
  assert.equal(new Set(sent.map(tx => tx._id)).size, 1);
  const tx = sent[0]._id;
  await asha('POST', settle, pay);
  await asha('POST', settle, { ...pay, amount: 200 }, 409);
  await asha('POST', settle, { ...pay, id: 'repay-rent' }, 409);
  await asha('POST', settle, { ...pay, id: { $ne: 1 } }, 400);
  await asha('POST', settle, { ...pay, id: 'repay-over', amount: 200.01 }, 400);
  await chitra('POST', settle, pay, 403);
  await chitra('POST', settle, { ...pay, from: c.id }, 403);
  assert.deepEqual(await debt(), { [a.id]: -200, [b.id]: 200 });
  assert.equal(await GroupActivity.countDocuments({ groupId: group.id, type: 'settle' }), 1);
  assert.equal(await Notification.countDocuments({ recipient: b.id, title: 'Repayment recorded' }), 1);
  assert.deepEqual([await balances(asha), await balances(bala)], [[100000, 100000], [100000]]);
  console.log('PASS repayment: partial amount, simultaneous retries and one debt update without cash');

  // Each side confirms alone, in its own direction, and sees nothing of the other.
  const confirm = (client, accountId, status, id = tx) => client('PUT', `${path}/${id}`, { accountId }, status);
  await confirm(asha, balaBank, 404);
  await confirm(chitra, chitraBank, 404);
  await confirm(chitra, null, 404);
  await confirm(asha, undefined, 400);
  await confirm(asha, { $ne: null }, 400);
  await confirm(asha, ashaBank, 400, 'nope');
  await confirm(asha, ashaBank, 404, String((await Transaction.findOne({ id: 'repay-rent' }))._id));
  await Promise.all(Array.from({ length: 5 }, () => confirm(bala, balaBank)));
  assert.deepEqual([await balances(asha), await balances(bala)], [[100000, 100000], [130000]]);
  assert.equal((await asha('GET', path)).repayments[0].accountId, null);
  await confirm(asha, ashaBank);
  assert.deepEqual([await balances(asha), await balances(bala), await balances(chitra)], [[70000, 100000], [130000], [100000]]);
  await confirm(asha, ashaCash);
  assert.deepEqual(await balances(asha), [100000, 70000]);
  await confirm(asha, null);
  assert.deepEqual(await balances(asha), [100000, 100000]);
  await confirm(asha, ashaBank);
  assert.equal(await RepaymentPosting.countDocuments({ transactionId: tx }), 2);
  assert.deepEqual(await debt(), { [a.id]: -200, [b.id]: 200 });
  assert.equal(await reports(), before);

  const seen = JSON.stringify([await asha('GET', path), await asha('GET', g + '/transactions'), await asha('GET', g + '/summary'),
    await asha('GET', g + '/activity'), await Notification.find({ recipient: a.id })]);
  assert.ok(!seen.includes('Secret savings') && !seen.includes(balaBank) && !seen.includes('130000'));
  const [row] = (await bala('GET', `${path}?groupId=${group.id}`)).repayments;
  assert.deepEqual([row.deltaPaise, row.person, row.groupName, row.accountId, row.canReverse], [30000, 'Asha', 'Flat', balaBank, false]);
  assert.deepEqual((await chitra('GET', path)).repayments, []);
  assert.deepEqual((await chitra('GET', `${path}?groupId=${group.id}`)).repayments, []);
  await asha('GET', path + '?groupId=x', undefined, 400);
  for (const route of ['transactions', 'summary', 'activity']) await chitra('GET', `${g}/${route}`, undefined, 403);
  console.log('PASS repayment: private confirmations both ways, unchanged reports and an unrelated user kept out');

  // Reversing restores the debt once. Each person's account stays theirs to change.
  const reverse = id => `${g}/settlements/${id}/reverse`;
  await bala('PUT', reverse('repay-1'), undefined, 403);
  await chitra('PUT', reverse('repay-1'), undefined, 404);
  await bala('PUT', reverse('repay-rent'), undefined, 404);
  await Promise.all(Array.from({ length: 4 }, () => asha('PUT', reverse('repay-1'))));
  assert.deepEqual(await debt(), { [a.id]: -500, [b.id]: 500 });
  assert.equal(await GroupActivity.countDocuments({ groupId: group.id, type: 'settle_reversed' }), 1);
  assert.equal(await Notification.countDocuments({ recipient: b.id, title: 'Repayment reversed' }), 1);
  assert.deepEqual([await balances(asha), await balances(bala)], [[70000, 100000], [130000]]);
  assert.ok((await asha('POST', settle, pay)).reversedAt, 'A late retry must not record the payment again');
  await confirm(asha, ashaCash, 409);
  await confirm(asha, null);
  await confirm(asha, null);
  assert.deepEqual([await balances(asha), await balances(bala)], [[100000, 100000], [130000]]);
  await confirm(bala, null);
  assert.deepEqual(await balances(bala), [100000]);

  // Correct the amount: settle again after the reversal. Paise stay exact.
  const again = await asha('POST', settle, { ...pay, id: 'repay-2', amount: 250.05 });
  await confirm(asha, ashaBank, 200, again._id);
  await confirm(bala, balaBank, 200, again._id);
  assert.deepEqual([await balances(asha), await balances(bala)], [[74995, 100000], [125005]]);
  assert.deepEqual(await debt(), { [a.id]: -249.95, [b.id]: 249.95 });

  // An account added later already holds the money in its opening balance.
  const late = await open(bala, 'Later');
  await Account.collection.updateOne({ _id: new (Account.base.Types.ObjectId)(late) }, { $set: { createdAt: new Date(Date.now() + 60000) } });
  await confirm(bala, late, 400, again._id);
  assert.deepEqual((await bala('GET', path)).repayments[0].accounts, [balaBank]);
  assert.equal(await reports(), before);

  // The posting outlives the group and can still be removed by its owner.
  await bala('DELETE', g);
  assert.deepEqual((await asha('GET', path)).repayments.map(item => [item.id, item.canReverse, item.groupName]),
    [['repay-2', false, undefined], ['repay-1', false, undefined]]);
  await confirm(asha, null, 200, again._id);
  assert.deepEqual(await balances(asha), [100000, 100000]);
  console.log('PASS repayment: reversal, correction, later accounts and deleted groups');
};
