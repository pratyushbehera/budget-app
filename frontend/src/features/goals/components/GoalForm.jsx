import { useState } from "react";
import { useGoalAction } from "../../../services/goalApi";
import { Sheet } from "../../../shared/components/Sheet";
import { goalPlan } from "../goal.mjs";
import { Guidance } from "./GoalProgress";

export function GoalForm({ goal, onClose }) {
  const action = useGoalAction();
  const [target, setTarget] = useState(goal ? String(goal.targetPaise / 100) : "");
  const [dueMonth, setDueMonth] = useState(goal?.dueMonth ?? "");
  const targetPaise = Math.round(Number(target) * 100);
  const validMonth = /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(dueMonth);

  function submit(event) {
    event.preventDefault();
    if (action.isPending) return;
    const body = { name: new FormData(event.currentTarget).get("name").trim(), targetPaise, dueMonth: dueMonth || undefined };
    action.mutate(goal ? { method: "put", path: `/${goal._id}`, body } : { method: "post", body }, { onSuccess: onClose });
  }

  return <Sheet title={goal ? "Edit goal" : "New goal"} onClose={onClose}>
    <form className="fp-stack" onSubmit={submit}>
      <label className="fp-field">Name
        <input name="name" placeholder="Trip to Japan" defaultValue={goal?.name} required maxLength={80} pattern=".*\S.*" /></label>
      <label className="fp-field">Target (₹)
        <input type="number" inputMode="decimal" min="0.01" max="9999999999" step="0.01" required value={target} onChange={e => setTarget(e.target.value)} /></label>
      <label className="fp-field">Deadline month (optional)
        <input type="month" value={dueMonth} placeholder="YYYY-MM" min="1000-01" max="9999-12"
          pattern="[1-9][0-9]{3}-(0[1-9]|1[0-2])" onChange={e => setDueMonth(e.target.value)} /></label>
      {validMonth && targetPaise > 0 && <p aria-live="polite"><Guidance plan={goalPlan({ targetPaise, dueMonth }, goal?.savedPaise || 0)} /></p>}
      {action.error && <p role="alert">{action.error.message}</p>}
      <button className="primary" disabled={action.isPending}>{goal ? "Save changes" : "Create goal"}</button>
    </form>
  </Sheet>;
}
