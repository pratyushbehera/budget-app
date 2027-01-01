const assert = require('node:assert/strict');
const { Goal, Contribution } = require('../server/models/Goal');
const Transfer = require('../server/models/Transfer');

// Creates a goal, adds money with and without a transfer, corrects it, then removes everything.
module.exports = async ({ page, origin, click, user }) => {
  const capture = name => process.env.CAPTURE && page.screenshot({ path: `${process.env.CAPTURE}/${name}.png`, animations: 'disabled' });
  const top = () => page.locator('dialog').last();
  const closed = count => page.waitForFunction(n => document.querySelectorAll('dialog').length === n, count);
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto(`${origin}/dashboard`);
  await click('Menu');
  await click('Goals');
  await page.waitForURL(origin + '/goals');
  await click('Create goal');
  await top().getByLabel('Name').fill('Trip to Japan');
  await top().getByLabel('Target (₹)').fill('1000');
  const [year, month] = [new Date().getFullYear() + 1, '12'];
  await top().getByLabel(/^Deadline month/).fill(`${year}-${month}`);
  await top().getByText(/per month/).waitFor();
  await capture('GoalForm');
  await top().getByRole('button', { name: 'Create goal' }).click();
  const card = page.locator('.fp-goal-list button').filter({ hasText: 'Trip to Japan' });
  await card.getByText('₹0 of ₹1,000').waitFor();
  await card.click();

  await click('Add money');
  await top().getByLabel('Amount (₹)').fill('250.50');
  await top().getByRole('button', { name: 'Add money' }).click();
  await closed(1);
  await top().getByText('₹250.5 of ₹1,000').waitFor();

  await click('Add money');
  await top().getByLabel('Amount (₹)').fill('100');
  await top().getByLabel('Also record a transfer').check();
  await top().getByRole('combobox', { name: 'From' }).selectOption({ index: 1 });
  await top().getByRole('combobox', { name: 'To' }).selectOption({ index: 1 });
  assert.ok(await top().evaluate(el => el.scrollWidth <= el.clientWidth));
  await capture('GoalContribution');
  await top().getByRole('button', { name: 'Add money' }).click();
  await closed(1);
  await top().getByText('₹350.5 of ₹1,000').waitFor();
  assert.equal(await Transfer.countDocuments({ userId: user._id, requestId: /^goal:/, reversedAt: null }), 1);
  await capture('GoalDetails');

  await top().getByRole('button', { name: /^Edit ₹250\.5/ }).click();
  await top().getByLabel('Amount (₹)').fill('300');
  await click('Save changes');
  await closed(1);
  await top().getByText('₹400 of ₹1,000').waitFor();
  await top().getByRole('button', { name: /^Remove ₹100/ }).click();
  await top().getByText(/also reverses the transfer/).waitFor();
  await top().getByRole('button', { name: 'Remove' }).click();
  await closed(1);
  await top().getByText('₹300 of ₹1,000').waitFor();
  assert.equal(await Transfer.countDocuments({ userId: user._id, requestId: /^goal:/, reversedAt: null }), 0);

  await click('Edit goal');
  await top().getByLabel('Target (₹)').fill('300');
  await click('Save changes');
  await closed(1);
  await top().getByText('Goal reached').waitFor();
  await page.reload();
  await card.getByText('Goal reached').waitFor();
  await capture('Goals');
  await card.click();
  await click('Delete goal');
  await top().getByRole('button', { name: 'Delete' }).click();
  await page.getByText('Save for something').waitFor();
  await closed(0);
  assert.equal(await Goal.countDocuments({ userId: user._id }), 0);
  assert.equal(await Contribution.countDocuments({ userId: user._id }), 0);
  console.log('PASS goals: create, add money, transfer, correct, remove, edit and delete in the browser');
};
