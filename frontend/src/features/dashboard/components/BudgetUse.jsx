import { ShowMore } from "../../../shared/components/ShowMore";
import { formatCurrency } from "../../../shared/utils/formatCurrency";
import { budgetUse } from "../budgetUse.mjs";

const money = value => formatCurrency(value / 100);

export function BudgetUse({ usage, categories }) {
  const rows = budgetUse(usage, categories);
  return <section className="panel">
    <h2>Budget by category</h2>
    {!rows.length && <p>Set a monthly plan to see how much is left in each category.</p>}
    <ShowMore items={rows} label="categories">{shown => shown.map(row => {
      const over = row.planned > 0 && row.left < 0;
      return <div className="fp-usage" key={row.name} data-over={over}>
        <div><b>{row.name}</b>
          <span>{!row.planned ? "No budget" : over ? `${money(-row.left)} over` : `${money(row.left)} left`}</span></div>
        {row.planned > 0 && <progress aria-label={`${row.name} budget used`} max={row.planned} value={Math.min(Math.max(row.spent, 0), row.planned)} />}
        <small>{money(row.spent)} spent{row.planned > 0 && ` of ${money(row.planned)}`}</small>
      </div>;
    })}</ShowMore>
  </section>;
}
