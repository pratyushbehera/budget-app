import { useState } from "react";
import { Link } from "react-router-dom";
import { useAccounts } from "../../../services/accountApi";
import { useSettleAll } from "../../../services/groupApi";
import { useToast } from "../../../contexts/ToastContext";
import { Sheet } from "../../../shared/components/Sheet";
import { formatCurrency } from "../../../shared/utils/formatCurrency";

const money = paise => formatCurrency(Math.abs(paise) / 100);

export function SettleAllSheet({ person, review, onClose }) {
  const { addToast } = useToast();
  const { data: accounts = [] } = useAccounts();
  const settle = useSettleAll(person.id);
  const [accountId, setAccount] = useState("");
  // One ID for this sheet, so pressing Confirm again after a lost reply can't record a second payment.
  const [id] = useState(() => crypto.randomUUID());
  const { name, netPaise, groups } = person;
  const count = groups.length === 1 ? "this group" : groups.length === 2 ? "both groups" : `all ${groups.length} groups`;

  function submit(event) {
    event.preventDefault();
    if (settle.isPending) return;
    const legs = groups.map(({ groupId, deltaPaise }) => ({ groupId, deltaPaise }));
    settle.mutate({ accountId, settlement: { id, legs } }, {
      onSuccess: ({ accountError }) => {
        onClose();
        addToast(accountError ?
          { type: "error", title: "Payment recorded, account not updated", message: "Choose the account under Your repayments in the group." } :
          { type: "success", title: `Settled with ${name}`, message: "Every shared group is updated." });
      },
    });
  }

  return <Sheet title={`You and ${name}`} onClose={onClose}>
    <form className="fp-stack" onSubmit={submit}>
      <div>
        {groups.map(group => <div key={group.groupId} className="row">
          <Link to={`/groups/${group.groupId}`} className="flex-1 min-w-0">{group.name}
            <small>{group.deltaPaise < 0 ? "You owe" : "Owes you"}</small>
          </Link>
          <strong className={group.deltaPaise > 0 ? "positive" : undefined}>{money(group.deltaPaise)}</strong>
        </div>)}
        <div className="row"><b>{netPaise < 0 ? `You pay ${name}` : netPaise ? `${name} pays you` : "Nobody has to pay"}</b>
          <strong>{money(netPaise)}</strong></div>
      </div>
      {!!review.length && <small>Not included, because some shares don’t add up: {review.map(group => group.name).join(", ")}.</small>}
      {netPaise > 0 ? <p>{name} owes more overall, so {name} records this payment after paying you. It then clears {count}.</p> : <>
        <p>{netPaise ? `Confirm you already paid ${name} ${money(netPaise)}. No money is sent.` : "The amounts cancel out."} This clears what you both owe in {count}.</p>
        {!!netPaise && !!accounts.length && <label className="fp-field">Paid from (only you see this)
          <select value={accountId} onChange={e => setAccount(e.target.value)}>
            <option value="">Don’t update an account</option>
            {accounts.map(account => <option key={account._id} value={account._id}>{account.name}</option>)}
          </select>
        </label>}
        {settle.error && <p role="alert">{settle.error.message}</p>}
        <button className="primary" disabled={settle.isPending}>{netPaise ? "Confirm payment" : "Clear these amounts"}</button>
      </>}
    </form>
  </Sheet>;
}
