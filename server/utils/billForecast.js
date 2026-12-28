const { advance } = require('./recurringDate');

// Find occurrences in a bounded range without walking every missed payment.
function forecast(rules, instances, start, end) {
  const rows = [];
  const byRule = new Map(rules.map(rule => [String(rule._id), rule]));
  const seen = new Set();
  function include(rule, dueDate, amount) {
    const share = rule.groupId
      ? rule.splitDetails.find(s => String(s.userId) === String(rule.userId))?.shareAmount
      : amount;
    const paise = Math.round(share * 100);
    if (!(paise > 0)) return;
    rows.push({ ruleId:rule._id, title:rule.title, dueDate, paise, amount, subscription:!!rule.subscription,
      frequency:rule.frequency, shared:!!rule.groupId });
  }
  for (const item of instances) {
    const rule = byRule.get(String(item.recurringRuleId));
    if (!rule || item.dueDate < start || item.dueDate > end) continue;
    seen.add(`${rule._id}|${item.dueDate}`);
    if (item.status === 'pending') include(rule,item.dueDate,item.amount);
  }
  for (const rule of rules) {
    let due = rule.nextRunAt;
    if (due < start) {
      const a = new Date(due), b = new Date(start);
      const distance = rule.frequency === 'monthly'
        ? (b.getUTCFullYear()-a.getUTCFullYear())*12 + b.getUTCMonth()-a.getUTCMonth()
        : (b-a)/604800000;
      const steps = Math.floor(distance/(rule.interval || 1));
      if (steps > 0) due = advance(rule,due,steps);
    }
    while (due <= end) {
      if (due >= start && !seen.has(`${rule._id}|${due}`)) include(rule,due,rule.amount);
      const next = advance(rule,due);
      if (next <= due) break;
      due = next;
    }
  }
  return rows.sort((a,b) => a.dueDate.localeCompare(b.dueDate) || a.title.localeCompare(b.title));
}
module.exports = forecast;
