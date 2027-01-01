import { formatCurrency } from "../../../shared/utils/formatCurrency";
import { goalPlan, monthName } from "../goal.mjs";

export function Guidance({ plan }) {
  if (!plan.remaining) return <>Goal reached</>;
  if (plan.overdue) return <>Deadline passed · Choose a new month</>;
  if (!plan.months) return null;
  return <>{formatCurrency(plan.monthly / 100)} {plan.months === 1 ? "this month" : `per month · ${plan.months} months`}</>;
}

export function GoalBar({ goal, savedPaise }) {
  return <progress aria-label={`${goal.name} progress`} max={goal.targetPaise} value={Math.min(Math.max(0, savedPaise), goal.targetPaise)} />;
}

/** One goal's name, amounts, bar and what is needed each month. */
export function GoalProgress({ goal, savedPaise, detail, label = goal.name }) {
  const plan = goalPlan(goal, savedPaise);
  return <div className="fp-usage">
    <div className="fp-goal-name"><b>{label}</b><span>{Math.floor(Math.max(0, savedPaise) / goal.targetPaise * 100)}%</span></div>
    <GoalBar goal={goal} savedPaise={savedPaise} />
    <div><small>{formatCurrency(savedPaise / 100)} of {formatCurrency(goal.targetPaise / 100)}</small>
      {goal.dueMonth && <small>By {monthName(goal.dueMonth)}</small>}</div>
    {(!plan.remaining || plan.overdue || plan.months) && <small><Guidance plan={plan} /></small>}
    {detail && <small>{detail}</small>}
  </div>;
}
