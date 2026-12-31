// Convert only amounts expressible in whole paise. Keep the existing rupee schema.
function paise(value) {
  if (!['string', 'number'].includes(typeof value) ||
      !/^\d+(\.\d{1,2})?$/.test(String(value))) return NaN;
  const units = Math.round(Number(value) * 100);
  return Number.isSafeInteger(units) ? units : NaN;
}

function active(group, id) {
  return id && group.members.find(m =>
    m.status !== 'pending' && String(m.userId?._id || m.userId) === String(id));
}

function splitError(group, payer, amount, splits) {
  if (!active(group, payer)) return 'Choose an active group payer';
  if (!Array.isArray(splits) || !splits.length || !paise(amount)) return 'Invalid group amount or shares';
  const seen = new Set();
  let sum = 0;
  for (const s of splits) {
    const member = active(group, s?.userId);
    if (!member || seen.has(String(s.userId)) || (s.email && s.email !== member.email))
      return 'Each participant must be a unique active member';
    seen.add(String(s.userId));
    sum += paise(s.shareAmount);
  }
  if (sum !== paise(amount)) return 'Shares must reconcile exactly in paise';
}

function isSettlement(tx) {
  return tx.kind === 'settlement' || (!tx.kind && tx.groupId &&
    tx.category === 'Settlement' && tx.notes === 'Settlement between members');
}

// The same rule as a database filter.
const settlements = { groupId: { $ne: null }, $or: [
  { kind: 'settlement' }, { kind: null, category: 'Settlement', notes: 'Settlement between members' },
] };

function settlementSides(tx) {
  return { from: String(tx.paidBy || tx.userId), to: String(tx.splitDetails[0]?.userId) };
}

// Older clients stored settlement amounts with binary float drift, such as 66.67000000000002.
function storedPaise(value) {
  const units = Math.round(Number(value) * 100);
  return Number.isSafeInteger(units) && units >= 0 ? units : NaN;
}

// Signed cash effect for one side. A payment across groups counts once, as the net amount.
function repaymentPaise(tx, userId) {
  if (tx.batch) return (String(tx.userId) === String(userId) ? -tx.batch.paidPaise : tx.batch.paidPaise) || 0;
  return (settlementSides(tx).from === String(userId) ? -1 : 1) * storedPaise(tx.amount);
}

// They also rounded every share separately, so ₹100 split three ways was saved as 3 × ₹33.33.
// Each share can be off by half a paisa. Anything beyond that is a real mismatch.
function roundingOnly(amount, allocated, count) {
  return Math.abs(amount - allocated) <= Math.max(1, Math.floor(count / 2));
}

function ledger(group, rows) {
  const balances = Object.create(null);
  const paid = Object.create(null);
  for (const m of group.members) {
    const id = String(m.userId?._id || m.userId || m.email);
    balances[id] = 0;
    paid[id] = { id, name: m.userId?.firstName || m.email, email: m.email, amount: 0 };
  }
  const review = [];
  for (const tx of rows) {
    if (tx.reversedAt) continue;
    const payer = String(tx.paidBy || tx.userId);
    const amount = storedPaise(tx.amount);
    const allocated = tx.splitDetails.reduce((sum, s) => sum + storedPaise(s.shareAmount), 0);
    if (!amount || !allocated || !roundingOnly(amount, allocated, tx.splitDetails.length)) {
      review.push({ id: tx.id, date: tx.date, notes: tx.notes, amount: tx.amount,
        allocated: Number.isNaN(allocated) ? null : allocated / 100, payer: paid[payer]?.name || 'Former member' });
      continue;
    }
    // Everyone owes the share they were shown. The payer absorbs any leftover paise.
    balances[payer] = (balances[payer] || 0) + allocated;
    if (!isSettlement(tx)) {
      paid[payer] ||= { id: payer, name: 'Unknown', amount: 0 };
      paid[payer].amount += amount;
    }
    for (const s of tx.splitDetails) {
      const member = group.members.find(m => m.email && m.email === s.email);
      const id = String(s.userId || member?.userId?._id || member?.userId || s.email);
      balances[id] = (balances[id] || 0) - storedPaise(s.shareAmount);
    }
  }
  return { balances, review, totalPaid: Object.values(paid).map(m => ({ ...m, amount: m.amount / 100 })) };
}

// Who should pay whom. Debtors and creditors keep a fixed order, so paying one suggestion in full or in
// part leaves every other suggestion unchanged. Settling across groups depends on that.
function suggestions(balances) {
  const people = Object.keys(balances).sort();
  const debtors = people.filter(id => balances[id] < 0).map(id => ({ id, left: -balances[id] }));
  const creditors = people.filter(id => balances[id] > 0).map(id => ({ id, left: balances[id] }));
  const result = [];
  while (debtors.length && creditors.length) {
    const [debtor] = debtors, [creditor] = creditors;
    const units = Math.min(debtor.left, creditor.left);
    result.push({ from: debtor.id, to: creditor.id, units });
    debtor.left -= units;
    creditor.left -= units;
    if (!debtor.left) debtors.shift();
    if (!creditor.left) creditors.shift();
  }
  return result;
}

module.exports = { repaymentPaise, suggestions, paise, active, splitError, isSettlement, settlements, settlementSides, storedPaise, ledger };
