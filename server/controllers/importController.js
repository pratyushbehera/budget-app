const { createHash } = require('node:crypto');
const { isObjectIdOrHexString: validId, Types: { ObjectId } } = require('mongoose');
const Account = require('../models/Account');
const Category = require('../models/Category');
const HistoryBatch = require('../models/HistoryBatch');
const { Transaction } = require('../models/Budget');
const { indiaDay } = require('../utils/recurringDate');
const { matchRow, recordedMoney } = require('../utils/statementMatches');

const LIMIT = 500;

function validRow(row) {
  return row && typeof row.date === 'string' && /^[1-9]\d{3}-\d\d-\d\d$/.test(row.date) &&
    Number.isFinite(Date.parse(row.date)) && new Date(row.date).toISOString().startsWith(row.date) &&
    Number.isSafeInteger(row.units) && row.units !== 0 && Math.abs(row.units) <= 999999999999 &&
    typeof row.notes === 'string' && row.notes.length <= 200 &&
    typeof row.reference === 'string' && row.reference.length <= 100;
}

// A bank reference identifies one posting. Without it, be conservative about identical rows.
function identity(user, account, row) {
  const key = row.reference.trim() ? ['ref', row.reference.trim()] :
    ['entry', row.date, row.units, row.notes.trim().toLowerCase().replace(/\s+/g, ' ')];
  return `import-${  createHash('sha256').update(JSON.stringify([user, account, ...key])).digest('hex')}`;
}

// A simultaneous import may have written some entries first. List only the ones this batch holds.
async function trimBatch(batchId, rows, ids) {
  const held = await Transaction.find({ 'posting.historyBatchId':batchId }).select('id').lean();
  if (!held.length) return HistoryBatch.deleteOne({ _id:batchId });
  return HistoryBatch.updateOne({ _id:batchId }, { $set:{
    entries:held.map(({ _id }) => ({ transactionId:_id, version:0 })),
    totalPaise:held.reduce((sum,{ id }) => sum + rows[ids.indexOf(id)].units,0) } });
}

exports.processStatement = async (req, res) => {
  const { rows, accountId, confirm, keepBalance = false } = req.body || {};
  const userId = req.user.id;
  if (!validId(accountId) || !Array.isArray(rows) || !rows.length || rows.length > LIMIT ||
      !rows.every(validRow) || typeof confirm !== 'boolean' || typeof keepBalance !== 'boolean')
    return res.status(400).json({ message:`Check the account, dates and amounts. Import up to ${LIMIT} rows.` });
  const account = await Account.findOne({ userId, _id:accountId });
  if (!account) return res.status(404).json({ message:'Account unavailable' });
  const categories = await Category.find({ userId }).lean();
  const byId = new Map(categories.map(c => [String(c._id), c]));
  const ids = rows.map(row => identity(userId, account.id, row));
  const [existing, recorded] = await Promise.all([
    Transaction.find({ userId, id:{ $in:ids } }).select('id').lean(),
    recordedMoney(userId, account, rows, byId),
  ]);
  const seen = new Set(existing.map(t=>t.id));
  // The opening balance already includes entries up to the day the account was added.
  const openedOn = indiaDay(account.createdAt);
  const matches = [];
  const documents = [];
  const statuses = [];
  for (const [index,row] of rows.entries()) {
    const id = ids[index];
    const match = seen.has(id) ? null : matchRow(row, recorded);
    const status = seen.has(id) ? 'duplicate' : match ? 'possible' : 'new';
    seen.add(id);
    matches.push(match);
    statuses.push(status);
    if (!confirm || status === 'duplicate' || (status === 'possible' && row.allowMatch !== true)) continue;
    const category = byId.get(row.categoryId);
    if (!category || category.type !== (row.units > 0 ? 'Income' : 'Expense'))
      return res.status(400).json({ message:'Select a matching personal category for every included row.' });
    documents.push({ id, userId, paidBy:userId, date:row.date, notes:row.notes.trim(),
      amount:Math.abs(row.units)/100, categoryId:category._id, category:category.name,
      posting:{ userId, accountId:account._id, categoryId:category._id, deltaPaise:row.units } });
  }
  if (!confirm) return res.json({ statuses, matches, openedOn });
  let added = 0;
  if (documents.length) {
    const covered = keepBalance ? documents.filter(document => document.date <= openedOn) : [];
    const batchId = new ObjectId();
    for (const { posting } of covered) Object.assign(posting, { deltaPaise:0, historyBatchId:batchId });
    // The unique transaction ID also guards simultaneous retries. Never mutate an existing entry.
    const operations = await Promise.all(documents.map(async document => {
      const transaction = new Transaction(document);
      document._id = transaction._id;
      await transaction.validate();
      return { updateOne:{ filter:{ id:document.id },update:{ $setOnInsert:transaction.toObject() },upsert:true } };
    }));
    // Linked the same way as older entries, so the account's history can list and undo the batch.
    if (covered.length) await HistoryBatch.create({ _id:batchId, userId, accountId:account._id,
      requestId:`import-${batchId}`,
      entries:covered.map(({ _id }) => ({ transactionId:_id, version:0 })),
      totalPaise:covered.reduce((sum,{ id }) => sum + rows[ids.indexOf(id)].units,0) });
    const result = await Transaction.bulkWrite(operations, { ordered:false });
    added = result.upsertedCount;
    if (covered.length && added < documents.length) await trimBatch(batchId, rows, ids);
  }
  res.json({ added, skipped:rows.length-added });
};
