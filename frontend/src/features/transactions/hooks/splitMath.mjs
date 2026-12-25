function units(value) {
  if (!/^\d+(\.\d{1,2})?$/.test(String(value))) return NaN;
  const result = Math.round(Number(value) * 100);
  return Number.isSafeInteger(result) ? result : NaN;
}

// Largest remainder allocation. Original member order breaks ties.
function allocate(total, weights, divisor) {
  const products = weights.map(w => BigInt(total) * BigInt(w));
  const shares = products.map(p => Number(p / BigInt(divisor)));
  const remaining = total - shares.reduce((a, b) => a + b, 0);
  const order = products.map((p, index) => ({ index, rest: Number(p % BigInt(divisor)) }));
  order.sort((a, b) => b.rest - a.rest);
  for (const { index } of order.slice(0, remaining)) shares[index]++;
  return shares;
}

export function calculateSplit(amount, mode, members) {
  const total = units(amount);
  const percent = mode === "percent";
  const values = members.map(m => units(percent ? m.percent : m.amount));
  const sum = values.reduce((a, b) => a + b, 0);
  const valid = !!members.length && !!total &&
    (mode === "equal" || sum === (percent ? 10000 : total));
  let shares = [];
  if (valid && mode !== "exact") {
    shares = percent ? allocate(total, values, 10000)
      : allocate(total, members.map(() => 1), members.length);
  }
  return {
    isSplitValid: valid,
    totalSplit: mode === "equal" ? Number(amount || 0) : sum / 100,
    splitDetails: members.map((m, i) => ({
      ...m, amount: mode === "exact" ? m.amount : (shares[i] || 0) / 100,
    })),
  };
}
