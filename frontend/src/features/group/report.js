const paise = value => Math.round(Number(value) * 100) || 0;

export const isSettlement = tx => tx.kind === "settlement" ||
  (!tx.kind && tx.category === "Settlement" && tx.notes === "Settlement between members");

// Names as other people know them. Two members with the same first name are told apart by email.
function namer(members) {
  const names = new Map();
  for (const { userId, email } of members) {
    const name = userId?.firstName;
    const shared = members.filter(other => other.userId?.firstName === name).length > 1;
    names.set(userId?._id || email, !name ? email : shared ? `${name} (${email})` : name);
  }
  return id => names.get(id) || (String(id).includes("@") ? id : "Former member");
}

/** Everything the group PDF prints, in paise. Balances come from the server and are null while on hold. */
export function groupReport({ group, transactions, summary, review }, today = new Date()) {
  const name = namer(group.members);
  const people = new Map(group.members.filter(m => m.status !== "pending").map(m => [m.userId?._id || m.email, { paid: 0, share: 0 }]));
  const person = id => {
    if (!people.has(id)) people.set(id, { paid: 0, share: 0 });
    return people.get(id);
  };
  const idOf = split => split.userId || group.members.find(m => m.email === split.email)?.userId?._id || split.email;
  const expenses = [], repayments = [];
  let total = 0;
  for (const tx of [...transactions].sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0)) {
    const payer = tx.paidBy || tx.userId, amount = paise(tx.amount);
    if (isSettlement(tx)) {
      repayments.push({ date: tx.date, from: name(payer), to: name(idOf(tx.splitDetails[0] || {})), amount, reversed: !!tx.reversedAt });
      continue;
    }
    total += amount;
    person(payer).paid += amount;
    const shares = tx.splitDetails.filter(split => paise(split.shareAmount)).map(split => {
      const id = idOf(split), share = paise(split.shareAmount);
      person(id).share += share;
      return { name: name(id), amount: share };
    });
    expenses.push({ date: tx.date, title: tx.notes || "Group expense", payer: name(payer), amount, shares });
  }
  for (const [id, balance] of Object.entries(summary?.rawBalances || {})) if (balance) person(id);
  return {
    name: group.name, description: group.description, today, total, expenses, repayments, onHold: review || null,
    members: [...people].map(([id, sums]) => ({ name: name(id), ...sums, balance: summary ? paise(summary.rawBalances[id] || 0) : null })),
    payments: (summary?.settlements || []).map(s => ({ from: name(s.from.id), to: name(s.to.id), amount: paise(s.amount) })),
  };
}
