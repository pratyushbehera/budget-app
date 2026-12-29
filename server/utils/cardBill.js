const { addMonths, indiaDay } = require('./recurringDate');

// The given day of a date's month, or that month's last day when it is shorter.
function dayIn(date, day) {
  return addMonths(`${date.slice(0, 7)}-01`, 0, day);
}

// A bill covers purchases up to and including its statement day, and is out from the day after.
function cycle({ statementDay, dueDay }, today) {
  const thisMonth = dayIn(today, statementDay);
  const closed = thisMonth < today;
  const closedOn = closed ? thisMonth : addMonths(thisMonth, -1, statementDay);
  const sameMonth = dayIn(closedOn, dueDay);
  return {
    closedOn,
    nextCloseOn: closed ? addMonths(thisMonth, 1, statementDay) : thisMonth,
    dueDate: sameMonth > closedOn ? sameMonth : addMonths(sameMonth, 1, dueDay),
  };
}

// Entries are dated signed movements. Money owed is a negative balance. Payments and refunds settle
// the oldest purchases first, so every credit counts against the latest bill whatever its date.
function cardBill(account, entries, today) {
  const { closedOn, nextCloseOn, dueDate } = cycle(account.card, today);
  const opening = account.openingPaise;
  let billed = indiaDay(account.createdAt) <= closedOn ? opening :
    opening < 0 ? -(account.openingBilledPaise || 0) : opening;
  for (const { date, paise } of entries) if (paise > 0 || date <= closedOn) billed += paise;
  const billPaise = Math.max(0, -billed);
  return { closedOn, nextCloseOn, dueDate, billPaise, overdue: billPaise > 0 && dueDate < today };
}

module.exports = { cycle, cardBill };
