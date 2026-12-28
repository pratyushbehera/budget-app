import { useState } from "react";
import { useSelector } from "react-redux";
import { Sheet } from "../../../shared/components/Sheet";
import { isValidAmount } from "../../../shared/utils/isValidAmount";
import { useAccounts } from "../../../services/accountApi";
import { useGroup } from "../../../services/groupApi";
import { useEditTransaction } from "../../../services/transactionApi";
import { useToast } from "../../../contexts/ToastContext";
import { useSplitCalculation } from "../hooks/useSplitCalculation";
import { SplitFields } from "./SplitFields";

export function EditTransaction({ transaction, onClose }) {
  const user = useSelector(s => s.auth.user);
  const categories = useSelector(s => s.category.category) || [];
  const groups = useSelector(s => s.group.groups) || [];
  const { data: accounts = [] } = useAccounts();
  const { addToast } = useToast();
  const edit = useEditTransaction();
  const savedAccount = transaction.accountId || "";
  const [form, setForm] = useState({
    amount: String(transaction.groupAmount ?? transaction.amount),
    date: transaction.date,
    notes: transaction.notes || "",
    categoryId: transaction.categoryId || categories.find(c => c.name === transaction.category)?._id || "",
    accountId: savedAccount,
    groupId: transaction.groupId || "",
    paidBy: transaction.paidBy || transaction.userId || user?._id,
  });
  const set = (name, value) => setForm(old => ({ ...old, [name]: value }));
  const { amount, date, notes, categoryId, accountId, groupId, paidBy } = form;
  const group = useGroup(groupId);
  const members = group.data?.members || [];
  const split = useSplitCalculation(amount, members, transaction);
  const valid = isValidAmount(amount);
  const mine = !groupId || paidBy === user?._id;
  const ready = valid && date && (groupId ? group.data && split.isSplitValid : categoryId);

  function submit(event) {
    event.preventDefault();
    if (!ready || edit.isPending) return;
    const updates = {
      date, categoryId: categoryId || undefined, category: categories.find(c => c._id === categoryId)?.name,
      amount: Number(amount), notes: notes.trim(),
    };
    if (mine && accountId !== savedAccount) updates.accountId = accountId || null;
    if (groupId) {
      updates.groupId = groupId;
      updates.paidBy = paidBy;
      updates.splitDetails = split.splitDetails.map(s => ({
        userId: s.userId, email: s.email, shareAmount: Number(s.amount),
      }));
    }
    edit.mutate({ id: transaction.id, updates }, { onSuccess: () => {
      addToast({ type: "success", title: "Transaction updated", message: updates.notes || updates.category || "Group expense" });
      onClose();
    } });
  }

  return <Sheet title="Edit transaction" onClose={onClose}>
    <form className="fp-stack" onSubmit={submit}>
      <label className="amount">₹<input id="edit-amount" aria-label={groupId ? "Full group amount" : "Amount"} inputMode="decimal"
        placeholder="0" value={amount} onChange={e => set("amount", e.target.value)} /></label>
      {groupId && <small className="text-center">Full group amount</small>}
      {!valid && <p role="alert">Enter a positive amount with up to two decimal places.</p>}
      {!groupId && <label>Category<select value={categoryId} onChange={e => set("categoryId", e.target.value)}>
        <option disabled value="">Select</option>
        {["Expense", "Income"].map(type => <optgroup key={type} label={type}>
          {categories.filter(c => c.type === type).map(c => <option key={c._id} value={c._id}>{c.name}</option>)}
        </optgroup>)}
      </select></label>}
      <label>Date<input type="date" required value={date} onChange={e => set("date", e.target.value)} /></label>
      {mine ? accounts.length > 0 && <label>Account<select value={accountId} onChange={e => set("accountId", e.target.value)}>
        <option value="">No account</option>
        {savedAccount && !accounts.some(a => a._id === savedAccount) && <option value={savedAccount}>Current account</option>}
        {accounts.map(a => <option key={a._id} value={a._id}>{a.name}</option>)}
      </select></label> : <small>Only the payer can choose their account.</small>}
      <label>Group<select value={groupId} disabled={!!transaction.groupId} onChange={e => set("groupId", e.target.value)}>
        <option value="">Personal</option>
        {groups.filter(g => g._id === groupId || g.members.some(m => m.status === "accepted" && m.email === user?.email))
          .map(g => <option key={g._id} value={g._id}>{g.name}</option>)}
      </select></label>
      {groupId && (group.error ? <button type="button" onClick={() => group.refetch()}>Retry loading group</button> :
        group.isLoading ? <p>Loading group…</p> :
          <SplitFields split={split} members={members} userId={user?._id} paidBy={paidBy} valid={valid}
            onPayer={value => set("paidBy", value)} />)}
      <label className="fp-field">Note
        <textarea rows={2} placeholder="Optional" value={notes} onChange={e => set("notes", e.target.value)} />
      </label>
      {edit.error && <p role="alert">{edit.error.message}</p>}
      <button className="primary" type="submit" disabled={!ready || edit.isPending}>{edit.isPending ? "Saving…" : "Save changes"}</button>
    </form>
  </Sheet>;
}
