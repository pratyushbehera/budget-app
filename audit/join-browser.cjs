const assert = require('node:assert/strict');
const fs = require('node:fs');
const Group = require('../server/models/Group');
const { Transaction } = require('../server/models/Budget');

// Sam runs the group. A newcomer opens the link signed out, signs up, verifies and joins.
module.exports = async ({ page, browser, origin, click, server, user, friends }) => {
  const { mail } = require('./emails.cjs');
  const User = require('../server/models/User');
  const capture = (view, name) => process.env.CAPTURE && view.screenshot({ path: `${process.env.CAPTURE}/${name}.png`, animations: 'disabled' });
  const group = await Group.create({ name: 'Rooftop dinners 🍕', createdBy: user.id,
    members: [user, friends[1]].map(u => ({ userId: u.id, email: u.email, status: 'accepted' })) });
  await Transaction.create({ id: 'join-dinner', userId: user.id, paidBy: user.id, groupId: group.id, date: '2026-02-01', category: 'Dinner',
    notes: 'Pizza और चाय', amount: 900, splitDetails: [user, friends[1]].map(u => ({ userId: u.id, email: u.email, shareAmount: 450 })) });
  await page.goto(`${origin}/groups/${group.id}`);

  await click('QR code');
  const sheet = page.getByRole('dialog', { name: 'Join with a QR code' });
  await click('Create QR code');
  await sheet.getByRole('img', { name: /^QR code/ }).waitFor();
  assert.ok(await sheet.evaluate(el => el.scrollWidth <= el.clientWidth));
  await capture(page, 'JoinCode');
  const { token } = (await Group.findById(group.id).select('+joinLink')).joinLink;
  await click('Close');

  const download = page.waitForEvent('download');
  await click('Export PDF');
  const file = await download;
  assert.equal(file.suggestedFilename(), 'Rooftop dinners - FinPal.pdf');
  const bytes = fs.readFileSync(await file.path());
  assert.equal(bytes.subarray(0, 5).toString(), '%PDF-');
  if (process.env.CAPTURE) fs.writeFileSync(`${process.env.CAPTURE}/group.pdf`, bytes);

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
    await guest.goto(`${origin}/join/${token}`);
    await guest.getByText('Log in or create an account to join the group.').waitFor();
    assert.ok(!(await guest.locator('body').innerText()).includes('Rooftop'));
    await press('Create account');
    const email = 'kavya@example.test';
    for (const [id, value] of [['name', 'Kavya'], ['email', email], ['password', 'synthetic-pass'], ['confirmPassword', 'synthetic-pass']])
      await guest.locator(`#${id}:visible`).fill(value);
    await press('Sign up');
    await guest.waitForURL(origin + '/verify-email');
    const code = mail.sent.filter(item => item.to === email).at(-1).text.match(/\d{6}/)[0];
    await guest.getByLabel('Verification code').fill(code);
    await press('Verify email');
    await guest.getByRole('heading', { name: 'Join this group?' }).waitFor();
    await guest.getByText('2 members · Run by Sam').waitFor();
    assert.equal((await Group.findById(group.id)).members.length, 2);
    await capture(guest, 'JoinGroup');
    await press('Join group');
    await guest.waitForURL(`${origin}/groups/${group.id}`);
    await guest.getByRole('button', { name: 'QR code' }).click();
    await guest.getByRole('dialog').getByRole('img', { name: /^QR code/ }).waitFor();
    assert.equal(await guest.getByRole('button', { name: 'Replace or turn off' }).count(), 0);
    await guest.goto(`${origin}/join/${token}`);
    await guest.getByText('You’re already in this group').waitFor();

    await click('QR code');
    await click('Replace or turn off');
    await click('Turn off');
    await sheet.getByRole('button', { name: 'Create QR code' }).waitFor();
    await click('Close');
    await guest.goto(`${origin}/join/${token}`);
    await guest.getByText(/expired or was turned off/).waitFor();
    // Signing in again goes Home, not back to a link that was already used.
    await guest.evaluate(() => localStorage.removeItem('auth-token'));
    await guest.goto(origin + '/');
    await guest.getByRole('button', { name: 'Login' }).waitFor();
    assert.equal(await guest.getByText('to join the group').count(), 0);
  } finally {
    await context.close();
    await User.deleteOne({ email: 'kavya@example.test' });
  }
  console.log('PASS QR code, sign-up from a group link, joining, turning it off and the PDF download');
};
