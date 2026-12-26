export function baseline(amounts, average) {
  return average ? Math.round((amounts[2] + amounts[3] + amounts[4]) / 3) : amounts[4];
}

export function comparison(rows, average) {
  return rows.map(({ name, amounts }) => {
    const prior = baseline(amounts, average);
    const current = amounts[5];
    return { name, current, prior, delta: current - prior };
  }).filter(row => row.current || row.prior)
    .sort((a, b) => b.current - a.current || b.prior - a.prior || a.name.localeCompare(b.name));
}

export function difference(current, prior) {
  if (current === prior) return "No change";
  if (!prior) return "No prior spend";
  const percent = Math.abs(current - prior) * 100 / prior;
  return `${percent < 0.1 ? "<0.1" : Number(percent.toFixed(1))}% ${current > prior ? "higher" : "lower"}`;
}
