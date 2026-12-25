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
