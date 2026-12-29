import { useState } from "react";
import { useAccounts } from "../../../services/accountApi";
import { useSettleUp } from "../../../services/groupApi";
import { useToast } from "../../../contexts/ToastContext";
import { Sheet } from "../../../shared/components/Sheet";
import { formatCurrency } from "../../../shared/utils/formatCurrency";
import { isValidAmount } from "../../../shared/utils/isValidAmount";

export function SettleSheet({ groupId, payment, onClose }) {
  const { addToast } = useToast();
  const { data: accounts = [] } = useAccounts();
  const settle = useSettleUp(groupId);
  const [amount, setAmount] = useState(String(payment.amount));
  const [accountId, setAccount] = useState("");
  // One ID for this sheet, so pressing Confirm again after a lost reply can't record a second payment.
  const [id] = useState(() => crypto.randomUUID());
  const valid = isValidAmount(amount) && Number(amount) <= payment.amount;
  const left = Math.round(payment.amount * 100) - Math.round(Number(amount) * 100);

  function submit(event) {
    event.preventDefault();
    if (!valid || settle.isPending) return;
    settle.mutate({ accountId, settlement: { id, from: payment.from.id, to: payment.to.id, amount: Number(amount) } }, {
      onSuccess: ({ accountError }) => {
        onClose();
        addToast(accountError ?
          { type: "error", title: "Payment recorded, account not updated", message: "Choose the account under Your repayments." } :
          { type: "success", title: "Payment recorded", message: "Balances updated." });
      },
    });
  }

  return <Sheet title="Record settlement" onClose={onClose}>
    <form className="fp-stack" onSubmit={submit}>
      <p>Confirm you already paid {payment.to.name}. No money is sent.</p>
      <label className="fp-field">Amount paid (₹)
        <input inputMode="decimal" value={amount} maxLength={16} required onChange={e => setAmount(e.target.value)} />
      </label>
      <small role="status">{!valid ? `Enter an amount up to ${formatCurrency(payment.amount)}.` :
        left ? `${formatCurrency(left / 100)} will still be owed.` : "This settles the full amount."}</small>
      {!!accounts.length && <label className="fp-field">Paid from (only you see this)
        <select value={accountId} onChange={e => setAccount(e.target.value)}>
          <option value="">Don’t update an account</option>
          {accounts.map(account => <option key={account._id} value={account._id}>{account.name}</option>)}
        </select>
      </label>}
      {settle.error && <p role="alert">{settle.error.message}</p>}
      <button className="primary" disabled={!valid || settle.isPending}>Confirm payment</button>
    </form>
  </Sheet>;
}
