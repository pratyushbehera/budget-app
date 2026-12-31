const assert = require('node:assert/strict');
const Group = require('../server/models/Group');
const { Transaction } = require('../server/models/Budget');
const { GroupEmailOff } = require('../server/models/GroupEmail');
const runGroupSummary = require('../server/jobs/groupSummary');
const { mail } = require('./emails.cjs');

// Sam turns the email off on the group page, then uses the link from the email while signed out.
module.exports = async ({ page, browser, origin, server, user, friends }) => {
  const group = await Group.create({ name: 'Weekend in Coorg', createdBy: user.id,
    members: [user, ...friends].map(u => ({ userId: u.id, email: u.email, status: 'accepted' })) });
  const spend = (payer, notes, amount, date) => Transaction.create({ id: `coorg-${notes}`, userId: payer.id, paidBy: payer.id, groupId: group.id, date,
    category: 'Trip', notes, amount, splitDetails: [user, ...friends].map(u => ({ userId: u.id, email: u.email, shareAmount: amount / 3 })) });
  await spend(friends[0], 'Homestay', 7200, '2019-07-13');
  await spend(user, 'Fuel', 2400, '2019-07-12');
  await spend(friends[1], 'Dinner', 1500, '2019-07-13');
  mail.sent.length = 0;
  await runGroupSummary(new Date('2019-08-01T05:00:00Z'));
  const message = mail.sent.find(item => item.to === user.email && item.subject.includes('Coorg'));
  const path = new URL(/(https:\S+\/unsubscribe\/\S+)$/.exec(message.text)[1]).pathname;
  const off = () => GroupEmailOff.exists({ groupId: group._id, userId: user._id });
  const shot = (view, name) => process.env.CAPTURE && view.screenshot({ path: `${process.env.CAPTURE}/${name}.png`, fullPage: true, animations: 'disabled' });

  await page.goto(`${origin}/groups/${group.id}`);
  const toggle = page.getByRole('switch', { name: 'Monthly summary email' });
  await toggle.and(page.locator('[aria-checked=true]')).waitFor();
  await toggle.click();
  await toggle.and(page.locator('[aria-checked=false]:enabled')).waitFor();
  assert.ok(await off());
  await page.reload();
  await toggle.and(page.locator('[aria-checked=false]')).waitFor();
  await toggle.click();
  await toggle.and(page.locator('[aria-checked=true]:enabled')).waitFor();
  assert.ok(!await off());
  await toggle.scrollIntoViewIfNeeded();
  await shot(page, 'GroupEmailSwitch');

  const context = await browser.newContext({ viewport: { width: 360, height: 740 }, serviceWorkers: 'block' });
  try {
    const guest = await context.newPage();
    guest.setDefaultTimeout(30000);
    await guest.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      if (!url.pathname.startsWith('/api/')) return route.continue();
      url.port = String(server.address().port);
      return route.fulfill({ response: await route.fetch({ url: url.href }) });
    });
    const press = name => guest.getByRole('button', { name, exact: true }).click();
    await guest.goto(origin + path);
    await guest.getByRole('heading', { name: 'Stop this email?' }).waitFor();
    assert.ok(!await off(), 'Opening the link must not unsubscribe');
    await shot(guest, 'Unsubscribe');
    await press('Unsubscribe');
    await guest.getByRole('heading', { name: 'You’re unsubscribed' }).waitFor();
    assert.ok(await off());
    await shot(guest, 'Unsubscribed');
    await press('Turn it back on');
    await guest.getByRole('heading', { name: 'Stop this email?' }).waitFor();
    assert.ok(!await off());
    await guest.goto(origin + path.slice(0, -1) + (path.endsWith('A') ? 'E' : 'A'));
    await guest.getByRole('heading', { name: 'Couldn’t open this link' }).waitFor();
    if (process.env.CAPTURE) for (const colorScheme of ['light', 'dark']) {
      await guest.emulateMedia({ colorScheme });
      await guest.setContent(message.html);
      assert.ok(await guest.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Email overflows');
      await shot(guest, 'GroupEmail-' + colorScheme);
    }
  } finally {
    await context.close();
    await Transaction.deleteMany({ groupId: group._id });
    await Group.deleteOne({ _id: group._id });
  }
  console.log('PASS monthly email switch on the group page and the signed-out unsubscribe link');
};
