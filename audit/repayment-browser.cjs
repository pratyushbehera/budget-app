const assert = require('node:assert/strict');
const { Transaction } = require('../server/models/Budget');

// Sam owes Alex from the earlier shared expense, and Riya has repaid Sam.
module.exports = async ({ page, origin, click, user, friends, group }) => {
  await Transaction.create({ id: 'riya-repaid', userId: friends[1].id, paidBy: friends[1].id, groupId: group.id, amount: 12,
    kind: 'settlement', category: 'Settlement', date: new Date().toISOString().slice(0, 10),
    splitDetails: [{ userId: user.id, shareAmount: 12 }] });
  const capture = name => process.env.CAPTURE && page.screenshot({ path: `${process.env.CAPTURE}/${name}.png`, animations: 'disabled' });
  const fits = locator => locator.evaluate(el => el.scrollWidth <= el.clientWidth);
  const balance = async () => {
    await page.goto(origin + '/dashboard');
    return page.locator('.accounts button').filter({ hasText: 'Daily cash' }).locator('strong').innerText();
  };
  const paise = text => Math.round(Number(text.replace(/[^\d.-]/g, '')) * 100);
  const start = paise(await balance());

  await page.goto(`${origin}/groups/${group.id}`);
  const received = page.locator('[data-repayment=riya-repaid]');
  await received.getByRole('button', { name: 'Add to your account' }).click();
  const choose = page.getByRole('dialog', { name: 'Your account' });
  await choose.getByLabel('Received in').selectOption({ label: 'Daily cash' });
  await choose.getByText(/^Balance .* → /).waitFor();
  assert.ok(await fits(choose));
  await capture('RepaymentAccount');
  await click('Save account');
  await received.getByText('Received in Daily cash').waitFor();

  await page.getByRole('button', { name: 'Settle', exact: true }).first().click();
  const settle = page.getByRole('dialog', { name: 'Record settlement' });
  const amount = settle.getByLabel('Amount paid (₹)');
  await amount.fill('9999');
  assert.ok(await settle.getByRole('button', { name: 'Confirm payment' }).isDisabled());
  await amount.fill('20');
  await settle.getByText(/will still be owed/).waitFor();
  await settle.getByLabel(/Paid from/).selectOption({ label: 'Daily cash' });
  assert.ok(await fits(settle));
  await capture('SettlePartial');
  await click('Confirm payment');
  await settle.waitFor({ state: 'detached' });
  const paid = page.locator('[data-repayment]').filter({ hasText: 'You paid Alex ₹20' });
  await paid.getByText('Paid from Daily cash').waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await paid.scrollIntoViewIfNeeded();
  await capture('Repayments');
  assert.equal(paise(await balance()), start + 1200 - 2000);

  await page.goto(`${origin}/groups/${group.id}`);
  await paid.getByRole('button', { name: 'Reverse repayment' }).click();
  await capture('ReverseRepayment');
  await page.getByRole('dialog', { name: 'Reverse repayment' }).getByRole('button', { name: 'Reverse', exact: true }).click();
  await paid.getByText('Reversed · Still counted in Daily cash').waitFor();
  await capture('ReversedRepayment');
  await paid.getByRole('button', { name: 'Remove ₹20 from Daily cash' }).click();
  await paid.getByText('Reversed', { exact: true }).waitFor();
  assert.equal(paise(await balance()), start + 1200);

  await page.locator('.accounts button').filter({ hasText: 'Daily cash' }).click();
  await click('Group repayments');
  const all = page.getByRole('dialog', { name: 'Group repayments' });
  await all.getByText(/Road trip/).first().waitFor();
  assert.ok(await fits(all));
  await capture('AllRepayments');
  if (process.env.CAPTURE) {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`${origin}/groups/${group.id}`);
    await received.waitFor();
    await capture('RepaymentsDesktop');
    await page.setViewportSize({ width: 360, height: 740 });
    await page.getByRole('button', { name: 'Switch theme' }).click();
    await page.mouse.move(0, 0);
    await received.scrollIntoViewIfNeeded();
    await capture('RepaymentsDark');
  }
  console.log('PASS mobile partial settlement, private accounts, reversal and removal');
};
