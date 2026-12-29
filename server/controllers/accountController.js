const { isObjectIdOrHexString: validId } = require('mongoose');
const Adjustment = require('../models/BalanceAdjustment');
const Account = require('../models/Account');
const Transfer = require('../models/Transfer');
const currentAccounts = require('../utils/currentAccounts');

const TYPES = ['bank', 'wallet', 'cash', 'card'];
const CARD_HELP = 'Choose statement and due days from 1 to 31, and a positive limit if you add one';
const day = value => Number.isInteger(value) && value >= 1 && value <= 31;

function cardDetails(card) {
  if (!day(card?.statementDay) || !day(card.dueDay) ||
      (card.limitPaise !== undefined && (!Number.isSafeInteger(card.limitPaise) || card.limitPaise <= 0))) return null;
  return { statementDay: card.statementDay, dueDay: card.dueDay, limitPaise: card.limitPaise };
}

exports.list = async (req, res) => {
  res.json({ accounts: await currentAccounts(req.user.id) });
};

exports.create = async (req, res) => {
  const { name, type, openingPaise = 0, openingBilledPaise = 0 } = req.body || {};
  if (typeof name !== 'string' || !name.trim() || !TYPES.includes(type) || !Number.isSafeInteger(openingPaise))
    return res.status(400).json({ message: 'Provide a name and integer opening balance in paise' });
  const body = { userId: req.user.id, name, type, openingPaise };
  if (type === 'card') {
    body.card = cardDetails(req.body.card);
    if (!body.card) return res.status(400).json({ message: CARD_HELP });
    if (!Number.isSafeInteger(openingBilledPaise) || openingBilledPaise < 0 || openingBilledPaise > Math.max(0, -openingPaise))
      return res.status(400).json({ message: 'The amount already billed cannot be more than you owe' });
    body.openingBilledPaise = openingBilledPaise;
  }
  const account = await Account.create(body);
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
  if (typeof name !== 'string' || !name.trim() || !TYPES.includes(type))
    return res.status(400).json({ message: 'Invalid account name or type' });
  const update = { $set: { name, type } };
  if (type === 'card') {
    if (goal) return res.status(400).json({ message: 'A credit card cannot have a savings goal' });
    if (req.body.card !== undefined) {
      update.$set.card = cardDetails(req.body.card);
      if (!update.$set.card) return res.status(400).json({ message: CARD_HELP });
    }
  }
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
  // What a balance means differs for cards, so an account never becomes one or stops being one.
  const owned = { userId: req.user.id, _id: req.params.id };
  const account = await Account.findOneAndUpdate(
    { ...owned, type: type === 'card' ? 'card' : { $ne: 'card' } }, update, { returnDocument: 'after', runValidators: true },
  );
  if (!account && await Account.exists(owned))
    return res.status(400).json({ message: 'A credit card cannot change to or from another account type' });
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
