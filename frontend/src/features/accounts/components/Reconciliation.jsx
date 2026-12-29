import { useState } from "react";
import { useAccountAction, useAdjustments } from "../../../services/accountApi";
import { formatCurrency } from "../../../shared/utils/formatCurrency";
import { Sheet } from "../../../shared/components/Sheet";
import { balanceText } from "../card.mjs";

const money = value => formatCurrency(value / 100);
const signed = value => (value > 0 ? "+" : "") + money(value);

function History({ query, account }) {
  if (query.isLoading) return <p>Loading history…</p>;
  if (query.error) return <button onClick={() => query.refetch()}>Retry loading history</button>;
  const entries = query.data?.pages.flatMap(page => page.adjustments) || [];
  return <>
    {!entries.length && <p>No balance adjustments yet.</p>}
    {entries.map(entry => <div key={entry._id} className="panel grid gap-2 [overflow-wrap:anywhere]">
      <small>{new Date(entry.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</small>
      <b>{signed(entry.deltaPaise)}</b>
      <span>{balanceText(account, entry.recordedPaise)} → {balanceText(account, entry.actualPaise)}</span>
      <p>{entry.reason}</p>
    </div>)}
    {query.hasNextPage && <button className="secondary" disabled={query.isFetchingNextPage}
      onClick={() => query.fetchNextPage()}>Older adjustments</button>}
  </>;
}

export function Reconciliation({ account, close, done, refresh }) {
  const [history, setHistory] = useState(false);
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [requestId] = useState(() => crypto.randomUUID());
  const action = useAccountAction();
  const query = useAdjustments(account._id, history);
  const isCard = account.type === "card";
  const actualPaise = Math.round(Number(amount) * (isCard ? -100 : 100)) || 0;
  const delta = actualPaise - account.balancePaise;
  const valid = /^-?\d+(\.\d{1,2})?$/.test(amount) && Number.isSafeInteger(actualPaise) && Number.isSafeInteger(delta);
  const stale = action.error?.status === 409;

  function submit(event) {
    event.preventDefault();
    if (!valid || !delta || !reason.trim() || stale || action.isPending) return;
    action.mutate({
      method: "post", path: `/${account._id}/adjustments`,
      body: { requestId, actualPaise, recordedPaise: account.balancePaise,
        version: account.adjustmentVersion, reason: reason.trim() },
    }, { onSuccess: done });
  }

  return <Sheet title="Reconcile balance" onClose={close}>
    <div className="fp-stack">
      <p className="[overflow-wrap:anywhere]">{account.name} · Recorded {balanceText(account)}</p>
      <div className="fp-switch">
        <button aria-pressed={!history} onClick={() => setHistory(false)}>Compare</button>
        <button aria-pressed={history} onClick={() => setHistory(true)}>History</button>
      </div>
      {history ? <History query={query} account={account} /> : <form className="fp-stack" onSubmit={submit}>
        <label className="fp-field">{isCard ? "Amount owed now (₹)" : "Actual balance (₹)"}
          <input type="text" inputMode="decimal" placeholder="0.00" value={amount} maxLength={16}
            onChange={e => setAmount(e.target.value)} required />
        </label>
        {valid ? <div role="status" className="panel grid gap-2">
          <strong>{delta ? `Adjustment ${signed(delta)}` : "Balances match"}</strong>
          {!!delta && <small>{balanceText(account)} → {balanceText(account, actualPaise)}</small>}
        </div> : amount && <p role="alert">Enter a balance with up to two decimal places.</p>}
        {valid && !!delta && <>
          <label className="fp-field">Reason
            <input value={reason} onChange={e => setReason(e.target.value)} maxLength={160} required placeholder="e.g. Opening balance correction" />
          </label>
          <small>Check for missing transactions first. {isCard ? "This changes the tracked amount owed only." : "This changes your tracked balance and savings progress only."} No money moves.</small>
          {!stale && <button className="primary" disabled={action.isPending || !reason.trim()}>Record adjustment</button>}
        </>}
        {action.error && <p role="alert">{action.error.message}</p>}
        {stale && <button type="button" className="secondary" onClick={refresh}>Refresh balance</button>}
      </form>}
    </div>
  </Sheet>;
}
