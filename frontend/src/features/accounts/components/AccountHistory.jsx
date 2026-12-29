import { useState } from "react";
import { useSelector } from "react-redux";
import { useAccountHistory, useHistoryAction, useHistoryBatches } from "../../../services/accountApi";
import { formatCurrency } from "../../../shared/utils/formatCurrency";
import { Sheet } from "../../../shared/components/Sheet";
import { balanceText } from "../card.mjs";

const money = value => formatCurrency(value / 100);
const signed = value => (value > 0 ? "+" : "") + money(value);
const count = (n, noun = "entry", many = "entries") => `${n} ${n === 1 ? noun : many}`;
const day = date => new Date(`${date}T12:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
const nothing = () => ({ ids: new Set(), requestId: crypto.randomUUID() });

function SelectEntries({ account }) {
  const categories = useSelector(s => s.category.category) || [];
  const [month, setMonth] = useState("");
  const [categoryId, setCategory] = useState("");
  // Each new selection gets its own request ID. Retrying the same one is safe.
  const [selection, select] = useState(nothing);
  const [linked, setLinked] = useState(null);
  const validMonth = /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(month) ? month : "";
  const query = useAccountHistory(account._id, { month: validMonth, categoryId });
  const action = useHistoryAction(account._id);
  const entries = query.data?.entries || [];
  const chosen = entries.filter(entry => selection.ids.has(entry._id));
  const total = chosen.reduce((sum, entry) => sum + entry.deltaPaise, 0);
  const conflicts = new Set(action.error?.data?.conflicts);
  const stale = action.error?.status === 409;

  function choose(ids) {
    action.reset();
    setLinked(null);
    select({ ...nothing(), ids });
  }
  function toggle(id) {
    const ids = new Set(selection.ids);
    if (!ids.delete(id)) ids.add(id);
    choose(ids);
  }
  function filter(update, value) {
    update(value);
    choose(new Set());
  }
  function submit() {
    action.mutate({ body: { requestId: selection.requestId,
      entries: chosen.map(entry => ({ id: entry._id, version: entry.version })) } }, {
      onSuccess: ({ batch }) => {
        setLinked(batch);
        select(nothing());
      },
    });
  }

  return <>
    {query.data && <p>Unassigned personal entries up to {day(query.data.cutoff)}, when you added this account. Its opening balance already includes them.</p>}
    <label className="fp-field">Month (optional)
      <input type="month" value={month} placeholder="YYYY-MM" min="1000-01" max="9999-12"
        onChange={e => filter(setMonth, e.target.value)} />
    </label>
    <label className="fp-field">Category
      <select value={categoryId} onChange={e => filter(setCategory, e.target.value)}>
        <option value="">All categories</option>
        {categories.map(c => <option key={c._id} value={c._id}>{c.name}</option>)}
      </select>
    </label>
    {linked && <p role="status">{count(linked.linked)} linked. Balance unchanged at {balanceText(account)}.
      {linked.linked < linked.count && ` ${count(linked.count - linked.linked)} changed meanwhile and stayed as is.`}</p>}
    {query.isLoading ? <p>Loading older entries…</p> : query.error ?
      <button className="secondary" onClick={() => query.refetch()}>Retry loading entries</button> : <>
        {!entries.length && <p>No unassigned entries here.</p>}
        {!!entries.length && <button className="secondary" disabled={action.isPending}
          onClick={() => choose(new Set(chosen.length === entries.length ? [] : entries.map(entry => entry._id)))}>
          {chosen.length === entries.length ? "Clear selection" : `Select all ${entries.length}`}
        </button>}
        <fieldset disabled={action.isPending} className="fp-import grid min-w-0">
          {entries.map(entry => <label key={entry._id} className="row [overflow-wrap:anywhere]">
            <span className="min-w-0">{entry.notes || entry.category}
              <small>{day(entry.date)} · {entry.category}</small>
              {conflicts.has(entry._id) && <small>Changed since you opened this list</small>}
            </span>
            <strong>{signed(entry.deltaPaise)}</strong>
            <input type="checkbox" checked={selection.ids.has(entry._id)} onChange={() => toggle(entry._id)} />
          </label>)}
        </fieldset>
        {query.data.more && <small>Showing the newest entries first. Pick a month to see older ones.</small>}
        {query.data.needsReview > 0 && <small>{count(query.data.needsReview)} left out. Check the category and amount in Activity first.</small>}
      </>}
    {!!chosen.length && <div role="status" className="panel grid gap-2">
      <strong>{count(chosen.length)} · Net {signed(total)}</strong>
      <small>Balance {balanceText(account)} → {balanceText(account)}</small>
      <small>Your balance, savings progress, budget and reports stay the same. You can undo this.</small>
    </div>}
    {action.error && <p role="alert">{action.error.message}</p>}
    {stale ? <button className="secondary" onClick={() => { choose(new Set()); query.refetch(); }}>Refresh entries</button> :
      !!chosen.length && <button className="primary" disabled={action.isPending} onClick={submit}>Link {count(chosen.length)}</button>}
  </>;
}

function Conflicts({ moved, deleted, accounts }) {
  if (!moved.length && !deleted) return null;
  const names = new Map(accounts.map(item => [item._id, item.name]));
  return <div role="status" className="panel grid gap-2 [overflow-wrap:anywhere]">
    <b>Changed after linking and left alone</b>
    {moved.map(entry => <small key={entry._id}>
      {day(entry.date)} · {entry.notes || entry.category} · now in {names.get(entry.accountId) || "another account"}
    </small>)}
    {deleted > 0 && <small>{count(deleted)} no longer available</small>}
  </div>;
}

function Batches({ account, accounts }) {
  const query = useHistoryBatches(account._id, true);
  const action = useHistoryAction(account._id);
  const batches = query.data?.pages.flatMap(page => page.batches) || [];
  if (query.isLoading) return <p>Loading linked batches…</p>;
  if (query.error) return <button className="secondary" onClick={() => query.refetch()}>Retry loading batches</button>;
  return <>
    {!batches.length && <p>Nothing linked yet.</p>}
    {action.error && <p role="alert">{action.error.message}</p>}
    {batches.map(batch => <div key={batch._id} className="panel grid gap-2">
      <small>{new Date(batch.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</small>
      <b>{count(batch.count)} · Net {signed(batch.totalPaise)}</b>
      {batch.undoneAt ? <small>Undone</small> : <>
        {batch.linked < batch.count && <small>{batch.linked} still linked here</small>}
        <button className="secondary" disabled={action.isPending} onClick={() => action.mutate({ undo: batch._id })}>Undo batch</button>
      </>}
      {action.data?.conflicts && action.data.batch._id === batch._id &&
        <Conflicts {...action.data.conflicts} accounts={accounts} />}
    </div>)}
    {query.hasNextPage && <button className="secondary" disabled={query.isFetchingNextPage}
      onClick={() => query.fetchNextPage()}>Older batches</button>}
  </>;
}

export function AccountHistory({ account, accounts, close }) {
  const [view, setView] = useState("select");
  return <Sheet title="Link older transactions" onClose={close}>
    <div className="fp-stack">
      <p className="[overflow-wrap:anywhere]">{account.name} · {balanceText(account)}</p>
      <div className="fp-switch">
        <button aria-pressed={view === "select"} onClick={() => setView("select")}>Select</button>
        <button aria-pressed={view === "batches"} onClick={() => setView("batches")}>Linked</button>
      </div>
      {view === "select" ? <SelectEntries account={account} /> : <Batches account={account} accounts={accounts} />}
    </div>
  </Sheet>;
}
