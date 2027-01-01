import { useState } from "react";
import { Link } from "react-router-dom";
import { Plus } from "lucide-react";
import { useAccounts } from "../services/accountApi";
import { useGoals } from "../services/goalApi";
import { GoalDetails } from "../features/goals/components/GoalDetails";
import { GoalForm } from "../features/goals/components/GoalForm";
import { GoalProgress } from "../features/goals/components/GoalProgress";
import { LoadingPage } from "../shared/components/LoadingPage";

export default function GoalsPage() {
  const { data: goals = [], isLoading, error, refetch } = useGoals();
  const { data: accounts = [] } = useAccounts();
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState(null);
  const tracked = accounts.filter(account => account.goal);
  const open = goals.find(goal => goal._id === openId);

  if (isLoading) return <LoadingPage page="goals" />;
  return <div className="fp-ui">
    <div className="heading"><h1>Goals</h1>
      {!error && <button onClick={() => setCreating(true)}><Plus />New goal</button>}
    </div>
    {error ? <button className="secondary" onClick={() => refetch()}>Retry loading goals</button> : goals.length ?
      <div className="fp-goal-list">{goals.map(goal =>
        <button className="panel" key={goal._id} onClick={() => setOpenId(goal._id)}><GoalProgress goal={goal} savedPaise={goal.savedPaise} /></button>,
      )}</div> : <div className="panel fp-stack">
        <h2>Save for something</h2><p>Set a target, add money as you save and see how much you need each month.</p>
        <button className="primary" onClick={() => setCreating(true)}><Plus />Create goal</button>
      </div>}
    {!!tracked.length && <>
      <h2>Tracked by an account balance</h2>
      <div className="fp-goal-list">{tracked.map(({ _id, name, goal, balancePaise }) =>
        <Link className="panel" key={_id} to="/profile"><GoalProgress goal={goal} savedPaise={balancePaise} detail={`Follows the balance of ${name}. Change it under Accounts.`} /></Link>,
      )}</div>
    </>}
    {creating && <GoalForm onClose={() => setCreating(false)} />}
    {open && <GoalDetails goal={open} onClose={() => setOpenId(null)} />}
  </div>;
}
