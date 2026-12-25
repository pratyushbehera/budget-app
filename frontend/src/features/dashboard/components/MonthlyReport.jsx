import { useRollover } from "../../../services/planApi";
import { formatCurrency } from "../../../shared/utils/formatCurrency";

const money = paise => formatCurrency(paise / 100);
const change = delta => delta ? `${delta > 0 ? "+" : ""}${money(delta)}` : "No change";

export function MonthlyReport({ month, report, overview }) {
  const rollover = useRollover();
  const { base, sourceBase, previousPaise, available, enabled, budget, categories } = report;
  const spent = Math.round(overview.totalExpense * 100);
  const date = new Date(`${month}-01T00:00:00Z`);
  const label = () => date.toLocaleString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });
  const current = label();
  date.setUTCMonth(date.getUTCMonth() - 1);
  const previous = label();

  return <div className="fp-ui">
    <details className="fp-more">
      <summary>Monthly report · {current}</summary>
      <div className="fp-amounts">
        <div><small>Income</small>{formatCurrency(overview.totalIncome)}</div>
        <div><small>Expenses</small>{money(spent)}</div>
        <div><small>Net savings</small>{formatCurrency(overview.savings)}</div>
        <div><small>Spend vs {previous}</small>{change(spent - previousPaise)}</div>
      </div>
      <div className="grid gap-5 mt-5 lg:grid-cols-2 items-start">
        <section className="panel grid gap-3 p-4">
          <h2>Budget rollover</h2>
          <div>Base budget {money(base)} · Available budget {money(budget)}</div>
          <p>{previous} · {money(sourceBase)} base less {money(previousPaise)} spent</p>
          <strong>{money(available)} {enabled ? "carried forward" : "eligible"}</strong>
          <small>{enabled ? "The source budget is fixed. Changes to last month’s spending update the rollover." :
            "Uses your current plan for last month. Only unused base budget carries forward, never debt or earlier rollovers."}</small>
          {enabled || available > 0 ? <button className="primary" disabled={rollover.isPending}
            onClick={() => rollover.mutate({ month, enabled: !enabled, base })}>
            {enabled ? "Remove rollover" : `Carry over ${money(available)}`}
          </button> : <p>{base ? "No unused budget to carry over." : "Create an expense plan to use rollover."}</p>}
          {rollover.error && <p role="alert">{rollover.error.message}</p>}
        </section>
        <section className="panel grid gap-3 p-4 min-w-0">
          <h2>Spending by category</h2>
          <small>{current} compared with {previous}</small>
          {!categories.length && <p>No spending in either month.</p>}
          {categories.map(row => <div key={row.name} className="grid gap-1 [overflow-wrap:anywhere]">
            <div className="flex gap-2 justify-between"><strong>{row.name}</strong>{money(row.current)}</div>
            <progress className="w-full accent-emerald-400" aria-label={row.name} value={row.current} max={spent || 1} />
            <small>Previous {money(row.previous)} · {change(row.current - row.previous)}</small>
          </div>)}
        </section>
      </div>
    </details>
  </div>;
}
