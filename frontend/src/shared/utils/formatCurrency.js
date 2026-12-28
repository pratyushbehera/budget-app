export function formatCurrency(n) {
  if (!n && n !== 0) return "-";
  return n.toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 0, maximumFractionDigits: 2,
  });
}
