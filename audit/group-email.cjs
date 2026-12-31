const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const Group = require('../server/models/Group');
const User = require('../server/models/User');
const { Transaction } = require('../server/models/Budget');
const { GroupEmail } = require('../server/models/GroupEmail');
const runGroupSummary = require('../server/jobs/groupSummary');
const trigger = require('./trigger-job.cjs');
const { mail } = require('./emails.cjs');

// A month long before every other test's data, so only the groups made here have anything to report.
const FEB = new Date('2019-02-01T05:00:00Z');

module.exports = async function testGroupEmail({ api, server }) {
  const origin = `http://127.0.0.1:${server.address().port}`;
  const names = ['Kiran', 'Lata', 'Mira', 'Nila', 'Omar'];
  const people = await Promise.all(names.map(firstName => User.create({ firstName, lastName: 'Example',
    email: firstName.toLowerCase() + '@mail.test', password: randomUUID(), isVerified: firstName !== 'Mira' })));
  const [k, l, m, n, o] = people;
  const [kiran, lata, , , omar] = people.map(api);
  const member = (user, status = 'accepted') => ({ userId: user.id, email: user.email, status });
  // Mira's address is unverified and Nila hasn't accepted yet.
  const trip = await Group.create({ name: '<b>Goa</b>', createdBy: k.id, members: [member(k), member(l), member(m), member(n, 'pending')] });
  const flat = await Group.create({ name: 'Flat', createdBy: k.id, members: [member(k), member(l)] });
  const done = await Group.create({ name: 'Settled', createdBy: k.id, members: [member(k), member(l)] });
  const spend = (group, payer, amount, shares, date, more) => Transaction.create({ id: randomUUID(), userId: payer.id, paidBy: payer.id, groupId: group.id,
    date, category: 'Food', notes: 'Meal', amount, splitDetails: shares.map(([user, shareAmount]) => ({ userId: user.id, email: user.email, shareAmount })), ...more });
  await spend(trip, k, 100, [[k, 33.34], [l, 33.33], [m, 33.33]], '2019-01-31', { notes: 'Boat <i>ride</i>' });
  await spend(trip, l, 30, [[k, 10], [l, 10], [m, 10]], '2019-01-01');
  await spend(trip, k, 60, [[k, 20], [l, 20], [m, 20]], '2018-12-31', { notes: 'December' });
  await spend(flat, l, 50, [[k, 25], [l, 25]], '2018-11-10');
  await spend(done, k, 40, [[k, 20], [l, 20]], '2019-01-10');
  await spend(done, l, 20, [[k, 20]], '2019-01-11', { kind: 'settlement', category: 'Settlement' });
  const mine = () => mail.sent.filter(item => item.to.endsWith('@mail.test'));
  const run = async now => { mail.sent.length = 0; const counts = await runGroupSummary(now); return [counts, mine()]; };
  const to = list => list.map(item => `${item.to.split('@')[0]} ${item.subject.includes('Goa') ? 'trip' : 'flat'}`).sort();
  const write = process.stderr.write;
  try {
    // A refused email is sent by the next run. Two runs at once and late runs repeat nothing.
    process.stderr.write = () => true;
    mail.refuse = true;
    assert.ok((await run(FEB))[0].emailFailures >= 4);
    process.stderr.write = write;
    mail.refuse = false;
    mail.sent.length = 0;
    await Promise.all([runGroupSummary(FEB), runGroupSummary(FEB)]);
    const first = mine();
    assert.deepEqual(to(first), ['kiran flat', 'kiran trip', 'lata flat', 'lata trip']);
    assert.deepEqual(to((await run(new Date('2019-02-28T18:00:00Z')))[1]), []);
    // 1 March in India, still February in UTC.
    assert.equal((await run(new Date('2019-02-28T19:00:00Z')))[1].length, 4);
    assert.equal(await GroupEmail.countDocuments({ groupId: trip.id, month: '2019-02' }), 2);

    const find = (user, word) => first.find(item => item.to === user.email && item.subject.includes(word));
    const mailK = find(k, 'Goa');
    assert.match(mailK.subject, /January: you get ₹96\.66$/);
    assert.match(mailK.text, /shared 2 expenses worth ₹130 in January 2019\. Your share was ₹43\.34 and you paid ₹100\./);
    assert.match(mailK.text, /Mira pays you: ₹63\.33/);
    assert.match(mailK.text, /Lata pays you: ₹33\.33/);
    assert.ok(!mailK.text.includes('December'));
    assert.ok(!mailK.html.includes('<b>Goa') && !mailK.html.includes('<i>ride') && mailK.html.includes('&#60;b&#62;Goa'));
    assert.match(find(l, 'Goa').text, /You pay Kiran: ₹33\.33/);
    assert.match(find(k, 'Flat').text, /No expenses were added for January 2019/);

    // The link in the email needs no session. Opening it changes nothing.
    const token = /\/unsubscribe\/(\S+)$/.exec(mailK.text)[1];
    assert.ok(mailK.html.includes(token) && mailK.list.unsubscribe.url.endsWith(token));
    const link = async (value, body) => {
      const response = await fetch(`${origin}/api/groups/email-link/${value}`, { method: body ? 'PUT' : 'GET',
        headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
      return [response.status, await response.json()];
    };
    const state = on => ({ name: '<b>Goa</b>', on });
    assert.deepEqual(await link(token), [200, state(true)]);
    const [user, group, signature] = token.split('.');
    for (const bad of [`${l.id}.${group}.${signature}`, `${user}.${flat.id}.${signature}`, `${user}.${group}.${'A'.repeat(43)}`, 'x', `${token}x`])
      assert.equal((await link(bad, { on: false }))[0], 404);
    assert.equal((await link(token, { on: 'no' }))[0], 400);
    assert.deepEqual((await Promise.all([1, 2, 3].map(() => link(token, { on: false })))).map(([status]) => status), [200, 200, 200]);
    assert.deepEqual(await kiran('GET', `groups/${trip.id}/email`), state(false));
    assert.equal((await kiran('GET', `groups/${flat.id}/email`)).on, true);
    assert.equal((await lata('GET', `groups/${trip.id}/email`)).on, true);
    // The token opens nothing else.
    assert.equal((await fetch(`${origin}/api/groups/${trip.id}`, { headers: { Authorization: 'Bearer ' + token } })).status, 401);
    assert.deepEqual(to((await run(new Date('2019-04-01T05:00:00Z')))[1]), ['kiran flat', 'lata flat', 'lata trip']);

    // The group page changes the same setting, for members only.
    for (const method of ['GET', 'PUT']) await omar(method, `groups/${trip.id}/email`, method === 'PUT' ? { on: false } : undefined, 404);
    await api(n)('GET', `groups/${trip.id}/email`, undefined, 404);
    assert.equal((await fetch(`${origin}/api/groups/${trip.id}/email`)).status, 401);
    await lata('PUT', `groups/${trip.id}/email`, { on: false });
    await kiran('PUT', `groups/${trip.id}/email`, { on: true });
    assert.deepEqual(to((await run(new Date('2019-05-01T05:00:00Z')))[1]), ['kiran flat', 'kiran trip', 'lata flat']);

    // Shares that don't add up hide the balance instead of showing a wrong one.
    await spend(flat, k, 90, [[k, 30], [l, 30]], '2019-05-02');
    const held = (await run(new Date('2019-06-01T05:00:00Z')))[1].find(item => item.to === k.email && item.subject.includes('Flat'));
    assert.match(held.subject, /balance on hold$/);
    assert.ok(!/ pays? /.test(held.text.split('Largest')[0]));

    const env = { BACKEND_URL: 'https://backend.test', CRON_SECRET: process.env.CRON_SECRET };
    const local = (url, options) => fetch(String(url).replace('https://backend.test', origin), options);
    await assert.rejects(trigger('monthly', { ...env, CRON_SECRET: 'wrong' }, local), /401/);
    assert.equal((await trigger('monthly', env, local)).job, 'monthly');
  } finally {
    process.stderr.write = write;
    mail.refuse = false;
    mail.sent.length = 0;
    const groupId = { $in: [trip, flat, done].map(item => item._id) };
    await Transaction.deleteMany({ groupId });
    await Group.deleteMany({ _id: groupId });
    await User.deleteMany({ _id: { $in: [k, l, m, n, o].map(item => item._id) } });
  }
  console.log('PASS monthly group email: once per member and month, settled groups skipped, private unsubscribe and amounts');
};
