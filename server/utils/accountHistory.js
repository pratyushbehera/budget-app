const { paise } = require('./groupLedger');

// Unassigned personal entries dated up to the day the account was added. Its opening balance
// already includes them. Transfers and adjustments live in their own collections.
function eligibleHistory(userId, cutoff) {
  return {
    userId, paidBy: { $in: [null, userId] }, groupId: null, posting: null,
    kind: { $ne: 'settlement' }, 'splitDetails.0': { $exists: false }, date: { $lte: cutoff },
  };
}

// Zero marks an entry whose amount or category needs attention before it can be linked.
function signedPaise(tx, categories) {
  const category = categories.get(String(tx.categoryId));
  return category ? (category.type === 'Income' ? 1 : -1) * paise(tx.amount) || 0 : 0;
}

module.exports = { eligibleHistory, signedPaise };
