import { useState } from "react";
import { format, parseISO } from "date-fns";
import { useApproveRecurring, useSkipRecurring } from "../../../services/recurringApi";
import { useToast } from "../../../contexts/ToastContext";
import { isValidAmount } from "../../../shared/utils/isValidAmount";

export function PendingRecurringRow({ item }) {
  const [amount, setAmount] = useState(String(item.amount));
  const [date, setDate] = useState(item.dueDate);
  const approve = useApproveRecurring();
  const skip = useSkipRecurring();
  const { addToast } = useToast();
  const title = item.title || "Recurring transaction";
  const busy = approve.isPending || skip.isPending;
  const error = approve.error || skip.error;

  return <div className="fp-stack fp-due">
    <div className="[overflow-wrap:anywhere]"><b>{title}</b><small>Due {format(parseISO(item.dueDate), "d MMM yyyy")}</small></div>
    <div className="grid grid-cols-2 gap-3">
      <label className="fp-field">Amount (₹)
        <input inputMode="decimal" aria-label={`Amount for ${title}`} value={amount} onChange={e => setAmount(e.target.value)} />
      </label>
      <label className="fp-field">Date
        <input type="date" aria-label={`Date for ${title}`} value={date} onChange={e => setDate(e.target.value)} />
      </label>
    </div>
    {error && <p role="alert">{error.message}</p>}
    <div className="fp-actions">
      <button className="secondary" aria-label={`Skip ${title}`} disabled={busy} onClick={() => skip.mutate(item._id, {
        onSuccess: () => addToast({ type: "warning", title: "Payment skipped", message: title }),
      })}>Skip</button>
      <button className="primary !mt-0" aria-label={`Approve ${title}`} disabled={busy || !date || !isValidAmount(amount)}
        onClick={() => approve.mutate({ id: item._id, amount: Number(amount), date }, {
          onSuccess: () => addToast({ type: "success", title: "Payment added", message: title }),
        })}>{approve.isPending ? "Saving…" : "Approve"}</button>
    </div>
  </div>;
}
