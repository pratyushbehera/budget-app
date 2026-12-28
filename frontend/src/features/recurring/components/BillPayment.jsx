import { useState } from "react";
import { useRecordBill } from "../../../services/recurringApi";
import { useToast } from "../../../contexts/ToastContext";
import { isValidAmount } from "../../../shared/utils/isValidAmount";

export function BillPayment({ bill, today }) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(String(bill.amount));
  // A bill paid ahead of its due date is spent today, not in the future.
  const [date, setDate] = useState(bill.dueDate < today ? bill.dueDate : today);
  const record = useRecordBill();
  const { addToast } = useToast();
  const name = `${bill.title} due ${bill.dueDate}`;

  if (!open) return <button className="primary !mt-0" aria-label={`Add ${name} to transactions`}
    onClick={() => setOpen(true)}>Add to transactions</button>;

  return <div className="fp-stack">
    <div className="grid grid-cols-2 gap-3">
      <label className="fp-field">{bill.shared ? "Full bill (₹)" : "Amount (₹)"}
        <input inputMode="decimal" aria-label={`Amount for ${name}`} value={amount} readOnly={bill.shared}
          onChange={e => setAmount(e.target.value)} />
      </label>
      <label className="fp-field">Paid on
        <input type="date" aria-label={`Payment date for ${name}`} value={date} onChange={e => setDate(e.target.value)} />
      </label>
    </div>
    {bill.shared && <small>Recorded in the group with its saved split.</small>}
    {record.error && <p role="alert">{record.error.message}</p>}
    <div className="fp-actions">
      <button className="secondary" disabled={record.isPending} onClick={() => setOpen(false)}>Cancel</button>
      <button className="primary !mt-0" aria-label={`Save ${name}`} disabled={record.isPending || !date || !isValidAmount(amount)}
        onClick={() => record.mutateAsync({ ruleId: bill.ruleId, dueDate: bill.dueDate, amount: Number(amount), date })
          .then(() => addToast({ type: "success", title: "Added to transactions", message: bill.title }), () => {})}>
        {record.isPending ? "Saving…" : "Save"}</button>
    </div>
  </div>;
}
