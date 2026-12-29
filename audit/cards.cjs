const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { indiaDay } = require('../server/utils/recurringDate');
const { cycle } = require('../server/utils/cardBill');
const { runRecurringCron } = require('../server/jobs/recurringCron');
const Account = require('../server/models/Account');
const Category = require('../server/models/Category');
const Notification = require('../server/models/Notification');
const User = require('../server/models/User');

// Its own person, so that other checks keep their totals.
module.exports = async ({ api, riya }) => {
  const user = await User.create({ firstName: 'Cara', email: 'cara@example.test', password: randomUUID() });
  const cara = api(user);
  const base = 'v1/accounts';
  const food = await Category.create({ userId: user.id, name: 'Groceries', type: 'Expense', group: 'Needs' });
  const card = { statementDay: 15, dueDay: 5, limitPaise: 10000000 };
  const wanted = { name: 'Visa', type: 'card', card, openingPaise: -90000, openingBilledPaise: 60000 };
  for (const patch of [{ card: undefined }, { card: { ...card, dueDay: 32 } }, { card: { ...card, statementDay: '15' } },
    { card: { ...card, limitPaise: 0 } }, { openingBilledPaise: 90001 }, { openingBilledPaise: -1 }, { type: 'loan' }])
    await cara('POST', base, { ...wanted, ...patch }, 400);
  const bank = (await cara('POST', base, { name: 'Bank', type: 'bank', openingPaise: 1000000 }, 201)).account._id;
  const id = (await cara('POST', base, wanted, 201)).account._id;
  const get = async () => Object.fromEntries((await cara('GET', base)).accounts.map(item => [item.name, item]));
  assert.equal((await get()).Bank.bill, undefined);

  const edit = { name: 'Visa', type: 'card' };
  await cara('PUT', `${base}/${id}`, { ...edit, type: 'bank' }, 400);
  await cara('PUT', `${base}/${bank}`, { ...edit, name: 'Bank', card }, 400);
  await cara('PUT', `${base}/${id}`, { ...edit, goal: { name: 'Trip', targetPaise: 100 } }, 400);
  await riya('PUT', `${base}/${id}`, edit, 404);
  await cara('PUT', `${base}/${id}`, edit);
  assert.deepEqual((await get()).Visa.card, card);

  // Backdate the card, so that purchases before and after its last statement can be told apart.
  await Account.collection.updateOne({ name: 'Visa' }, { $set: { createdAt: new Date(Date.now() - 90 * 86400000) } });
  const today = indiaDay();
  const { closedOn, dueDate } = cycle(card, today);
  const buy = (name, amount, date) => cara('POST', 'transactions',
    { id: name, date, amount, categoryId: food.id, notes: name, accountId: id }, 201);
  await buy('billed', 1000, closedOn);
  await buy('open', 250.5, today);
  let now = await get();
  assert.equal(now.Visa.balancePaise, -90000 - 100000 - 25050);
  assert.deepEqual([now.Visa.bill.billPaise, now.Visa.bill.dueDate], [190000, dueDate]);

  const spent = async () => (await cara('GET', `dashboard?month=${today.slice(0, 7)}`)).overview;
  const before = await spent();
  const pay = (amountPaise, requestId = randomUUID()) =>
    cara('POST', `${base}/transfers`, { from: bank, to: id, amountPaise, requestId }, [200, 201]);
  const key = randomUUID();
  await pay(150000, key);
  const { transfer } = await pay(150000, key);
  now = await get();
  assert.deepEqual([now.Bank.balancePaise, now.Visa.balancePaise, now.Visa.bill.billPaise], [850000, -65050, 40000]);
  assert.deepEqual(await spent(), before);

  const remindedOn = async days => {
    await runRecurringCron(new Date(Date.parse(`${dueDate}T06:00:00Z`) - days * 86400000));
    return Notification.find({ relatedId: id }).sort({ _id: 1 }).lean();
  };
  assert.equal((await remindedOn(2)).length, 0);
  await remindedOn(3);
  const [first, ...rest] = await remindedOn(3);
  assert.equal(rest.length, 0);
  assert.match(first.message, /Visa · ₹400\.00/);
  assert.equal(String(first.recipient), user.id);
  assert.equal((await remindedOn(0)).length, 2);
  await Notification.deleteMany({ relatedId: id });
  await pay(40000);
  assert.equal((await remindedOn(0)).length, 0);
  assert.equal((await get()).Visa.bill.billPaise, 0);
  await cara('PUT', `${base}/transfers/${transfer._id}/reverse`);
  assert.equal((await get()).Visa.bill.billPaise, 150000);
  await User.deleteOne({ _id: user.id });
  console.log('PASS credit card bills, payments outside spending, reminders and ownership');
};
