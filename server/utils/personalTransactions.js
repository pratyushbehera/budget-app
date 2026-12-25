const { Transaction } = require('../models/Budget');
const { isSettlement } = require('./groupLedger');

function personalView(tx, userId) {
  const row = tx.toObject ? tx.toObject() : { ...tx };
  if (row.posting && String(row.posting.userId) === String(userId)) {
    row.accountId = row.posting.accountId;
  }
  delete row.posting;
  if (!tx.groupId) return row;
  if (isSettlement(tx)) return null;
  const share = tx.splitDetails.find(s => String(s.userId) === String(userId));
  const canEdit = String(tx.paidBy || tx.userId) === String(userId);
  if (!share?.shareAmount && !canEdit) return null;
  return {
    ...row, amount: share?.shareAmount || 0, groupAmount: tx.amount,
    category: 'Group expense', categoryId: null, type: 'Expense', canEdit,
    splitDetails: canEdit ? row.splitDetails : undefined,
  };
}

async function personalTransactions(userId, date, limit) {
  const filter = {
    $or: [
      { groupId: null, paidBy: userId },
      { groupId: null, paidBy: null, userId },
      { groupId: { $ne: null }, 'splitDetails.userId': userId },
      { groupId: { $ne: null }, paidBy: userId },
    ],
  };
  if (date) filter.date = date;
  const rows = await Transaction.find(filter, '+posting').sort({ date: -1 });
  const result = rows.map(tx => personalView(tx, userId)).filter(Boolean);
  return limit ? result.slice(0, Number(limit)) : result;
}

module.exports = { personalTransactions, personalView };
