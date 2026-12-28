import { useState } from "react";
import { useSelector } from "react-redux";
import { format } from "date-fns";
import { MoreHorizontal, Wallet } from "lucide-react";
import { Sheet } from "../../../shared/components/Sheet";
import { categoryIconMap } from "../../../shared/utils/categoryIconMap";
import { isValidAmount } from "../../../shared/utils/isValidAmount";
import { uid } from "../../../shared/utils/generateUid";
import { useAddTransaction } from "../../../services/transactionApi";
import { useAccounts } from "../../../services/accountApi";
import { useCategory } from "../../../services/categoryApi";
import { useGroup } from "../../../services/groupApi";
import { useCreateRecurringRules } from "../../../services/recurringApi";
import { useToast } from "../../../contexts/ToastContext";
import { useSplitCalculation } from "../hooks/useSplitCalculation";
import { SplitFields } from "./SplitFields";

export function AddTransaction({ onClose, groupId: fixedGroup }) {
  const user = useSelector(s => s.auth.user);
  const groups = useSelector(s => s.group.groups) || [];
  const { data: categories = [], isLoading, error } = useCategory(user?._id);
  const accounts = useAccounts();
  const [groupId, setGroup] = useState(fixedGroup || "");
  const group = useGroup(groupId);
  const [payer, setPayer] = useState("");
  const [account, setAccount] = useState("");
  const [selected, select] = useState("");
  const [amount, setAmount] = useState("");
  const [notes, setNotes] = useState("");
  const [date, setDate] = useState(() => format(new Date(), "yyyy-MM-dd"));
  const [subscription, setSubscription] = useState(false);
  const [frequency, setFrequency] = useState("");
  const [failure, setFailure] = useState("");
  const paidBy = payer || user?._id;
  const members = group.data?.members || [];
  const split = useSplitCalculation(amount, members);
  const add = useAddTransaction();
  const recurring = useCreateRecurringRules();
  const { addToast } = useToast();
  const busy = add.isPending || recurring.isPending;
  const quick = categories.filter(c => c.type === "Expense").slice(0, 3);
  const category = selected ? categories.find(c => c._id === selected) : quick[0];
  const income = !groupId && category?.type === "Income";
  const accountId = account || (!groupId && accounts.data?.find(a => a.isDefault)?._id) || "";
  const valid = isValidAmount(amount);
  const ready = valid && user && date && (groupId ? split.isSplitValid &&
    split.splitDetails.some(s => s.userId === paidBy) : category);
  const title = groupId ? `${group.data?.name || "Group"  } · Add expense` : income ? "Add income" : "Add expense";

  async function submit(event) {
    event.preventDefault();
    if (!ready || busy) return;
    setFailure("");
    const data = { amount: Number(amount), date, notes: notes.trim() };
    if (groupId) {
      data.groupId = groupId;
      data.paidBy = paidBy;
      data.splitDetails = split.splitDetails.map(s => ({
        userId: s.userId, email: s.email, shareAmount: Number(s.amount),
      }));
    } else {
      data.categoryId = category._id;
      data.category = category.name;
    }
    try {
      if (frequency) {
        await recurring.mutateAsync({
          ...data, title: data.notes || data.category || "Group expense",
          type: income ? "income" : "expense", frequency, startDate: date, subscription: !income && subscription,
        });
      } else {
        if (paidBy === user._id) data.accountId = accountId === "none" ? null : accountId || null;
        await add.mutateAsync({ transaction: { ...data, id: uid() } });
      }
      onClose();
      addToast({ type: "success", title: frequency ? "Recurring rule saved" : "Transaction saved",
        message: frequency ? "Approve payments from Home." : data.notes || data.category || "Group expense" });
    } catch (err) {
      setFailure(err.message || "Could not save. Please try again.");
    }
  }

  return <Sheet title={title} onClose={onClose}>
    <form onSubmit={submit}>
      <label className="amount">₹<input id="amount" aria-label="Amount" inputMode="decimal" placeholder="0"
        value={amount} onChange={e => setAmount(e.target.value)} /></label>
      {amount && !valid && <p role="alert">Enter a positive amount with up to two decimal places.</p>}
      {groupId ? group.error ? <button type="button" onClick={() => group.refetch()}>Retry loading group</button> :
        group.isLoading ? <p>Loading group…</p> :
          <SplitFields split={split} members={members} userId={user?._id} paidBy={paidBy} valid={valid}
            onPayer={value => { setPayer(value); setAccount(""); }} /> : isLoading ? <p>Loading categories…</p> : error ? <p role="alert">Could not load categories.</p> :
        !categories.length ? <p>Create a category in Menu → Categories to record a personal transaction.</p> :
          <>
            <div className="categories">
              {quick.map(c => {
                const Icon = categoryIconMap[c.name.toLowerCase()] || Wallet;
                return <button key={c._id} type="button" aria-pressed={category?._id === c._id} onClick={() => select(c._id)}><Icon />{c.name}</button>;
              })}
              <label className="fp-more-category"><MoreHorizontal />More
                <select aria-label="All categories and income" value={category?._id || ""} onChange={e => select(e.target.value)}>
                  <option disabled value="">Select</option>
                  {["Expense", "Income"].map(type => <optgroup key={type} label={type}>
                    {categories.filter(c => c.type === type).map(c => <option key={c._id} value={c._id}>{c.name}</option>)}
                  </optgroup>)}
                </select>
              </label>
            </div>
            {category && !quick.includes(category) && <small>Selected · {category.name}</small>}
          </>}
      {frequency ? <small>Account selected when the payment is approved.</small> :
        paidBy !== user?._id ? <small>Only the payer can choose their account.</small> :
          accounts.error ? <button type="button" onClick={() => accounts.refetch()}>Accounts unavailable · Retry</button> :
            accounts.data?.length > 0 && <label>{income ? "Deposit to" : "Pay from"}
              <select value={accountId} onChange={e => setAccount(e.target.value)}>
                {groupId && <option value="">No account</option>}
                {accounts.data.map(a => <option key={a._id} value={a._id}>{a.name}</option>)}
                {!groupId && <option value="none">No account</option>}
              </select>
            </label>}
      <input className="note" placeholder="Add a note (optional)" aria-label="Note" value={notes} onChange={e => setNotes(e.target.value)} />
      <details className="fp-options">
        <summary>{fixedGroup ? "Date and repeat" : "Date, group and repeat"}{frequency && ` · ${  frequency}`}</summary>
        <label>Date<input type="date" required value={date} onChange={e => setDate(e.target.value)} /></label>
        {!fixedGroup && <label>Group<select value={groupId} onChange={e => { setGroup(e.target.value); setPayer(""); setAccount(""); split.setSplitMode("equal"); }}>
          <option value="">Personal</option>
          {groups.filter(g => g.members.some(m => m.status === "accepted" && m.email === user?.email)).map(g =>
            <option key={g._id} value={g._id}>{g.name}</option>,
          )}
        </select></label>}
        <label>Repeat<select value={frequency} onChange={e => setFrequency(e.target.value)}>
          <option value="">Never</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option>
        </select></label>
        {frequency && !income && <label>Subscription<input type="checkbox" checked={subscription}
          onChange={e => setSubscription(e.target.checked)} /></label>}
      </details>
      {failure && <p role="alert">{failure}</p>}
      <button className="primary" type="submit" disabled={!ready || busy || accounts.isLoading}>
        {busy ? "Saving…" : frequency ? "Save recurring rule" : income ? "Save income" : "Save expense"}
      </button>
    </form>
  </Sheet>;
}
