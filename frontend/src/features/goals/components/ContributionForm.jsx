import { useState } from "react";
import { format } from "date-fns";
import { useAccounts } from "../../../services/accountApi";
import { useGoalAction } from "../../../services/goalApi";
import { Sheet } from "../../../shared/components/Sheet";

/** Adds money to a goal, or corrects an earlier contribution. */
export function ContributionForm({ goal, entry, onClose }) {
  const action = useGoalAction();
  const { data = [] } = useAccounts();
  const accounts = data.filter(account => account.type !== "card");
  const [moving, setMoving] = useState(false);
  const [from, setFrom] = useState("");
  // One ID for this sheet, so pressing the button again after a lost reply can't add the money twice.
  const [requestId] = useState(() => crypto.randomUUID());
  const today = format(new Date(), "yyyy-MM-dd");
  const path = `/${goal._id}/contributions`;

  function submit(event) {
    event.preventDefault();
    if (action.isPending) return;
    const form = new FormData(event.currentTarget);
    const body = { amountPaise: entry?.move ? entry.amountPaise : Math.round(Number(form.get("amount")) * 100), date: form.get("date") };
    action.mutate(entry ? { method: "put", path: `${path}/${entry._id}`, body } :
      { method: "post", path, body: { ...body, requestId, move: moving ? { from, to: form.get("to") } : undefined } }, { onSuccess: onClose });
  }

  const option = account => <option key={account._id} value={account._id}>{account.name}</option>;
  return <Sheet title={entry ? "Edit contribution" : `Add to ${goal.name}`} onClose={onClose}>
    <form className="fp-stack" onSubmit={submit}>
      <label className="fp-field">Amount (₹)
        <input name="amount" type="number" inputMode="decimal" min="0.01" max="9999999999" step="0.01" required disabled={!!entry?.move}
          defaultValue={entry ? entry.amountPaise / 100 : undefined} /></label>
      {entry?.move && <p>This also moved money between your accounts. To change the amount, remove it and add it again.</p>}
      <label className="fp-field">Date
        <input name="date" type="date" required max={today} defaultValue={entry?.date || today} /></label>
      {!entry && accounts.length > 1 && <>
        <label>Also record a transfer<input type="checkbox" checked={moving} onChange={e => setMoving(e.target.checked)} /></label>
        {moving && <>
          <label className="fp-field">From
            <select required value={from} onChange={e => setFrom(e.target.value)}><option value="">Choose an account</option>{accounts.map(option)}</select></label>
          <label className="fp-field">To
            <select required name="to" defaultValue=""><option value="">Choose an account</option>{accounts.filter(account => account._id !== from).map(option)}</select></label>
        </>}
      </>}
      {!entry && <p>{moving ? "Updates both account balances today. No money is sent." : "Marks this money as saved. Your account balances and budget don’t change."}</p>}
      {action.error && <p role="alert">{action.error.message}</p>}
      <button className="primary" disabled={action.isPending}>{entry ? "Save changes" : "Add money"}</button>
    </form>
  </Sheet>;
}
