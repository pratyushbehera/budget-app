const { isObjectIdOrHexString: validId } = require('mongoose');
const Account = require('../models/Account');
const Group = require('../models/Group');
const RepaymentPosting = require('../models/RepaymentPosting');
const User = require('../models/User');
const { Transaction } = require('../models/Budget');
const { active, repaymentPaise, settlements, settlementSides, storedPaise } = require('../utils/groupLedger');

const LIMIT = 50;

function mine(userId) {
  return { $and: [settlements, { $or: [
    { paidBy: userId }, { paidBy: null, userId }, { 'splitDetails.userId': userId },
  ] }] };
}

// An account added after the repayment was recorded already has it in the opening balance.
// ObjectId timestamps are whole seconds.
function covered(account, tx) {
  return Math.floor(account.createdAt.getTime() / 1000) > tx._id.getTimestamp().getTime() / 1000;
}

exports.list = async (req, res) => {
  const userId = req.user.id;
  const { groupId, before } = req.query;
  if ([groupId, before].some(id => id !== undefined && !validId(id)))
    return res.status(400).json({ message: 'Invalid group or cursor' });
  const filter = mine(userId);
  if (groupId) filter.groupId = groupId;
  // Without a group, a payment across groups is listed once.
  else filter['batch.lead'] = { $ne: false };
  if (before) filter._id = { $lt: before };
  const rows = await Transaction.find(filter).sort({ _id: -1 }).limit(LIMIT).select('+batch').lean();
  const others = rows.map(tx => {
    const { from, to } = settlementSides(tx);
    return from === String(userId) ? to : from;
  });
  const batches = [...new Set(rows.filter(tx => tx.batch).map(tx => tx.batch.id))];
  const legs = batches.length ? await Transaction.find({ ...mine(userId), 'batch.id': { $in: batches } })
    .select('+batch').lean() : [];
  const postingKey = tx => tx.batch ? legs.find(leg => leg.batch.id === tx.batch.id && leg.batch.lead)._id : tx._id;
  const [postings, accounts, groups, people] = await Promise.all([
    RepaymentPosting.find({ userId, transactionId: { $in: rows.map(postingKey) } }).lean(),
    Account.find({ userId }).select('createdAt').lean(),
    Group.find({ _id: { $in: [...rows, ...legs].map(tx => tx.groupId) } }).select('name members').lean(),
    User.find({ _id: { $in: others.filter(validId) } }).select('firstName').lean(),
  ]);
  const byId = (items, key = '_id') => new Map(items.map(item => [String(item[key]), item]));
  const posted = byId(postings, 'transactionId');
  const groupsById = byId(groups);
  const names = byId(people);
  return res.json({
    more: rows.length === LIMIT,
    repayments: rows.map((tx, index) => {
      const group = groupsById.get(String(tx.groupId));
      return {
        _id: tx._id, id: tx.id, date: tx.date, groupId: tx.groupId, groupName: group?.name,
        person: names.get(others[index])?.firstName, deltaPaise: repaymentPaise(tx, userId),
        reversedAt: tx.reversedAt, accountId: posted.get(String(postingKey(tx)))?.accountId || null,
        accounts: accounts.filter(account => !covered(account, tx)).map(account => account._id),
        canReverse: !tx.reversedAt && String(tx.batch ? tx.userId : settlementSides(tx).from) === String(userId) &&
          !!group && !!active(group, userId),
        // Every group this payment cleared. Positive amounts were owed to the caller.
        across: tx.batch && legs.filter(leg => leg.batch.id === tx.batch.id).map(leg => ({
          groupId: leg.groupId, name: groupsById.get(String(leg.groupId))?.name,
          deltaPaise: (settlementSides(leg).from === String(userId) ? -1 : 1) * storedPaise(leg.amount) })),
      };
    }),
  });
};

// Sets, moves or clears only the caller's side. Repeating a request leaves the same single posting.
exports.confirm = async (req, res) => {
  const userId = req.user.id;
  const { accountId } = req.body || {};
  if (!validId(req.params.id) || (accountId !== null && !validId(accountId)))
    return res.status(400).json({ message: 'Choose one of your accounts' });
  let tx = await Transaction.findOne({ ...mine(userId), _id: req.params.id }).select('+batch');
  // One payment is one account entry, whichever group it was opened from.
  if (tx?.batch && !tx.batch.lead)
    tx = await Transaction.findOne({ ...mine(userId), 'batch.id': tx.batch.id, 'batch.lead': true }).select('+batch');
  if (!tx) return res.status(404).json({ message: 'Repayment unavailable' });
  const key = { userId, transactionId: tx._id };
  if (accountId === null) {
    await RepaymentPosting.deleteOne(key);
    return res.json({ accountId: null });
  }
  if (tx.reversedAt) return res.status(409).json({ message: 'This repayment was reversed. Refresh to see the latest.' });
  const account = await Account.findOne({ userId, _id: accountId });
  if (!account) return res.status(404).json({ message: 'Account unavailable' });
  if (covered(account, tx))
    return res.status(400).json({ message: 'You added this account after the repayment, so its opening balance already includes it.' });
  const deltaPaise = repaymentPaise(tx, userId);
  if (!deltaPaise) return res.status(400).json({ message: 'No money changed hands in this repayment' });
  const save = () => RepaymentPosting.findOneAndUpdate(key,
    { $set: { accountId }, $setOnInsert: { deltaPaise } }, { upsert: true, runValidators: true });
  // Two first confirmations at once: the loser updates the row the winner inserted.
  await save().catch(err => {
    if (err.code !== 11000) throw err;
    return save();
  });
  return res.json({ accountId });
};
