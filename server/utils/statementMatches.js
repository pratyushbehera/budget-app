const Account = require('../models/Account');
const RepaymentPosting = require('../models/RepaymentPosting');
const Transfer = require('../models/Transfer');
const { Transaction } = require('../models/Budget');
const { isSettlement, repaymentPaise, settlementSides, storedPaise } = require('./groupLedger');
const { indiaDay } = require('./recurringDate');

// Banks often post an entry a few days after someone writes it down.
const WINDOW = 3;
const DAY = 86400000;

function shift(date, days) {
  return new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10);
}

function distance(a, b) {
  return Math.abs(Date.parse(a) - Date.parse(b)) / DAY;
}

// Everything already recorded that could be the same money as a statement row for this account.
async function recordedMoney(userId, account, rows, categories) {
  const dates = rows.map(row => row.date).sort();
  const from = shift(dates[0], -WINDOW), to = shift(dates.at(-1), WINDOW);
  const accountId = String(account._id);
  const range = { date: { $gte: from, $lte: to } };
  const transferred = { reversedAt: null, createdAt: {
    $gte: new Date(Date.parse(from) - DAY), $lte: new Date(Date.parse(to) + 2 * DAY) } };
  const [personal, group, transfers, accounts] = await Promise.all([
    Transaction.find({ ...range, userId, groupId: null })
      .select('id date notes category categoryId amount +posting').lean(),
    Transaction.find({ ...range, groupId: { $ne: null }, reversedAt: null, $or: [
      { paidBy: userId }, { paidBy: null, userId }, { 'splitDetails.userId': userId },
    ] }).select('date notes category amount kind groupId userId paidBy splitDetails +posting +batch').lean(),
    Transfer.find({ ...transferred, userId, $or: [{ from: account._id }, { to: account._id }] }).lean(),
    Account.find({ userId }).select('name').lean(),
  ]);
  const settled = group.filter(isSettlement);
  const postings = await RepaymentPosting.find({ userId, transactionId: { $in: settled.map(tx => tx._id) } }).lean();
  const repaidFrom = new Map(postings.map(item => [String(item.transactionId), String(item.accountId)]));
  const names = new Map(accounts.map(item => [String(item._id), item.name]));
  const elsewhere = id => id && String(id) !== accountId;
  const found = [];

  for (const tx of personal) {
    if (elsewhere(tx.posting?.accountId)) continue;
    const sign = categories.get(String(tx.categoryId))?.type === 'Income' ? 1 : -1;
    found.push({ kind: 'entry', date: tx.date, label: tx.notes || tx.category,
      units: tx.posting?.deltaPaise || sign * Math.round(tx.amount * 100),
      // The bank already dated this one, so only the same day can be the same entry.
      window: tx.id.startsWith('import-') ? 0 : WINDOW });
  }
  for (const tx of group) {
    const { from: payer } = settlementSides(tx);
    const mine = payer === String(userId);
    if (isSettlement(tx)) {
      // A payment across groups reaches the bank once, as the net amount.
      if (tx.batch && !(tx.batch.lead && tx.batch.paidPaise)) continue;
      if (elsewhere(repaidFrom.get(String(tx._id)))) continue;
      found.push({ kind: 'repayment', date: tx.date, label: '', window: WINDOW, units: repaymentPaise(tx, userId) });
    } else if (mine && !elsewhere(tx.posting?.accountId)) {
      // The bank shows the full amount paid, not this person's share.
      found.push({ kind: 'group', date: tx.date, label: tx.notes || tx.category, window: WINDOW, units: -storedPaise(tx.amount) });
    }
  }
  for (const transfer of transfers) {
    const out = String(transfer.from) === accountId;
    found.push({ kind: 'transfer', date: indiaDay(transfer.createdAt), window: WINDOW,
      label: names.get(String(out ? transfer.to : transfer.from)) || '', units: (out ? -1 : 1) * transfer.amountPaise });
  }
  return found;
}

// The closest recorded entry with the same signed amount, or null.
function matchRow(row, recorded) {
  let best = null;
  for (const item of recorded) {
    if (item.units !== row.units) continue;
    const days = distance(item.date.slice(0, 10), row.date);
    if (days <= item.window && (!best || days < best.days)) best = { ...item, days };
  }
  return best && { kind: best.kind, date: best.date, label: best.label };
}

module.exports = { recordedMoney, matchRow };
