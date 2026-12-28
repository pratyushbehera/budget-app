const paise = rows => rows.reduce((sum, row) => sum + Math.round(row.amount * 100), 0);

// Summarises one person's expense rows for the week from start, next to the seven days before it. Amounts are in paise.
module.exports = function weeklySpend(rows, start) {
  const week = rows.filter(row => row.date >= start);
  const total = paise(week);
  const groups = Map.groupBy(week, row => row.category || 'Other');
  const categories = [...groups].map(([name, items]) => ({ name, paise: paise(items) }))
    .filter(category => category.paise > 0).sort((a, b) => b.paise - a.paise);
  const largest = week.reduce((top, row) => (!top || row.amount > top.amount ? row : top), null);
  return {
    total, categories,
    previous: paise(rows.filter(row => row.date < start)),
    count: week.length,
    largest: largest && {
      name: largest.notes || largest.category || 'Expense', paise: Math.round(largest.amount * 100), date: largest.date,
    },
  };
};
