const { isObjectIdOrHexString: validId } = require('mongoose');
const Account = require('../models/Account');
const Transfer = require('../models/Transfer');
const { Transaction } = require('../models/Budget');
const { balances, ownedAccounts } = require('../utils/accountLedger');

exports.list = async (req, res) => {
  const userId = req.user.id;
  const accounts = await ownedAccounts(userId).lean();
  const [postings, transfers] = await Promise.all([
    Transaction.find({ 'posting.userId': userId }).select('posting').lean(),
    Transfer.find({ userId, reversedAt: null }).select('from to amountPaise').lean(),
  ]);
  res.json({ accounts: balances(accounts, postings, transfers) });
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
    { $currentDate: { selectedAt: true } }, { new: true },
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
    { ...filter, reversedAt: null }, { $currentDate: { reversedAt: true } }, { new: true },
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
    { userId: req.user.id, _id: req.params.id }, update, { new: true, runValidators: true },
  );
  if (!account) return res.status(404).json({ message: 'Account unavailable' });
  res.json({ account });
};
