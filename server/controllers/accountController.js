const { isObjectIdOrHexString: validId } = require('mongoose');
const Adjustment = require('../models/BalanceAdjustment');
const Account = require('../models/Account');
const Transfer = require('../models/Transfer');
const RepaymentPosting = require('../models/RepaymentPosting');
const { Transaction } = require('../models/Budget');
const { balances, ownedAccounts } = require('../utils/accountLedger');

async function currentAccounts(userId) {
  const accounts = await ownedAccounts(userId).lean();
  const [postings, transfers, adjustments, repayments] = await Promise.all([
    Transaction.find({ 'posting.userId': userId }).select('posting').lean(),
    Transfer.find({ userId, reversedAt: null }).select('from to amountPaise').lean(),
    Adjustment.find({ userId }).select('accountId deltaPaise sequence').lean(),
    RepaymentPosting.find({ userId }).select('accountId deltaPaise').lean(),
  ]);
  return balances(accounts, postings, transfers, adjustments, repayments);
}

exports.list = async (req, res) => {
  res.json({ accounts: await currentAccounts(req.user.id) });
};

exports.create = async (req, res) => {
  const { name, type, openingPaise = 0 } = req.body || {};
  if (typeof name !== 'string' || !name.trim() || !Number.isSafeInteger(openingPaise))
    return res.status(400).json({ message: 'Provide a name and integer opening balance in paise' });
  const account = await Account.create({ userId: req.user.id, name, type, openingPaise });
  res.status(201).json({ account });
};

exports.choose = async (req, res) => {
  const account = await Account.findOneAndUpdate(
    { userId: req.user.id, _id: req.params.id },
    { $currentDate: { selectedAt: true } }, { returnDocument: 'after' },
  );
  if (!account) return res.status(404).json({ message: 'Account unavailable' });
  res.json({ account });
};

exports.transfer = async (req, res) => {
  const { from, to, amountPaise, requestId } = req.body || {};
  const userId = req.user.id;
  if (!validId(from) || !validId(to) || from.toLowerCase() === to.toLowerCase() ||
      !Number.isSafeInteger(amountPaise) || amountPaise <= 0 ||
      typeof requestId !== 'string' || !requestId.trim() || requestId.length > 100)
    return res.status(400).json({ message: 'Invalid accounts, amount in paise or request ID' });
  const count = await Account.countDocuments({ userId, _id: { $in: [from, to] } });
  if (count !== 2) return res.status(404).json({ message: 'Account unavailable' });
  try {
    const transfer = await Transfer.create({ userId, from, to, amountPaise, requestId });
    return res.status(201).json({ transfer });
  } catch (err) {
    if (err.code !== 11000) throw err;
    const transfer = await Transfer.findOne({ userId, requestId });
    if (!transfer || !transfer.from.equals(from) || !transfer.to.equals(to) ||
        transfer.amountPaise !== amountPaise)
      return res.status(409).json({ message: 'Request ID already used' });
    return res.json({ transfer });
  }
};

exports.history = async (req, res) => {
  const filter = { userId: req.user.id };
  if (req.query.before !== undefined) {
    if (!validId(req.query.before)) return res.status(400).json({ message: 'Invalid cursor' });
    filter._id = { $lt: req.query.before };
  }
  const transfers = await Transfer.find(filter).sort({ _id: -1 }).limit(50);
  res.json({ transfers });
};

exports.reverse = async (req, res) => {
  const filter = { userId: req.user.id, _id: req.params.id };
  const transfer = await Transfer.findOneAndUpdate(
    { ...filter, reversedAt: null }, { $currentDate: { reversedAt: true } }, { returnDocument: 'after' },
  ) || await Transfer.findOne(filter);
  if (!transfer) return res.status(404).json({ message: 'Transfer unavailable' });
  res.json({ transfer });
};

exports.update = async (req, res) => {
  const { name, type, goal } = req.body || {};
  if (typeof name !== 'string' || !name.trim() || !['bank', 'wallet', 'cash'].includes(type))
    return res.status(400).json({ message: 'Invalid account name or type' });
  const update = { $set: { name, type } };
  if (goal === null) update.$unset = { goal: 1 };
  else if (goal !== undefined) {
    if (typeof goal.name !== 'string' || !goal.name.trim() ||
        !Number.isSafeInteger(goal.targetPaise) || goal.targetPaise <= 0)
      return res.status(400).json({ message: 'Enter a goal name and positive target in paise' });
    if (goal.dueMonth !== undefined && (typeof goal.dueMonth !== 'string' ||
        !Account.schema.path('goal.dueMonth').options.match.test(goal.dueMonth)))
      return res.status(400).json({ message: 'Choose a valid deadline month (YYYY-MM)' });
    update.$set.goal = { name: goal.name, targetPaise: goal.targetPaise, dueMonth: goal.dueMonth };
  }
  const account = await Account.findOneAndUpdate(
    { userId: req.user.id, _id: req.params.id }, update, { returnDocument: 'after', runValidators: true },
  );
  if (!account) return res.status(404).json({ message: 'Account unavailable' });
  res.json({ account });
};

exports.adjustments = async (req, res) => {
  const userId = req.user.id;
  const accountId = req.params.id;
  if (!await Account.exists({ userId, _id: accountId }))
    return res.status(404).json({ message: 'Account unavailable' });
  const filter = { userId, accountId };
  if (req.query.before !== undefined) {
    const before = Number(req.query.before);
    if (!Number.isSafeInteger(before) || before < 1)
      return res.status(400).json({ message: 'Invalid history cursor' });
    filter.sequence = { $lt: before };
  }
  const adjustments = await Adjustment.find(filter).sort({ sequence: -1 }).limit(20)
    .select('sequence createdAt recordedPaise actualPaise deltaPaise reason').lean();
  return res.json({ adjustments });
};

exports.reconcile = async (req, res) => {
  const userId = req.user.id;
  const accountId = req.params.id;
  const { recordedPaise, actualPaise, version, reason, requestId } = req.body || {};
  if (!validId(accountId) || !Number.isSafeInteger(recordedPaise) || !Number.isSafeInteger(actualPaise) ||
      !Number.isSafeInteger(actualPaise - recordedPaise) || actualPaise === recordedPaise ||
      !Number.isSafeInteger(version) || version < 0 || typeof reason !== 'string' ||
      !reason.trim() || reason.trim().length > 160 || typeof requestId !== 'string' ||
      !requestId.trim() || requestId.length > 100)
    return res.status(400).json({ message: 'Enter a different balance and a reason of up to 160 characters.' });

  const conflict = () => res.status(409).json({ message: 'Balance changed. Check the latest balance and try again.' });
  function replay(entry) {
    if (!entry || !entry.accountId.equals(accountId) || entry.sequence !== version + 1 ||
        entry.recordedPaise !== recordedPaise || entry.actualPaise !== actualPaise || entry.reason !== reason.trim())
      return conflict();
    return res.json({ adjustment: entry });
  }
  await Adjustment.init();
  const account = (await currentAccounts(userId)).find(item => item._id.equals(accountId));
  if (!account) return res.status(404).json({ message: 'Account unavailable' });
  const existing = await Adjustment.findOne({ userId, requestId });
  if (existing) return replay(existing);
  if (account.balancePaise !== recordedPaise || account.adjustmentVersion !== version) return conflict();

  try {
    const adjustment = await Adjustment.create({
      userId, accountId, requestId, reason: reason.trim(), sequence: version + 1,
      recordedPaise, actualPaise, deltaPaise: actualPaise - recordedPaise,
    });
    return res.status(201).json({ adjustment });
  } catch (err) {
    if (err.code !== 11000) throw err;
    return replay(await Adjustment.findOne({ userId, requestId }));
  }
};
