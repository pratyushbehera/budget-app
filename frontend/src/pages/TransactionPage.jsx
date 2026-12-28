import { ImportSheet } from "../features/imports/components/ImportSheet";
import { useState, useMemo } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import { useSelector } from "react-redux";
import { useTransaction } from "../services/transactionApi";
import { useAccounts } from "../services/accountApi";
import { formatCurrency } from "../shared/utils/formatCurrency";
import { isIncome } from "../shared/utils/isIncome";
import { ActivityRow } from "../features/transactions/components/ActivityRow";
import { EditTransaction } from "../features/transactions/components/EditTransaction";
import { DeleteTransaction } from "../features/transactions/components/DeleteTransaction";
import { RecurringSheet } from "../features/recurring/components/RecurringSheet";
import { DateRangePicker } from "../shared/components/DateRangePicker";
import { Sheet } from "../shared/components/Sheet";
import { ShowMore } from "../shared/components/ShowMore";

function groupByDay(rows) {
  const days = new Map();
  rows.forEach(row => {
    if (!days.has(row.date)) days.set(row.date, []);
    days.get(row.date).push(row);
  });
  return [...days];
}

export default function TransactionPage() {
  const { selectedMonth: month, startDate, endDate } = useSelector(s => s.app);
  const categories = useSelector(s => s.category.category) || [];
  const { data: accounts = [] } = useAccounts();
  const { data: rows = [], isLoading, error, refetch } = useTransaction({ month, startDate, endDate });
  const { add } = useOutletContext();
  const navigate = useNavigate();
  const [query, search] = useState("");
  const [category, filter] = useState("");
  const [modal, setModal] = useState(null);
  const [tx, setTx] = useState(null);
  const close = () => setModal(null);
  const filtered = useMemo(() => rows.filter(r =>
    (!category || r.category === category) &&
    (`${r.category  } ${  r.notes || ""}`).toLowerCase().includes(query.trim().toLowerCase()),
  ), [rows, query, category]);
  const hasFilter = category || query.trim();

  return <>
    <div className="fp-ui">
      <div className="heading"><h1>Activity</h1><button onClick={() => setModal("rules")}>Recurring</button></div>
    </div>
    <div className="fp-tools"><DateRangePicker /><button className="px-3 py-2 font-medium" onClick={() => setModal("import")}>Import</button></div>
    {modal === "import" && <ImportSheet accounts={accounts} categories={categories} onClose={close} />}
    <div className="fp-ui">
      <article className="activity">
        <div className="fp-filters">
          <input className="note" type="search" aria-label="Search activity" placeholder="Search history..." value={query} onChange={e => search(e.target.value)} />
          <select aria-label="Filter category" value={category} onChange={e => filter(e.target.value)}>
            <option value="">All categories</option>
            {[...new Set(rows.map(r => r.category))].map(c => <option key={c}>{c}</option>)}
          </select>
        </div>
        {hasFilter && <div className="heading"><small>Net {formatCurrency(filtered.reduce((sum, r) =>
          sum + (isIncome(r, categories) ? 1 : -1) * Math.round(r.amount * 100), 0) / 100)} · {filtered.length} results</small>
        <button onClick={() => { search(""); filter(""); }}>Clear filters</button></div>}
        {isLoading ? <p>Loading activity…</p> : error ? <button onClick={() => refetch()}>Retry loading activity</button> :
          !filtered.length && (hasFilter ? <p>No transactions match your filters.</p> :
            <button className="row" onClick={add}>No activity this period. Add a transaction</button>)}
        <ShowMore key={`${month}|${startDate}|${endDate}|${category}|${query}`} items={filtered} step={20} label="transactions">{shown => groupByDay(shown).map(([date, entries]) => <div key={date}>
          <h2>{new Date(`${date  }T12:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</h2>
          {entries.map(row => <ActivityRow key={row.id} tx={row} accounts={accounts} categories={categories}
            format={formatCurrency} onClick={item => { setTx(item); setModal("detail"); }} />)}
        </div>)}</ShowMore>
      </article>
    </div>
    {modal === "detail" && <Sheet title={tx.notes || tx.category} onClose={close}>
      <p>{tx.category} · {tx.date}</p>
      <h2>{formatCurrency(tx.amount)}</h2>
      {tx.groupId && <button className="row" onClick={() => navigate(`/groups/${  tx.groupId}`)}>Your share of {formatCurrency(tx.groupAmount)} · View group</button>}
      {tx.canEdit !== false && <>
        <button className="row" onClick={() => setModal("edit")}>Edit transaction</button>
        <button className="row" onClick={() => setModal("delete")}>Delete transaction</button>
      </>}
    </Sheet>}
    {modal === "edit" && <EditTransaction transaction={tx} onClose={close} />}
    {modal === "delete" && <DeleteTransaction transaction={{ ...tx, amount: tx.groupAmount ?? tx.amount }} onClose={close} />}
    {modal === "rules" && <RecurringSheet onClose={close} />}
  </>;
}
