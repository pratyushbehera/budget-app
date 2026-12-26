import { useState } from "react";
import { BarChart3, ChevronRight } from "lucide-react";
import { format, parseISO, subMonths } from "date-fns";
import { Sheet } from "../../../shared/components/Sheet";
import { formatCurrency } from "../../../shared/utils/formatCurrency";
import { baseline, comparison, difference } from "../spending.mjs";

const money = value => formatCurrency(value / 100);

function TrendSheet({ trends, labels, selected, select, close }) {
  const row = trends.find(item => item.name === selected);
  const amounts = row?.amounts ?? labels.map((_, i) => trends.reduce((sum, item) => sum + item.amounts[i], 0));
  const average = baseline(amounts, true);
  const max = Math.max(...amounts, 1);
  return <Sheet title="Spending trend" onClose={close}>
    <div className="fp-stack">
      <label className="fp-field">Category
        <select value={row?.name ?? ""} onChange={e => select(e.target.value)}>
          <option value="">All expenses</option>
          {trends.map(item => <option key={item.name} value={item.name}>{item.name}</option>)}
        </select>
      </label>
      <div className="panel grid gap-3">
        {labels.map((label, i) => <div key={label} className="fp-trend-line">
          <small>{label}</small>
          <progress aria-label={label} value={amounts[i]} max={max} />
          <b>{money(amounts[i])}</b>
        </div>)}
      </div>
      <div aria-live="polite">
        <strong>{money(average)} monthly average</strong>
        <small>{labels[2]} – {labels[4]} · {difference(amounts[5], average)} in {labels[5]}</small>
      </div>
      <small>Includes your share of group expenses. Months without recorded spending count as zero.</small>
    </div>
  </Sheet>;
}

export function SpendingTrends({ month, trends, categories }) {
  const [average, setAverage] = useState(false);
  const [selected, select] = useState(null);
  const labels = Array.from({ length: 6 }, (_, i) => format(subMonths(parseISO(month), 5 - i), "MMM yyyy"));
  const rows = trends ? comparison(trends, average) : categories.map(row => ({
    ...row, prior: row.previous, delta: row.current - row.previous,
  }));
  const prior = average ? `${labels[2]} – ${labels[4]} average` : labels[4];
  return <section className="panel grid gap-3 p-4 min-w-0">
    <h2>Spending by category</h2>
    {trends && <div className="fp-switch">
      <button aria-pressed={!average} onClick={() => setAverage(false)}>Last month</button>
      <button aria-pressed={average} onClick={() => setAverage(true)}>3-month avg</button>
    </div>}
    <small>{labels[5]} vs {prior}</small>
    {!rows.length && <p>No spending in these periods.</p>}
    {rows.map(row => <button key={row.name} className="fp-comparison" disabled={!trends}
      aria-label={`View trend for ${row.name}`} onClick={() => select(row.name)}>
      <span><b>{row.name}</b><b>{money(row.current)}</b></span>
      <small>Compared with {money(row.prior)}</small>
      <small>{row.delta ? `${row.delta > 0 ? "+" : ""}${money(row.delta)} · ` : ""}{difference(row.current, row.prior)}</small>
      {trends && <ChevronRight />}
    </button>)}
    {!!trends?.length && <button className="secondary" onClick={() => select("")}>
      <BarChart3 />Six-month trend
    </button>}
    {selected !== null && <TrendSheet {...{ trends, labels, selected, select }} close={() => select(null)} />}
  </section>;
}
