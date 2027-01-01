const { isObjectIdOrHexString: validId } = require('mongoose');
const { Goal, Contribution, MOST_PAISE } = require('../models/Goal');
const Account = require('../models/Account');
const Transfer = require('../models/Transfer');
const { indiaDay } = require('../utils/recurringDate');

const DAY = 86400000;
const validPaise = value => Number.isSafeInteger(value) && value > 0 && value <= MOST_PAISE;
const transferId = contribution => `goal:${contribution._id}`;
const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };

function readGoal({ name, targetPaise, dueMonth } = {}) {
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 80 || !validPaise(targetPaise))
    fail(400, 'Enter a name of up to 80 characters and a target above ₹0');
  if (dueMonth !== undefined && (typeof dueMonth !== 'string' || !Goal.schema.path('dueMonth').options.match.test(dueMonth)))
    fail(400, 'Choose a valid deadline month (YYYY-MM)');
  return { name: name.trim(), targetPaise, dueMonth };
}

function readEntry({ amountPaise, date } = {}) {
  if (!validPaise(amountPaise)) fail(400, 'Enter an amount above ₹0');
  const real = typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    !Number.isNaN(Date.parse(date)) && new Date(date).toISOString().startsWith(date);
  // A day of slack, because the person's own date can be ahead of India's.
  if (!real || date > indiaDay(new Date(Date.now() + DAY))) fail(400, 'Choose a date that isn’t in the future');
  return { amountPaise, date };
}

async function findGoal(req) {
  const goal = validId(req.params.id) && await Goal.findOne({ _id: req.params.id, userId: req.user.id }).lean();
  return goal || fail(404, 'Goal not found');
}

async function findEntry(req) {
  const { id, entryId } = req.params;
  const entry = validId(id) && validId(entryId) && await Contribution.findOne({ _id: entryId, goalId: id, userId: req.user.id }).lean();
  return entry || fail(404, 'Contribution not found');
}

// Leaves out entries whose transfer was reversed, or never recorded because the server stopped half way.
async function counted(userId, filter = {}) {
  const entries = await Contribution.find({ ...filter, userId }).sort({ date: -1, _id: -1 }).lean();
  const moved = entries.filter(entry => entry.move);
  if (!moved.length) return entries;
  const transfers = await Transfer.find({ userId, requestId: { $in: moved.map(transferId) }, reversedAt: null }).select('requestId').lean();
  const live = new Set(transfers.map(transfer => transfer.requestId));
  return entries.filter(entry => !entry.move || live.has(transferId(entry)));
}

exports.list = async (req, res) => {
  const [goals, entries] = await Promise.all([Goal.find({ userId: req.user.id }).sort({ _id: 1 }).lean(), counted(req.user.id)]);
  const saved = new Map();
  for (const entry of entries) saved.set(String(entry.goalId), (saved.get(String(entry.goalId)) || 0) + entry.amountPaise);
  res.json({ goals: goals.map(({ _id, name, targetPaise, dueMonth }) =>
    ({ _id, name, targetPaise, dueMonth, savedPaise: saved.get(String(_id)) || 0 })) });
};

exports.create = async (req, res) => {
  const goal = await Goal.create({ ...readGoal(req.body), userId: req.user.id });
  res.status(201).json({ goal });
};

exports.update = async (req, res) => {
  const { dueMonth, ...values } = readGoal(req.body);
  await findGoal(req);
  const goal = await Goal.findOneAndUpdate({ _id: req.params.id, userId: req.user.id },
    dueMonth ? { $set: { ...values, dueMonth } } : { $set: values, $unset: { dueMonth: 1 } },
    { returnDocument: 'after', runValidators: true });
  res.json({ goal });
};

// Transfers stay, because the money really moved. Only the goal and its history go.
exports.remove = async (req, res) => {
  const { _id } = await findGoal(req);
  await Contribution.deleteMany({ goalId: _id, userId: req.user.id });
  await Goal.deleteOne({ _id, userId: req.user.id });
  res.json({ ok: true });
};

exports.contributions = async (req, res) => {
  const goal = await findGoal(req);
  const entries = await counted(req.user.id, { goalId: goal._id });
  res.json({ contributions: entries.map(({ _id, amountPaise, date, move }) => ({ _id, amountPaise, date, move })) });
};

async function readMove(move, userId) {
  if (move === undefined || move === null) return undefined;
  const { from, to } = move;
  if (!validId(from) || !validId(to) || String(from).toLowerCase() === String(to).toLowerCase())
    fail(400, 'Choose two different accounts');
  const accounts = await Account.find({ userId, _id: { $in: [from, to] } }).select('type').lean();
  if (accounts.length !== 2) fail(404, 'Account unavailable');
  if (accounts.some(account => account.type === 'card')) fail(400, 'A credit card can’t hold savings. Choose a bank, wallet or cash account.');
  return { from, to };
}

exports.contribute = async (req, res) => {
  const userId = req.user.id;
  const { requestId } = req.body || {};
  const values = readEntry(req.body);
  if (typeof requestId !== 'string' || !requestId.trim() || requestId.length > 100) fail(400, 'Invalid request ID');
  const goal = await findGoal(req);
  const move = await readMove(req.body.move, userId);
  let entry;
  try {
    entry = await Contribution.create({ ...values, userId, goalId: goal._id, requestId, move });
  } catch (err) {
    if (err.code !== 11000) throw err;
    // The same form sent again, for example after a lost reply.
    entry = await Contribution.findOne({ userId, requestId });
    const sides = value => value ? `${value.from}:${value.to}`.toLowerCase() : '';
    if (!entry?.goalId.equals(goal._id) || entry.amountPaise !== values.amountPaise || entry.date !== values.date ||
        sides(entry.move) !== sides(move)) fail(409, 'This contribution was already added');
  }
  if (move) {
    await Transfer.create({ ...move, userId, amountPaise: entry.amountPaise, requestId: transferId(entry) })
      .catch(err => { if (err.code !== 11000) throw err; });
  }
  return res.status(201).json({ contribution: { _id: entry._id, ...values, move } });
};

exports.correct = async (req, res) => {
  const values = readEntry(req.body);
  const entry = await findEntry(req);
  if (entry.move && entry.amountPaise !== values.amountPaise)
    fail(409, 'This contribution moved money between accounts. Remove it and add it again to change the amount.');
  await Contribution.updateOne({ _id: entry._id, userId: req.user.id }, { $set: values }, { runValidators: true });
  res.json({ ok: true });
};

// Reverses the transfer first. If the second step fails, the entry no longer counts and can be ignored.
exports.withdraw = async (req, res) => {
  const entry = await findEntry(req);
  const userId = req.user.id;
  if (entry.move) await Transfer.updateOne({ userId, requestId: transferId(entry), reversedAt: null }, { $currentDate: { reversedAt: true } });
  await Contribution.deleteOne({ _id: entry._id, userId });
  res.json({ ok: true });
};
