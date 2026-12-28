const { isObjectIdOrHexString: validId } = require('mongoose');
const Account = require('../models/Account');
const Category = require('../models/Category');
const HistoryBatch = require('../models/HistoryBatch');
const { Transaction } = require('../models/Budget');
const { validDate } = require('../utils/entryValidation');
const { indiaDay } = require('../utils/recurringDate');
const { eligibleHistory, signedPaise } = require('../utils/accountHistory');

const LIMIT = 200;

function ownedAccount(req) {
  return validId(req.params.id) ? Account.findOne({ userId: req.user.id, _id: req.params.id }).lean() : null;
}

async function categoryMap(userId) {
  const categories = await Category.find({ userId }).select('type').lean();
  return new Map(categories.map(item => [String(item._id), item]));
}

function linkedFilter(batch) {
  return { 'posting.userId': batch.userId, 'posting.accountId': batch.accountId, 'posting.historyBatchId': batch._id };
}

async function summary(batch) {
  return {
    _id: batch._id, createdAt: batch.createdAt, undoneAt: batch.undoneAt,
    count: batch.entries.length, totalPaise: batch.totalPaise,
    linked: await Transaction.countDocuments(linkedFilter(batch)),
  };
}

exports.list = async (req, res) => {
  const { month, categoryId } = req.query;
  if (month !== undefined && (typeof month !== 'string' || !validDate(`${month}-01`)))
    return res.status(400).json({ message: 'Invalid month' });
  if (categoryId !== undefined && !validId(categoryId))
    return res.status(400).json({ message: 'Invalid category' });
  const account = await ownedAccount(req);
  if (!account) return res.status(404).json({ message: 'Account unavailable' });
  const cutoff = indiaDay(account.createdAt);
  const filter = eligibleHistory(req.user.id, cutoff);
  if (month) filter.date.$gte = `${month}-01`;
  if (month && `${month}-31` < cutoff) filter.date.$lte = `${month}-31`;
  if (categoryId) filter.categoryId = categoryId;
  const [rows, categories] = await Promise.all([
    Transaction.find(filter).sort({ date: -1, _id: -1 }).limit(LIMIT + 1)
      .select('date category categoryId amount notes __v').lean(),
    categoryMap(req.user.id),
  ]);
  const page = rows.slice(0, LIMIT);
  const entries = page.map(tx => ({
    _id: tx._id, version: tx.__v || 0, date: tx.date, category: tx.category, notes: tx.notes,
    deltaPaise: signedPaise(tx, categories),
  })).filter(tx => tx.deltaPaise);
  res.json({ cutoff, entries, more: rows.length > LIMIT, needsReview: page.length - entries.length });
};

// Safe to repeat. The version and missing posting guard every row, so a retry finishes an
// interrupted batch without touching entries that were edited or linked in the meantime.
async function linkEntries(batch) {
  const { userId, accountId, _id } = batch;
  const rows = await Transaction.find({ userId, _id: { $in: batch.entries.map(e => e.transactionId) } })
    .select('categoryId').lean();
  const categories = new Map(rows.map(tx => [String(tx._id), tx.categoryId]));
  const present = batch.entries.filter(e => categories.has(String(e.transactionId)));
  if (!batch.undoneAt && present.length) {
    await Transaction.bulkWrite(present.map(entry => ({
      updateOne: {
        // A missing version belongs to entries written before versioning.
        filter: { _id: entry.transactionId, userId, groupId: null, posting: null,
          __v: entry.version || { $in: [0, null] } },
        update: {
          $set: { posting: { userId, accountId, categoryId: categories.get(String(entry.transactionId)),
            deltaPaise: 0, historyBatchId: _id } },
          $inc: { __v: 1 },
        },
      },
    })), { ordered: false });
  }
  // An undo may have finished while these rows were being written.
  const latest = await HistoryBatch.findById(_id).lean();
  if (latest.undoneAt) await unlinkEntries(latest);
  return summary(latest);
}

function unlinkEntries(batch) {
  return Transaction.updateMany(linkedFilter(batch), { $unset: { posting: 1 }, $inc: { __v: 1 } });
}

exports.link = async (req, res) => {
  const { requestId, entries } = req.body || {};
  const userId = req.user.id;
  if (typeof requestId !== 'string' || !requestId.trim() || requestId.length > 100 ||
      !Array.isArray(entries) || !entries.length || entries.length > LIMIT ||
      !entries.every(e => e && typeof e.id === 'string' && validId(e.id) &&
        Number.isSafeInteger(e.version) && e.version >= 0) ||
      new Set(entries.map(e => e.id.toLowerCase())).size !== entries.length)
    return res.status(400).json({ message: `Select between 1 and ${LIMIT} entries.` });
  const account = await ownedAccount(req);
  if (!account) return res.status(404).json({ message: 'Account unavailable' });

  const versions = new Map(entries.map(e => [e.id.toLowerCase(), e.version]));
  async function replay(batch) {
    if (String(batch.accountId) !== String(account._id) || batch.entries.length !== versions.size ||
        batch.entries.some(e => versions.get(String(e.transactionId)) !== e.version))
      return res.status(409).json({ message: 'Request ID already used' });
    return res.json({ batch: await linkEntries(batch) });
  }
  await HistoryBatch.init();
  const existing = await HistoryBatch.findOne({ userId, requestId }).lean();
  if (existing) return replay(existing);

  const [rows, categories] = await Promise.all([
    Transaction.find({ ...eligibleHistory(userId, indiaDay(account.createdAt)), _id: { $in: [...versions.keys()] } })
      .select('categoryId amount __v').lean(),
    categoryMap(userId),
  ]);
  const amounts = new Map(rows.filter(tx => (tx.__v || 0) === versions.get(String(tx._id)))
    .map(tx => [String(tx._id), signedPaise(tx, categories)]));
  const conflicts = [...versions.keys()].filter(id => !amounts.get(id));
  if (conflicts.length)
    return res.status(409).json({ message: 'Some entries changed. Refresh the list and review them again.', conflicts });

  try {
    const batch = await HistoryBatch.create({
      userId, accountId: account._id, requestId,
      entries: [...versions].map(([transactionId, version]) => ({ transactionId, version })),
      totalPaise: [...amounts.values()].reduce((sum, value) => sum + value, 0),
    });
    return res.status(201).json({ batch: await linkEntries(batch.toObject()) });
  } catch (err) {
    if (err.code !== 11000) throw err;
    return replay(await HistoryBatch.findOne({ userId, requestId }).lean());
  }
};

exports.batches = async (req, res) => {
  const account = await ownedAccount(req);
  if (!account) return res.status(404).json({ message: 'Account unavailable' });
  const filter = { userId: req.user.id, accountId: account._id };
  if (req.query.before !== undefined) {
    if (!validId(req.query.before)) return res.status(400).json({ message: 'Invalid cursor' });
    filter._id = { $lt: req.query.before };
  }
  const batches = await HistoryBatch.find(filter).sort({ _id: -1 }).limit(20).lean();
  res.json({ batches: await Promise.all(batches.map(summary)) });
};

// Removes only links this batch still owns. Edits to amounts, dates and notes stay in place.
// Entries moved to another account or deleted since are left alone and returned for review.
exports.undo = async (req, res) => {
  const userId = req.user.id;
  const filter = { userId, accountId: req.params.id, _id: req.params.batchId };
  const batch = await HistoryBatch.findOneAndUpdate(
    { ...filter, undoneAt: null }, { $currentDate: { undoneAt: true } }, { returnDocument: 'after' },
  ).lean() || await HistoryBatch.findOne(filter).lean();
  if (!batch) return res.status(404).json({ message: 'Batch unavailable' });
  const { modifiedCount: restored } = await unlinkEntries(batch);
  const rows = await Transaction.find({ _id: { $in: batch.entries.map(e => e.transactionId) },
    $or: [{ userId }, { paidBy: userId }] }).select('date category notes +posting').lean();
  const moved = rows.filter(tx => tx.posting && String(tx.posting.userId) === String(userId))
    .map(({ _id, date, category, notes, posting }) => ({ _id, date, category, notes, accountId: posting.accountId }));
  res.json({ batch: await summary(batch), restored,
    conflicts: { moved, deleted: batch.entries.length - rows.length } });
};
