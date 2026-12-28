import { formatCurrency } from "../../../shared/utils/formatCurrency";
import { monthlySavings } from "../budgetUse.mjs";

const money = value => formatCurrency(value / 100);

export function MonthlySavings({ trend }) {
  const rows = monthlySavings(trend).filter(row => row.earned || row.spent);
  const saved = rows.reduce((sum, row) => sum + row.saved, 0);
  return <section className="panel">
    <h2>Saved each month</h2>
    {!rows.length ? <p>Add income and expenses to see what you save each month.</p> : <>
      <p>{saved < 0 ? `You spent ${money(-saved)} more than you earned` : `You kept ${money(saved)}`} {rows.length === 1 ? "in this month" : `over these ${rows.length} months`}. Bars show how much of your income was spent.</p>
      {rows.map(row => <div className="fp-usage" key={row.label} data-over={row.saved < 0}>
        <div><b>{row.label}</b>
          <span>{row.saved < 0 ? `${money(-row.saved)} overspent` : `${money(row.saved)} saved`}</span></div>
        <progress aria-label={`${row.label} income spent`} max={Math.max(row.earned, 1)}
          value={row.saved < 0 ? Math.max(row.earned, 1) : Math.max(row.spent, 0)} />
        <small>{money(row.earned)} in · {money(row.spent)} out</small>
      </div>)}
    </>}
  </section>;
}
