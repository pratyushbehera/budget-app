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

function ledger(group, rows) {
  const balances = Object.create(null);
  const paid = Object.create(null);
  for (const m of group.members) {
    const id = String(m.userId?._id || m.userId || m.email);
    balances[id] = 0;
    paid[id] = { id, name: m.userId?.firstName || m.email, email: m.email, amount: 0 };
  }
  let needsReview = false;
  for (const tx of rows) {
    const payer = String(tx.paidBy || tx.userId);
    const amount = paise(tx.amount);
    const allocated = tx.splitDetails.reduce((sum, s) => sum + paise(s.shareAmount), 0);
    if (!amount || amount !== allocated) {
      needsReview = true;
      continue;
    }
    balances[payer] = (balances[payer] || 0) + amount;
    if (!isSettlement(tx)) {
      paid[payer] ||= { id: payer, name: 'Unknown', amount: 0 };
      paid[payer].amount += amount;
    }
    for (const s of tx.splitDetails) {
      const member = group.members.find(m => m.email && m.email === s.email);
      const id = String(s.userId || member?.userId?._id || member?.userId || s.email);
      balances[id] = (balances[id] || 0) - Math.round(s.shareAmount * 100);
    }
  }
  return { balances, needsReview, totalPaid: Object.values(paid).map(m => ({ ...m, amount: m.amount / 100 })) };
}

module.exports = { paise, active, splitError, isSettlement, ledger };
