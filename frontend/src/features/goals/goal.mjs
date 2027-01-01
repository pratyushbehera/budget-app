// Count the current month and deadline month as contribution opportunities.
export function goalPlan(goal, balancePaise, today = new Date()) {
  const remaining = Math.max(0, goal.targetPaise - balancePaise);
  if (!remaining || !goal.dueMonth) return { remaining };
  const [year, month] = goal.dueMonth.split("-").map(Number);
  const months = (year - today.getFullYear()) * 12 + month - today.getMonth();
  if (months <= 0) return { remaining, overdue: true };
  return { remaining, months, monthly: Math.ceil(remaining / months) };
}

export const monthName = month => new Date(`${month}-01T00:00:00`).toLocaleDateString("en-IN", { month: "short", year: "numeric" });
