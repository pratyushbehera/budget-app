import { useState } from "react";
import { formatCurrency } from "../../../shared/utils/formatCurrency";
import { Sheet } from "../../../shared/components/Sheet";
import { useAccountAction } from "../../../services/accountApi";
import { balanceText, billText, shortDay, toPaise } from "../card.mjs";

const money = paise => formatCurrency(paise / 100);
const amount = { className: "note", type: "number", inputMode: "decimal", step: "0.01" };
const dayOfMonth = { className: "note", type: "number", inputMode: "numeric", min: 1, max: 31, step: 1, required: true };

export function CardFields({ account }) {
  const [owed, setOwed] = useState("0");
  const { statementDay, dueDay, limitPaise } = account?.card || {};
  return <>
    <label>Statement day<input {...dayOfMonth} name="statementDay" placeholder="e.g. 15" defaultValue={statementDay} /></label>
    <label>Payment due day<input {...dayOfMonth} name="dueDay" placeholder="e.g. 5" defaultValue={dueDay} /></label>
    <label>Credit limit (₹, optional)<input {...amount} name="limit" min="1" defaultValue={limitPaise ? limitPaise / 100 : ""} /></label>
    {!account && <>
      <label>Amount you owe now (₹)<input {...amount} name="owed" min="0" required value={owed} onChange={event => setOwed(event.target.value)} /></label>
      <label>Of that, still due on your last bill (₹)<input {...amount} name="billed" min="0" max={Number(owed) || 0} required defaultValue="0" /></label>
    </>}
    <p>Both days are on your card statement. Purchases count in your budget on the day you buy. Paying the bill doesn’t count again.</p>
  </>;
}

export function CardSummary({ account }) {
  const { bill, balancePaise, card } = account;
  return <div className="panel grid gap-2">
    <strong>{balanceText(account)}</strong>
    <small>{billText(account)}</small>
    <small>Last statement {shortDay(bill.closedOn)} · Next {shortDay(bill.nextCloseOn)}</small>
    {card.limitPaise && <small>{money(Math.max(0, card.limitPaise + balancePaise))} left of {money(card.limitPaise)} limit</small>}
  </div>;
}

/** Records a bill payment as a transfer to the card, so it never counts as spending. */
export function PayBill({ card, accounts, close, done }) {
  const sources = accounts.filter(item => item.type !== "card");
  const owed = -card.balancePaise;
  const { billPaise } = card.bill;
  const [from, setFrom] = useState(sources[0]?._id);
  const [value, setValue] = useState(String((billPaise || owed) / 100));
  const [requestId] = useState(() => crypto.randomUUID());
  const action = useAccountAction();
  const amountPaise = toPaise(value);
  const source = sources.find(item => item._id === from);
  const valid = amountPaise > 0 && Number.isSafeInteger(amountPaise);
  function submit(event) {
    event.preventDefault();
    action.mutate({ method: "post", path: "/transfers", body: { from, to: card._id, amountPaise, requestId } }, { onSuccess: done });
  }
  return <Sheet title="Pay card bill" onClose={close}>
    {!source ? <p>Add the bank account you pay this bill from first.</p> : <form className="fp-stack" onSubmit={submit}>
      <p className="[overflow-wrap:anywhere]">{card.name} · {billText(card)}</p>
      <label className="fp-field">Paid from
        <select value={from} onChange={event => setFrom(event.target.value)}>
          {sources.map(item => <option key={item._id} value={item._id}>{item.name}</option>)}
        </select>
      </label>
      {billPaise > 0 && billPaise < owed && <div className="fp-switch">
        {[["Bill", billPaise], ["All owed", owed]].map(([label, paise]) =>
          <button type="button" key={label} aria-pressed={amountPaise === paise} onClick={() => setValue(String(paise / 100))}>{label} · {money(paise)}</button>)}
      </div>}
      <label className="fp-field">Amount paid (₹)
        <input type="number" inputMode="decimal" min="0.01" step="0.01" required value={value} onChange={event => setValue(event.target.value)} />
      </label>
      {valid && <div role="status" className="panel grid gap-2 [overflow-wrap:anywhere]">
        <small>{source.name} · {money(source.balancePaise)} → {money(source.balancePaise - amountPaise)}</small>
        <small>{card.name} · {balanceText(card)} → {balanceText(card, card.balancePaise + amountPaise)}</small>
      </div>}
      <small>This records a payment you already made. No money is sent, and your spending and budget stay the same.</small>
      {action.error && <p role="alert">{action.error.message}</p>}
      <button className="primary" disabled={!valid || action.isPending}>Record payment</button>
    </form>}
  </Sheet>;
}
