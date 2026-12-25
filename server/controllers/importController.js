const { createHash } = require('node:crypto');
const { isObjectIdOrHexString: validId } = require('mongoose');
const Account = require('../models/Account');
const Category = require('../models/Category');
const { Transaction } = require('../models/Budget');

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

exports.processStatement = async (req, res) => {
  const { rows, accountId, confirm } = req.body || {};
  const userId = req.user.id;
  if (!validId(accountId) || !Array.isArray(rows) || !rows.length || rows.length > 100 ||
      !rows.every(validRow) || typeof confirm !== 'boolean')
    return res.status(400).json({ message:'Check the account, dates and amounts. Import up to 100 rows.' });
  const account = await Account.findOne({ userId, _id:accountId });
  if (!account) return res.status(404).json({ message:'Account unavailable' });
  const categories = await Category.find({ userId }).lean();
  const byId = new Map(categories.map(c => [String(c._id), c]));
  const ids = rows.map(row => identity(userId, account.id, row));
  const existing = await Transaction.find({ userId, $or:[
    { id:{ $in:ids } }, { date:{ $in:rows.map(row=>row.date) },groupId:null },
  ] }).select('id date categoryId amount +posting').lean();
  const seen = new Set(existing.map(t=>t.id));
  const matches = new Set();
  for (const tx of existing) {
    if (tx.posting && String(tx.posting.accountId) !== account.id) continue;
    const sign = byId.get(String(tx.categoryId))?.type === 'Income' ? 1 : -1;
    matches.add(`${tx.date  }:${  tx.posting?.deltaPaise ?? sign * Math.round(tx.amount*100)}`);
  }
  const documents = [];
  const statuses = [];
  for (const [index,row] of rows.entries()) {
    const id = ids[index];
    const key = `${row.date  }:${  row.units}`;
    const status = seen.has(id) ? 'duplicate' : matches.has(key) ? 'possible' : 'new';
    seen.add(id);
    matches.add(key);
    statuses.push(status);
    if (!confirm || status === 'duplicate' || (status === 'possible' && row.allowMatch !== true)) continue;
    const category = byId.get(row.categoryId);
    if (!category || category.type !== (row.units > 0 ? 'Income' : 'Expense'))
      return res.status(400).json({ message:'Select a matching personal category for every included row.' });
    documents.push({ id, userId, paidBy:userId, date:row.date, notes:row.notes.trim(),
      amount:Math.abs(row.units)/100, categoryId:category._id, category:category.name,
      posting:{ userId, accountId:account._id, categoryId:category._id, deltaPaise:row.units } });
  }
  if (!confirm) return res.json({ statuses });
  let added = 0;
  if (documents.length) {
    // The unique transaction ID also guards simultaneous retries. Never mutate an existing entry.
    const operations = documents.map(document => {
      const transaction = new Transaction(document);
      const error = transaction.validateSync();
      if (error) throw error;
      return { updateOne:{ filter:{ id:document.id },update:{ $setOnInsert:transaction.toObject() },upsert:true } };
    });
    const result = await Transaction.bulkWrite(operations, { ordered:false });
    added = result.upsertedCount;
  }
  res.json({ added, skipped:rows.length-added });
};
