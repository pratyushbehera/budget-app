function baseBudget(categories, plan) {
  return categories.filter(c => c.type === 'Expense').reduce((sum, c) => {
    const amount = Math.round(Number(plan?.data?.[c.name] || 0) * 100);
    return Number.isSafeInteger(amount) && amount > 0 ? sum + amount : sum;
  }, 0);
}

function monthReport(base, savedBase, previous, current) {
  const amount = value => Math.round((value || 0) * 100);
  const previousPaise = Object.values(previous).reduce((n, v) => n + amount(v), 0);
  const sourceBase = savedBase ?? base;
  const available = Math.max(0, sourceBase - previousPaise);
  const enabled = savedBase !== undefined && savedBase !== null;
  const categories = [...new Set([...Object.keys(previous), ...Object.keys(current)])]
    .map(name => ({
      name, current: amount(current[name]), previous: amount(previous[name]),
    })).sort((a,b) => b.current - a.current || b.previous - a.previous);
  return { base, sourceBase, enabled, available, previousPaise,
    budget: base + (enabled ? available : 0), categories };
}
module.exports = { baseBudget, monthReport };
