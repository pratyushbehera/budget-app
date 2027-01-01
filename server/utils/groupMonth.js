const { active, isSettlement, ledger, storedPaise, suggestions } = require('./groupLedger');

// First names, with the last name added where two members share one.
function namer(users) {
  const known = [...users.values()];
  return id => {
    const user = users.get(id);
    if (!user) return id.includes('@') ? id : 'Former member';
    const twins = known.filter(other => other.firstName === user.firstName).length > 1;
    return twins && user.lastName ? `${user.firstName} ${user.lastName}` : user.firstName;
  };
}

/**
 * One month of a group, and what is still owed now. Null when everything is settled.
 * Amounts are in paise. Balances are missing while some shares don't add up.
 */
module.exports = function groupMonth(group, rows, users, month) {
  const { balances, review } = ledger(group, rows);
  const payments = suggestions(balances);
  if (!review.length && !payments.length) return null;
  const name = namer(users);
  const expenses = rows.filter(tx => !isSettlement(tx) && !tx.reversedAt && tx.date.startsWith(month) && storedPaise(tx.amount))
    .map(tx => ({ name: tx.notes || 'Group expense', date: tx.date.slice(0, 10), payer: String(tx.paidBy || tx.userId),
      paise: storedPaise(tx.amount), splits: tx.splitDetails }))
    .sort((a, b) => b.paise - a.paise);
  const sum = items => items.reduce((total, item) => total + item, 0);
  return {
    total: sum(expenses.map(item => item.paise)),
    // The same month as one member sees it.
    forMember(userId) {
      const email = active(group, userId)?.email;
      const label = id => id === userId ? 'You' : name(id);
      const mine = split => split.userId ? String(split.userId) === userId : split.email === email;
      return {
        total: this.total, count: expenses.length, onHold: review.length,
        paid: sum(expenses.filter(item => item.payer === userId).map(item => item.paise)),
        share: sum(expenses.flatMap(item => item.splits.filter(mine).map(split => storedPaise(split.shareAmount) || 0))),
        balance: review.length ? null : balances[userId] || 0,
        expenses: expenses.map(item => ({ ...item, splits: undefined, payer: label(item.payer) })),
        // Their own payments come first.
        payments: review.length ? [] : payments
          .map(item => ({ own: [item.from, item.to].includes(userId), from: label(item.from), to: label(item.to), paise: item.units }))
          .sort((a, b) => b.own - a.own),
      };
    },
  };
};
