const { isObjectIdOrHexString } = require('mongoose');
const Account = require('../models/Account');
const Category = require('../models/Category');
const { paise } = require('./groupLedger');

function invalid(message) {
  return Object.assign(new Error(message), { status: 400 });
}

function ownedAccounts(userId) {
  return Account.find({ userId }).sort({ selectedAt: -1, _id: 1 });
}

// Undefined on create chooses the default for personal entries. Null explicitly
// leaves the entry unassigned. Edits never silently backfill old entries.
async function postingFor(tx, actor, accountId, creating) {
  const previous = tx.posting;
  if (tx.groupId && String(tx.paidBy || tx.userId) !== String(actor)) {
    if (accountId !== null && accountId !== undefined) throw invalid('Only the payer can choose an account');
    return undefined;
  }
  const chooseDefault = creating && !tx.groupId && accountId === undefined;
  if (accountId === undefined && !creating) accountId = previous?.accountId;
  if (!chooseDefault && (accountId === null || accountId === undefined)) return undefined;
  if (!chooseDefault && !isObjectIdOrHexString(accountId)) throw invalid('Invalid account');
  const account = chooseDefault
    ? (await ownedAccounts(actor).limit(1))[0]
    : await Account.findOne({ userId: actor, _id: accountId });
  if (!account) {
    if (chooseDefault) return undefined;
    throw invalid('Account unavailable');
  }
  const units = paise(tx.amount);
  if (!units) throw invalid('Expected a positive amount with up to two decimal places');
  // Linked history stays out of balances through edits, including a move between accounts.
  const historyBatchId = previous?.historyBatchId;
  let sign = historyBatchId ? 0 : -1;
  if (!tx.groupId && !historyBatchId) {
    if (previous && String(previous.categoryId) === String(tx.categoryId)) {
      sign = Math.sign(previous.deltaPaise);
    } else {
      const category = await Category.findOne({ userId: actor, _id: tx.categoryId });
      if (!category) throw invalid('Select a personal category');
      sign = category.type === 'Income' ? 1 : -1;
    }
  }
  return {
    userId: actor, accountId: account._id, deltaPaise: sign * units || 0,
    categoryId: tx.groupId ? undefined : tx.categoryId, historyBatchId,
  };
}

function balances(accounts, postings, transfers, adjustments = [], repayments = []) {
  const versions = new Map();
  const totals = new Map(accounts.map(a => [String(a._id), BigInt(a.openingPaise)]));
  function apply(id, amount) {
    const key = String(id);
    if (!totals.has(key)) throw new Error('Missing ledger account');
    totals.set(key, totals.get(key) + amount);
  }
  for (const { posting } of postings) apply(posting.accountId, BigInt(posting.deltaPaise));
  for (const { accountId, deltaPaise } of repayments) apply(accountId, BigInt(deltaPaise));
  for (const transfer of transfers) {
    if (transfer.reversedAt) continue;
    apply(transfer.from, -BigInt(transfer.amountPaise));
    apply(transfer.to, BigInt(transfer.amountPaise));
  }
  for (const { accountId, deltaPaise, sequence } of adjustments) {
    apply(accountId, BigInt(deltaPaise));
    const key = String(accountId);
    versions.set(key, Math.max(versions.get(key) || 0, sequence));
  }
  return accounts.map((account, index) => {
    const balancePaise = Number(totals.get(String(account._id)));
    if (!Number.isSafeInteger(balancePaise)) throw new Error('Balance outside supported range');
    return { ...account, balancePaise, adjustmentVersion: versions.get(String(account._id)) || 0, isDefault: index === 0 };
  });
}

module.exports = { ownedAccounts, postingFor, balances };
