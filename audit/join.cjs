const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const Group = require('../server/models/Group');
const GroupActivity = require('../server/models/GroupActivity');
const Notification = require('../server/models/Notification');
const User = require('../server/models/User');

// An admin, a member, a newcomer and someone who already has an invitation.
module.exports = async function testJoinLinks({ api }) {
  const people = await Promise.all(['Gita', 'Hari', 'Isha', 'Jai'].map(firstName => User.create({
    firstName, lastName: 'Example', email: firstName + '@join.test', password: randomUUID() })));
  const [g, h, i, j] = people;
  const [gita, hari, isha, jai] = people.map(api);
  const group = await Group.create({ name: 'Terrace', createdBy: g.id, members: [
    { userId: g.id, email: g.email, status: 'accepted', role: 'admin' }, { userId: h.id, email: h.email, status: 'accepted' },
    { email: j.email, status: 'pending' }] });
  const path = `groups/${group.id}/join-link`;
  const members = async () => (await Group.findById(group.id)).members;

  assert.deepEqual(await hari('GET', path), { link: null });
  await hari('POST', path, undefined, 403);
  await hari('DELETE', path, undefined, 403);
  for (const method of ['GET', 'POST', 'DELETE']) await isha(method, path, undefined, 404);
  await jai('GET', path, undefined, 404);
  await gita('GET', 'groups/nope/join-link', undefined, 404);
  const { link } = await gita('POST', path, undefined, 201);
  assert.match(link.token, /^[\w-]{24}$/);
  assert.ok(Math.abs(new Date(link.expiresAt) - Date.now() - 7 * 86400000) < 60000);
  assert.deepEqual((await hari('GET', path)).link, link);
  const shown = JSON.stringify([await gita('GET', 'groups'), await gita('GET', `groups/${group.id}`), await gita('PUT', `groups/${group.id}`, { name: 'Terrace' })]);
  assert.ok(!shown.includes(link.token) && !shown.includes('joinLink'));

  const join = `groups/join/${link.token}`;
  assert.deepEqual(await isha('GET', join), { groupId: group.id, name: 'Terrace', description: '', admin: 'Gita', members: 2, joined: false });
  assert.equal((await members()).length, 3, 'Opening a link must not join');
  await isha('POST', 'groups/join/' + 'x'.repeat(24), undefined, 404);
  await Promise.all(Array.from({ length: 5 }, () => isha('POST', join)));
  await isha('POST', join);
  assert.deepEqual((await members()).filter(m => m.email === i.email).map(m => [String(m.userId), m.status, m.role]), [[i.id, 'accepted', 'member']]);
  assert.equal(await GroupActivity.countDocuments({ groupId: group.id, type: 'joined' }), 1);
  assert.equal(await Notification.countDocuments({ recipient: g.id, title: 'New group member' }), 1);
  await jai('POST', join);
  assert.deepEqual((await members()).filter(m => m.email === j.email).map(m => [String(m.userId), m.status]), [[j.id, 'accepted']]);
  assert.equal((await members()).length, 4);

  // Removing someone ends the link they could have saved. Cancelling an invitation leaves it on.
  await gita('POST', `groups/${group.id}/remove`, { memberId: i.id });
  await isha('POST', join, undefined, 404);
  assert.deepEqual(await gita('GET', path), { link: null });
  const old = (await gita('POST', path, undefined, 201)).link.token;
  const now = (await gita('POST', path, undefined, 201)).link.token;
  await isha('GET', `groups/join/${old}`, undefined, 404);
  await Group.updateOne({ _id: group.id }, { $set: { 'joinLink.expiresAt': new Date(Date.now() - 1000) } });
  for (const method of ['GET', 'POST']) await isha(method, `groups/join/${now}`, undefined, 404);
  assert.deepEqual(await gita('GET', path), { link: null });
  const last = (await gita('POST', path, undefined, 201)).link.token;
  await gita('DELETE', path);
  await isha('POST', `groups/join/${last}`, undefined, 404);
  assert.equal((await members()).length, 3);
  console.log('PASS join links: admin control, preview, one entry per person, invitations, removal, replacement and expiry');
};
