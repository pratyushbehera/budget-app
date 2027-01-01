import { useState } from "react";
import { useSelector } from "react-redux";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { usePlan, useSavePlan } from "../services/planApi";
import { useCategory } from "../services/categoryApi";
import { formatCurrency } from "../shared/utils/formatCurrency";
import { AddCategory } from "../features/plan/components/AddCategory";
import { DeleteCategory } from "../features/plan/components/DeleteCategory";
import { GoalsLink } from "../features/goals/components/GoalsLink";
import { LoadingPage } from "../shared/components/LoadingPage";
import { Landscape } from "../shared/components/Landscape";

export default function PlanPage() {
  const userId = useSelector(s => s.auth.user?._id);
  const categories = useCategory(userId);
  const plan = usePlan();
  const save = useSavePlan();
  const [draft, setDraft] = useState(null);
  const [modal, setModal] = useState(null);
  const [type, setType] = useState("Expense");
  if (plan.isLoading || categories.isLoading) return <LoadingPage page="plan" />;
  if (plan.error || categories.error) return <button onClick={() => { plan.refetch(); categories.refetch(); }}>Retry loading plan</button>;
  const planData = plan.data || {};
  const exists = Object.keys(planData).length > 0;
  const groupedCategories = { Expense: Object.create(null), Income: Object.create(null) };
  const totals = { Expense: 0, Income: 0 };
  const values = { ...planData };
  for (const item of categories.data || []) {
    const group = groupedCategories[item.type];
    (group[item.group] ||= []).push(item);
    const value = Number((draft || planData)[item.name] || 0);
    values[item.name] = value;
    totals[item.type] += Math.round(value * 100);
  }
  const totalPlannedExpense = totals.Expense / 100;
  const totalPlannedIncome = totals.Income / 100;
  const plannedSavings = (totals.Income - totals.Expense) / 100;
  const close = () => setModal(null);
  const start = () => { setDraft({ ...planData }); save.reset(); };
  const invalid = Object.keys(values).find(key => {
    const value = Number(values[key]);
    return !Number.isFinite(value) || value < 0 || value > 9999999999 || Number(value.toFixed(2)) !== value;
  });
  function submit(event) {
    event.preventDefault();
    if (invalid) return;
    save.mutate({ plan: values }, { onSuccess: () => setDraft(null) });
  }
  return <div className="fp-ui">
    <div className="heading"><h1>{draft ? (exists ? "Edit plan" : "Create plan") : "Budget Plan"}</h1>
      {draft ? <button disabled={save.isPending} onClick={() => setDraft(null)}>Cancel</button> :
        exists && <button onClick={start}><Pencil />Edit plan</button>}
    </div>
    {draft ? <form onSubmit={submit} className="fp-stack fp-editor">
      <div className="panel fp-totals">
        <div><small>Income</small>{formatCurrency(totalPlannedIncome)}</div>
        <div><small>Expenses</small>{formatCurrency(totalPlannedExpense)}</div>
        <div><small>Savings</small>{formatCurrency(plannedSavings)}</div>
      </div>
      <div className="fp-switch">{Object.keys(groupedCategories).map(key =>
        <button type="button" key={key} aria-pressed={type === key} onClick={() => setType(key)}>{key}</button>,
      )}</div>
      {Object.entries(groupedCategories[type]).map(([group, items]) =>
        <div key={group} className="panel fp-bucket">
          <small>{group}</small>
          {items.map(item => <div key={item._id} className="fp-budget-line">
            <label>{item.name}
              <input type="number" min="0" max="9999999999" step="0.01" inputMode="decimal" placeholder="₹0"
                value={draft[item.name] ?? ""} onChange={e => setDraft({ ...draft, [item.name]: e.target.value })} />
            </label>
            <button type="button" aria-label={`Delete ${item.name}`} onClick={() => setModal(item)}><Trash2 /></button>
          </div>)}
        </div>,
      )}
      <button type="button" className="secondary" onClick={() => setModal("add")}><Plus />Add category</button>
      {save.error && <p role="alert">{save.error.message}</p>}
      {invalid && <p role="alert">Enter ₹0 to ₹9,999,999,999 with up to two decimal places for {invalid}.</p>}
      <button className="primary" disabled={save.isPending || !Object.keys(values).length || Boolean(invalid)}>Save plan</button>
    </form> : !exists ? <div className="panel fp-stack">
      <h2>Plan your month</h2><p>Set your expected income and decide how much to spend in each category.</p>
      <button className="primary" onClick={start}><Plus />Create plan</button>
    </div> : (
      <div className="fp-ui"><article className="plan">
        <div className="hero">
          <Landscape /><span>Base monthly expense budget</span>
          <strong>{formatCurrency(totalPlannedExpense)}</strong>
          <div className="meter">
            <div>Income <span>{formatCurrency(totalPlannedIncome)}</span></div>
            <div>Projected savings <span>{formatCurrency(plannedSavings)}</span></div>
          </div>
        </div>
        <div>
          {Object.entries(groupedCategories).map(([type, groups]) => (
            <div key={type}>
              <h2>{type} by category</h2>
              {Object.entries(groups).map(([group, cats]) => (
                <div key={group}>
                  <small>{group}</small>
                  {cats.map(cat => {
                    const value = planData[cat.name] || 0;
                    return <div className="row" key={cat._id}>
                      <span className="description">{cat.name}
                        {type === "Expense" && totalPlannedExpense > 0 &&
                              <small>{Math.round(value / totalPlannedExpense * 100)}% of budget</small>}
                      </span>
                      <strong>{formatCurrency(value)}</strong>
                    </div>;
                  })}
                </div>
              ))}
            </div>
          ))}
        </div>
      </article></div>
    )}
    {!draft && <GoalsLink />}
    {modal === "add" ? <AddCategory initialType={type} onSaved={setType} onClose={close} /> : modal && <DeleteCategory category={modal} onClose={close} />}
  </div>;
}
