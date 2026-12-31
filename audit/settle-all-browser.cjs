const assert = require('node:assert/strict');
const { Transaction } = require('../server/models/Budget');
const Group = require('../server/models/Group');

// Sam owes Riya in one group and is owed by her in another.
module.exports = async ({ page, origin, click, user, friends }) => {
  const riya = friends[1];
  const capture = name => process.env.CAPTURE && page.screenshot({ path: `${process.env.CAPTURE}/${name}.png`, animations: 'disabled' });
  const fits = locator => locator.evaluate(el => el.scrollWidth <= el.clientWidth);
  const make = async (name, paidBy, owes, amount) => {
    const group = await Group.create({ name, createdBy: user.id,
      members: [user, riya].map(u => ({ userId: u.id, email: u.email, status: 'accepted' })) });
    await Transaction.create({ id: 'browser-' + name, userId: paidBy.id, paidBy: paidBy.id, groupId: group.id, date: '2026-02-01',
      category: 'Dinner', notes: name, amount, splitDetails: [{ userId: owes.id, email: owes.email, shareAmount: amount }] });
    return group;
  };
  const beach = await make('Beach house', riya, user, 900);
  await make('Weekly badminton', user, riya, 250);

  await page.goto(origin + '/groups');
  const panel = page.getByRole('region', { name: 'Balances with people' });
  const row = panel.getByRole('button').filter({ hasText: 'Riya' });
  await row.waitFor();
  const net = await row.locator('strong').innerText();
  await capture('PeopleBalances');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await row.click();
  const sheet = page.getByRole('dialog', { name: 'You and Riya' });
  await sheet.getByText('Beach house').waitFor();
  await sheet.getByText('Weekly badminton').waitFor();
  assert.ok((await sheet.innerText()).includes(net));
  assert.ok(await fits(sheet));
  await sheet.getByLabel(/Paid from/).selectOption({ label: 'Daily cash' });
  await capture('SettleAll');
  await click('Confirm payment');
  await sheet.waitFor({ state: 'detached' });
  await row.waitFor({ state: 'detached' });

  await page.goto(`${origin}/groups/${beach.id}`);
  await page.getByText('Settled', { exact: true }).waitFor();
  const paid = page.locator('[data-repayment]').filter({ hasText: `You paid Riya ${net}` });
  await paid.getByText('Paid from Daily cash').waitFor();
  await paid.getByText(/Weekly badminton \(₹250 owed to you\)/).waitFor();
  await paid.scrollIntoViewIfNeeded();
  await capture('SettledGroup');

  // Leave the shared data as it was for later checks.
  await paid.getByRole('button', { name: 'Reverse repayment' }).click();
  await page.getByRole('dialog', { name: 'Reverse repayment' }).getByRole('button', { name: 'Reverse', exact: true }).click();
  await paid.getByRole('button', { name: `Remove ${net} from Daily cash` }).click();
  await paid.getByText('Reversed', { exact: true }).waitFor();
  await page.goto(origin + '/groups');
  await row.waitFor();
  if (process.env.CAPTURE) {
    await page.setViewportSize({ width: 1280, height: 900 });
    await capture('PeopleBalancesDesktop');
    await page.setViewportSize({ width: 360, height: 740 });
  }
  console.log('PASS mobile balance per person, settling across groups and reversal');
};
