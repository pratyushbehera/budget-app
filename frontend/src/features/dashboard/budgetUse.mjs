const paise = value => Math.round(Number(value || 0) * 100);

/** Expense categories with a budget or spending, closest to or furthest over budget first. */
export function budgetUse(usage, categories) {
  const income = new Set(categories.filter(c => c.type === "Income").map(c => c.name));
  return Object.entries(usage || {}).map(([name, row]) => {
    const planned = paise(row.plannedAmount);
    const spent = paise(row.spentAmount);
    return { name, planned, spent, left: planned - spent };
  }).filter(row => row.spent > 0 || (row.planned > 0 && !income.has(row.name)))
    .sort((a, b) => (b.planned ? b.spent / b.planned : -1) - (a.planned ? a.spent / a.planned : -1) || b.spent - a.spent);
}

/** The latest six months of income, spending and what was left over. */
export function monthlySavings({ labels, income, spend }) {
  return labels.map((label, i) => {
    const earned = paise(income[i]);
    const spent = paise(spend[i]);
    return { label, earned, spent, saved: earned - spent };
  }).slice(-6);
}
