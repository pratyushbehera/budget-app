const Adjustment = require('../models/BalanceAdjustment');
const Transfer = require('../models/Transfer');
const RepaymentPosting = require('../models/RepaymentPosting');
const { Transaction } = require('../models/Budget');
const { balances, ownedAccounts } = require('./accountLedger');
const { cardBill } = require('./cardBill');
const { indiaDay } = require('./recurringDate');

function cardEntries(id, postings, transfers, adjustments, repayments) {
  const mine = value => String(value) === String(id);
  return [
    ...postings.filter(tx => mine(tx.posting.accountId)).map(tx => ({ date: tx.date, paise: tx.posting.deltaPaise })),
    ...transfers.filter(item => mine(item.from) || mine(item.to)).map(item =>
      ({ date: indiaDay(item.createdAt), paise: mine(item.to) ? item.amountPaise : -item.amountPaise })),
    ...[...adjustments, ...repayments].filter(item => mine(item.accountId)).map(item =>
      ({ date: indiaDay(item.createdAt), paise: item.deltaPaise })),
  ];
}

// Accounts with balances, and the latest bill for credit cards.
module.exports = async function currentAccounts(userId, today = indiaDay()) {
  const accounts = await ownedAccounts(userId).lean();
  const [postings, transfers, adjustments, repayments] = await Promise.all([
    Transaction.find({ 'posting.userId': userId }).select('posting date').lean(),
    Transfer.find({ userId, reversedAt: null }).select('from to amountPaise createdAt').lean(),
    Adjustment.find({ userId }).select('accountId deltaPaise sequence createdAt').lean(),
    RepaymentPosting.find({ userId }).select('accountId deltaPaise createdAt').lean(),
  ]);
  return balances(accounts, postings, transfers, adjustments, repayments).map(account => account.type !== 'card' ? account :
    { ...account, bill: cardBill(account, cardEntries(account._id, postings, transfers, adjustments, repayments), today) });
};
