import { useState } from "react";
import { useAccounts, useRepaymentAccount, useRepayments } from "../../../services/accountApi";
import { useReverseSettlement } from "../../../services/groupApi";
import { ConfirmSheet } from "../../../shared/components/ConfirmSheet";
import { Sheet } from "../../../shared/components/Sheet";
import { formatCurrency } from "../../../shared/utils/formatCurrency";
import { balanceText } from "../card.mjs";

const money = value => formatCurrency(value / 100);
const day = date => new Date(`${date}T12:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
const title = item => !item.deltaPaise ? `You and ${item.person || "a former member"} cancelled out equal amounts` : item.deltaPaise < 0 ? `You paid ${item.person || "a former member"}` : `${item.person || "A former member"} paid you`;

const amount = item => item.deltaPaise ? ` ${money(Math.abs(item.deltaPaise))}` : "";
const cleared = across => across.map(group =>
  `${group.name || "Deleted group"} (${money(Math.abs(group.deltaPaise))} ${group.deltaPaise < 0 ? "you owed" : "owed to you"})`).join(" · ");

function ChooseAccount({ item, accounts, onClose }) {
  const [accountId, setAccount] = useState(item.accountId || "");
  const action = useRepaymentAccount();
  const options = accounts.filter(account => item.accounts.includes(account._id) || account._id === item.accountId);
  const chosen = accounts.find(account => account._id === accountId);
  function submit(event) {
    event.preventDefault();
    action.mutate({ id: item._id, accountId: accountId || null }, { onSuccess: onClose });
  }
  return <Sheet title="Your account" onClose={onClose}>
    <form className="fp-stack" onSubmit={submit}>
      <p>{title(item)} {money(Math.abs(item.deltaPaise))} on {day(item.date)}. Only you can see this choice.</p>
      <label className="fp-field">{item.deltaPaise < 0 ? "Paid from" : "Received in"}
        <select value={accountId} onChange={e => setAccount(e.target.value)}>
          <option value="">Not in my accounts</option>
          {options.map(account => <option key={account._id} value={account._id}>{account.name}</option>)}
        </select>
      </label>
      {options.length < accounts.length && <small>Accounts you added after this repayment aren’t listed. Their opening balance already includes it.</small>}
      {chosen && accountId !== item.accountId && <div role="status" className="panel grid gap-2 [overflow-wrap:anywhere]">
        <strong>{chosen.name}</strong>
        <small>Balance {balanceText(chosen)} → {balanceText(chosen, chosen.balancePaise + item.deltaPaise)}</small>
        <small>Group debt, spending, income and budget stay the same.</small>
      </div>}
      {action.error && <p role="alert">{action.error.message}</p>}
      <button className="primary" disabled={action.isPending || accountId === (item.accountId || "")}>Save account</button>
    </form>
  </Sheet>;
}

function Reverse({ item, onClose }) {
  const request = useReverseSettlement();
  return <ConfirmSheet title="Reverse repayment" action="Reverse" request={request} onClose={onClose}
    onConfirm={() => request.mutate(item, { onSuccess: onClose })}>
    {item.across ? `This brings back what it settled: ${cleared(item.across)}. ${item.person || "The other member"} is notified. No account balance changes.` :
      `The ${money(Math.abs(item.deltaPaise))} debt to ${item.person || "this member"} returns and they are notified. No account balance changes. To correct an amount, reverse this and settle again.`}
  </ConfirmSheet>;
}

function Status({ item, name, clear, choose }) {
  if (item.reversedAt) return item.accountId ? <>
    <small>Reversed · Still counted in {name}</small>
    <button className="secondary" disabled={clear.isPending} onClick={() => clear.mutate({ id: item._id, accountId: null })}>
      Remove {money(Math.abs(item.deltaPaise))} from {name}</button>
  </> : <small>Reversed</small>;
  if (item.accountId) return <>
    <small>{item.deltaPaise < 0 ? "Paid from" : "Received in"} {name}</small>
    <button className="secondary" onClick={choose}>Change account</button>
  </>;
  if (!item.deltaPaise) return <small>No money changed hands</small>;
  if (item.accounts.length) return <button className="secondary" onClick={choose}>Add to your account</button>;
  return <small>Not in your accounts</small>;
}

/** The signed-in person's own side of group repayments. Pass a group ID to show one group. */
export function Repayments({ groupId }) {
  const query = useRepayments(groupId);
  const { data: accounts = [] } = useAccounts();
  const clear = useRepaymentAccount();
  const [open, setOpen] = useState(null);
  const rows = query.data?.pages.flatMap(page => page.repayments) || [];
  const close = () => setOpen(null);
  if (query.isLoading) return <p>Loading repayments…</p>;
  if (query.error) return <button className="secondary" onClick={() => query.refetch()}>Retry loading repayments</button>;
  if (!rows.length) return groupId ? null : <p>No group repayments yet.</p>;
  return <div className="fp-stack">
    {groupId && <h2>Your repayments</h2>}
    <small>Your account choices are private. Other members can’t see them.</small>
    {clear.error && <p role="alert">{clear.error.message}</p>}
    {rows.map(item => <div key={item._id} className="panel grid gap-2 [overflow-wrap:anywhere]" data-repayment={item.id}>
      <b>{title(item)}{amount(item)}</b>
      {item.across && <small>Settled everything between you: {cleared(item.across)}</small>}
      <small>{day(item.date)}{!groupId && !item.across && ` · ${item.groupName || "Deleted group"}`}</small>
      <Status item={item} clear={clear} name={accounts.find(account => account._id === item.accountId)?.name || "your account"}
        choose={() => setOpen({ item })} />
      {item.canReverse && <button className="secondary" onClick={() => setOpen({ item, reverse: true })}>Reverse repayment</button>}
    </div>)}
    {query.hasNextPage && <button className="secondary" disabled={query.isFetchingNextPage}
      onClick={() => query.fetchNextPage()}>Older repayments</button>}
    {open && (open.reverse ? <Reverse item={open.item} onClose={close} /> :
      <ChooseAccount item={open.item} accounts={accounts} onClose={close} />)}
  </div>;
}
