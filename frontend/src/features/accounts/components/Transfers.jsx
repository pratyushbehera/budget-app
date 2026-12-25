import { useState } from "react";
import { useTransfers } from "../../../services/accountApi";

export function Transfers({ accounts, save, pending, format }) {
  const [from, setFrom] = useState(accounts[0]._id);
  const [requestId] = useState(() => crypto.randomUUID());
  const [history, setHistory] = useState(false);
  function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const amountPaise = Math.round(Number(form.get("amount")) * 100);
    save({ method: "post", path: "/transfers", body: { from, to: form.get("to"), amountPaise, requestId } });
  }
  const option = item => <option key={item._id} value={item._id}>{item.name}</option>;
  return <>
    <button className="row" disabled={pending} onClick={() => setHistory(!history)}>{history ? "New transfer" : "Transfer history"}</button>
    {history ? <History {...{ accounts, format, save, pending }} /> :
      <form onSubmit={submit}>
        <label>From<select value={from} onChange={event => setFrom(event.target.value)}>{accounts.map(option)}</select></label>
        <label>To<select required name="to">{accounts.filter(item => item._id !== from).map(option)}</select></label>
        <label>Amount (₹)<input className="note" name="amount" required min="0.01" step="0.01" type="number" inputMode="decimal" /></label>
        <p>Records a movement between your accounts without changing your budget. No money is sent.</p>
        <button className="primary" disabled={pending}>Record transfer</button>
      </form>}
  </>;
}

function History({ accounts, format, save, pending }) {
  const query = useTransfers();
  const names = new Map(accounts.map(item => [item._id, item.name]));
  const rows = query.data?.pages.flatMap(page => page.transfers) || [];
  return <div className="grid gap-4">
    {query.isLoading ? <p>Loading transfers…</p> : query.error ?
      <button onClick={() => query.refetch()}>Retry loading transfers</button> : !rows.length && <p>No transfers yet.</p>}
    {rows.map(item => <div key={item._id} className="grid gap-1 [overflow-wrap:anywhere]">
      <strong>{names.get(item.from)} → {names.get(item.to)}</strong>
      <p>{new Date(item.createdAt).toLocaleDateString()} · {format(item.amountPaise / 100)}</p>
      {item.reversedAt ? <small>Reversed</small> :
        <button className="row" disabled={pending} onClick={() => {
          if (window.confirm("Reverse this transfer and restore both balances?"))
            save({ path: `/transfers/${item._id}/reverse` });
        }}>Reverse transfer</button>}
    </div>)}
    {query.hasNextPage && <button disabled={query.isFetching} onClick={() => query.fetchNextPage()}>Load older transfers</button>}
  </div>;
}
