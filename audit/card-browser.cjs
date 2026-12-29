const assert = require('node:assert/strict');

// Buys groceries on a card, then pays its bill from Daily cash.
module.exports = async ({ page, origin, click }) => {
  const capture = name => process.env.CAPTURE && page.screenshot({ path: `${process.env.CAPTURE}/${name}.png`, animations: 'disabled' });
  const fits = locator => locator.evaluate(el => el.scrollWidth <= el.clientWidth);
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto(`${origin}/dashboard`);
  const tile = name => page.locator('.accounts button').filter({ hasText: name });
  const cash = async () => Math.round(Number((await tile('Daily cash').locator('strong').innerText()).replace(/[^\d.-]/g, '')) * 100);
  const start = await cash();

  await click('Add account');
  const add = page.getByRole('dialog', { name: 'Add account' });
  await add.getByLabel('Type').selectOption('card');
  await add.getByLabel('Account name').fill('Visa');
  await add.getByLabel('Statement day').fill('15');
  await add.getByLabel('Payment due day').fill('5');
  await add.getByLabel(/Credit limit/).fill('50000');
  await add.getByLabel('Amount you owe now (₹)').fill('900');
  await add.getByLabel(/still due on your last bill/).fill('600');
  assert.ok(await fits(add));
  await capture('CardForm');
  await click('Create account');
  await tile('Visa').getByText('₹900 owed').waitFor();
  await tile('Visa').getByText(/^₹600 (was )?due 5 /).waitFor();

  const spent = await page.locator('.hero .meter').innerText();
  await page.locator('.accounts').last().scrollIntoViewIfNeeded();
  await capture('CardHome');
  await tile('Visa').click();
  await page.getByText('₹49,100 left of ₹50,000 limit').waitFor();
  assert.equal(await page.getByLabel('Savings goal').count(), 0);
  await capture('CardManage');
  await click('Pay bill');
  const pay = page.getByRole('dialog', { name: 'Pay card bill' });
  assert.equal(await pay.getByLabel('Amount paid (₹)').inputValue(), '600');
  await pay.getByRole('button', { name: /^All owed/ }).click();
  assert.equal(await pay.getByLabel('Amount paid (₹)').inputValue(), '900');
  await pay.getByRole('button', { name: /^Bill/ }).click();
  await pay.getByLabel('Paid from').selectOption({ label: 'Daily cash' });
  await pay.getByText('Visa · ₹900 owed → ₹300 owed').waitFor();
  assert.ok(await fits(pay));
  await capture('CardPay');
  await click('Record payment');
  await tile('Visa').getByText('₹300 owed').waitFor();
  await tile('Visa').getByText(/^Nothing due/).waitFor();
  assert.equal(await cash(), start - 60000);
  assert.equal(await page.locator('.hero .meter').innerText(), spent);

  await tile('Visa').click();
  await click('Reconcile balance');
  const check = page.getByRole('dialog', { name: 'Reconcile balance' });
  await check.getByLabel('Amount owed now (₹)').fill('350');
  await check.getByText('₹300 owed → ₹350 owed').waitFor();
  await check.getByLabel('Reason').fill('Annual fee');
  await click('Record adjustment');
  await tile('Visa').getByText('₹350 owed').waitFor();
  // The profile page manages the same accounts.
  await page.goto(`${origin}/profile`);
  await tile('Visa').click();
  await page.getByLabel('Account name').fill('Visa Gold');
  await page.getByLabel('Payment due day').fill('6');
  await click('Save changes');
  await tile('Visa Gold').waitFor();
  await tile('Daily cash').waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  console.log('PASS mobile credit card setup, bill payment, unchanged budget and reconciliation');
};
