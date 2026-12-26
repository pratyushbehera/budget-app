exports.addMonths = (dateStr, months = 1, anchor) => {
  const d = new Date(dateStr);
  const day = anchor || d.getUTCDate();
  d.setUTCMonth(d.getUTCMonth() + months + 1, 0);
  d.setUTCDate(Math.min(day, d.getUTCDate()));
  return d.toISOString().split('T')[0];
};

exports.addWeeks = (dateStr, weeks = 1) => {
  const d = new Date(dateStr);
  d.setUTCDate(d.getUTCDate() + weeks * 7);
  return d.toISOString().split('T')[0];
};

// Scheduled bill dates follow the app's INR calendar, independent of server TZ.
exports.indiaDay = (now = new Date()) => new Date(now.getTime() + 330 * 60000).toISOString().slice(0, 10);

exports.advance = (rule, date, steps = 1) => {
  const count = (rule.interval || 1) * steps;
  if (!Number.isSafeInteger(count) || count < 1) throw Error('Invalid recurring interval');
  return rule.frequency === 'monthly'
    ? exports.addMonths(date, count, Number(rule.startDate.slice(-2)))
    : exports.addWeeks(date, count);
};
