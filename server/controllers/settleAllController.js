const { isObjectIdOrHexString: validId } = require('mongoose');
const Group = require('../models/Group');
const GroupActivity = require('../models/GroupActivity');
const { Transaction } = require('../models/Budget');
const { notify } = require('../utils/notify');
const reportError = require('../utils/reportError');
const { active, ledger, settlementSides, storedPaise, suggestions } = require('../utils/groupLedger');

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const rupees = units => `₹${(units / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

// What the caller owes or gets, per person and group, from the same suggestions each group page shows.
// Positive amounts are owed to the caller. Pass someone's ID to look only at the groups shared with them.
async function sharedBalances(userId, memberId) {
  const groups = await Group.find({ 'members.userId': { $all: [userId, memberId].filter(Boolean) } })
    .populate('members.userId', 'firstName email').lean();
  const mine = groups.filter(group => active(group, userId) && (!memberId || active(group, memberId)));
  const rows = await Transaction.find({ groupId: { $in: mine.map(group => group._id) } })
    .select('id groupId userId paidBy amount kind category notes date splitDetails reversedAt').lean();
  const people = new Map();
  const review = [];
  for (const group of mine) {
    const { balances, review: broken } = ledger(group, rows.filter(tx => String(tx.groupId) === String(group._id)));
    if (broken.length) {
      review.push({ groupId: group._id, name: group.name });
      continue;
    }
    for (const { from, to, units } of suggestions(balances)) {
      if (![from, to].includes(String(userId))) continue;
      const other = from === String(userId) ? to : from;
      // Former members have no shared group to settle in, so their debts stay on the group page.
      const member = active(group, other);
      if (!member || (memberId && other !== String(memberId))) continue;
      const person = people.get(other) || { id: other, name: member.userId.firstName || member.email, email: member.email, netPaise: 0, groups: [] };
      const deltaPaise = from === String(userId) ? -units : units;
      person.netPaise += deltaPaise;
      person.groups.push({ groupId: String(group._id), name: group.name, deltaPaise });
      people.set(other, person);
    }
  }
  return { review, people: [...people.values()].sort((a, b) => Math.abs(b.netPaise) - Math.abs(a.netPaise)) };
}

// GET /api/groups/balances
exports.getBalances = async (req, res) => {
  try {
    res.json(await sharedBalances(req.user.id));
  } catch (err) {
    reportError('Shared balances error:', err);
    res.status(500).json({ message: 'Server error' });
  }
};

// The payment is already saved, so a failed notice must not fail the request.
async function tell(recipient, title, message) {
  try {
    await notify([{ recipient, type: 'Group', title, message }]);
  } catch (err) {
    reportError('Settlement notification error:', err);
  }
}

function validLegs(legs) {
  return Array.isArray(legs) && legs.length > 0 && legs.length <= 200 &&
    legs.every(leg => validId(leg?.groupId) && Number.isSafeInteger(leg.deltaPaise) && leg.deltaPaise) &&
    new Set(legs.map(leg => String(leg.groupId))).size === legs.length;
}

// POST /api/groups/balances/:memberId/settle
// Clears everything between two people by adding one settlement to each shared group. The caller sends the
// amounts they saw, so a balance that changed meanwhile is refused instead of settled unseen.
exports.settleAll = async (req, res) => {
  try {
    const me = String(req.user.id);
    const { memberId } = req.params;
    const { id, legs } = req.body || {};
    if (!validId(memberId) || memberId === me || typeof id !== 'string' || !UUID.test(id) || !validLegs(legs))
      return res.status(400).json({ message: 'Invalid settlement' });
    const wanted = legs.map(leg => ({ groupId: String(leg.groupId), deltaPaise: leg.deltaPaise }))
      .sort((a, b) => a.groupId < b.groupId ? -1 : 1);
    const netPaise = wanted.reduce((sum, leg) => sum + leg.deltaPaise, 0);
    // Each amount set aside against another is the caller's own claim, so only the net payer can record it.
    if (netPaise > 0) return res.status(403).json({ message: 'Only the member who owes overall can settle' });

    const saved = () => Transaction.find({ 'batch.id': id }).select('+batch').lean();
    const matches = (tx, leg) => {
      const { from, to } = settlementSides(tx);
      return String(tx.userId) === me && from === (leg.deltaPaise < 0 ? me : memberId) &&
        to === (leg.deltaPaise < 0 ? memberId : me) && storedPaise(tx.amount) === Math.abs(leg.deltaPaise);
    };
    const done = rows => res.json({ id, transactionId: rows.find(tx => tx.batch.lead)._id, paidPaise: -netPaise || 0 });
    const recordedLegs = rows => rows.every(tx => wanted.some(leg => leg.groupId === String(tx.groupId) && matches(tx, leg)));
    const conflict = () => res.status(409).json({ message: 'This payment was already recorded with other details. Refresh and check your balances.' });

    // Balances are read before the retry check, so a retry never looks like a changed balance.
    const { people: [person] } = await sharedBalances(me, memberId);
    const recorded = await saved();
    if (!recordedLegs(recorded)) return conflict();
    if (recorded.length === wanted.length) return done(recorded);
    const missing = wanted.filter(leg => !recorded.some(tx => String(tx.groupId) === leg.groupId));
    const open = person?.groups || [];
    if (open.length !== missing.length || !missing.every(leg =>
      open.some(group => group.groupId === leg.groupId && group.deltaPaise === leg.deltaPaise)))
      return res.status(409).json({ message: 'These balances just changed. Check the new amounts and try again.' });

    const date = new Date().toISOString().split('T')[0];
    try {
      // Always in the same order, so of two simultaneous retries one adds every row and the other none.
      await Transaction.insertMany(missing.map(({ groupId, deltaPaise }) => ({
        id: `${id}:${groupId}`,
        userId: me,
        paidBy: deltaPaise < 0 ? me : memberId,
        groupId,
        amount: Math.abs(deltaPaise) / 100,
        category: 'Settlement',
        kind: 'settlement',
        date,
        notes: 'Settlement between members',
        splitDetails: [{ userId: deltaPaise < 0 ? memberId : me, shareAmount: Math.abs(deltaPaise) / 100 }],
        batch: { id, lead: groupId === wanted[0].groupId, paidPaise: -netPaise || 0 },
      })));
    } catch (err) {
      if (err.code !== 11000) throw err;
      // The same request is being saved by a simultaneous retry. Give it a moment to finish.
      for (let i = 0; i < 10; i++) {
        const rows = await saved();
        if (rows.length === wanted.length && recordedLegs(rows)) return done(rows);
        await new Promise(resolve => setTimeout(resolve, 50));
      }
      return conflict();
    }

    await GroupActivity.insertMany(missing.map(({ groupId, deltaPaise }) => ({
      groupId, type: 'settle', actorId: me,
      data: { to: deltaPaise < 0 ? memberId : me, amount: Math.abs(deltaPaise) / 100 },
    })));
    const count = `${wanted.length} shared ${wanted.length === 1 ? 'group' : 'groups'}`;
    await tell(memberId, 'All settled up', netPaise ?
      `${req.user.firstName} recorded paying you ${rupees(-netPaise)}, which settles everything between you in ${count}. Open Groups to check it.` :
      `${req.user.firstName} cancelled out equal amounts between you in ${count}. Nobody had to pay.`);
    return done(await saved());
  } catch (err) {
    reportError('Settle all error:', err);
    res.status(500).json({ message: 'Server error' });
  }
};

// The groups were cleared by one payment, so they are restored together. Account postings stay as they are.
exports.reverseBatch = async (req, res, tx) => {
  const me = String(req.user.id);
  if (String(tx.userId) !== me)
    return res.status(403).json({ message: 'Only the member who recorded this can reverse it' });
  const rows = await Transaction.find({ 'batch.id': tx.batch.id, userId: me }).select('+batch').sort({ id: 1 });
  const groups = await Group.find({ _id: { $in: rows.map(row => row.groupId) } }).select('members');
  if (groups.some(group => !active(group, me)))
    return res.status(409).json({ message: 'You have left a group this payment covered, so it can’t be reversed.' });
  let other = null;
  for (const row of rows) {
    const reversed = await Transaction.findOneAndUpdate({ _id: row._id, reversedAt: null },
      { $currentDate: { reversedAt: true }, $inc: { __v: 1 } });
    if (!reversed) continue;
    const { from, to } = settlementSides(row);
    await GroupActivity.create({
      groupId: row.groupId, type: 'settle_reversed', actorId: me,
      data: { to, amount: storedPaise(row.amount) / 100 },
    });
    if (row.batch.lead) other = from === me ? to : from;
  }
  if (other) await tell(other, 'Repayment reversed', tx.batch.paidPaise ?
    `${req.user.firstName} reversed a repayment of ${rupees(tx.batch.paidPaise)} that covered ${rows.length} shared groups. If you added it to your account, open Groups to remove it.` :
    `${req.user.firstName} restored the amounts between you that had cancelled out.`);
  return res.json(await Transaction.findById(tx._id));
};
