import { Link } from "react-router-dom";
import { Target } from "lucide-react";
import { useGoals } from "../../../services/goalApi";
import { formatCurrency } from "../../../shared/utils/formatCurrency";

export function GoalsLink() {
  const { data: goals = [] } = useGoals();
  const saved = goals.reduce((total, goal) => total + goal.savedPaise, 0);
  return <Link className="panel row fp-goals-link" to="/goals">
    <Target /><span className="flex-1 min-w-0">Goals
      <small>{goals.length ? `${goals.length} ${goals.length === 1 ? "goal" : "goals"} · ${formatCurrency(saved / 100)} saved` : "Save for a trip, a gadget or a rainy day"}</small></span>
  </Link>;
}
