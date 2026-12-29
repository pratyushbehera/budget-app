import { useState } from "react";
import { CreditCard, Landmark, Plus, Wallet } from "lucide-react";
import { useAccounts, useAccountAction } from "../../../services/accountApi";
import { Sheet } from "../../../shared/components/Sheet";
import { ShowMore } from "../../../shared/components/ShowMore";
import { formatCurrency } from "../../../shared/utils/formatCurrency";
import { balanceText, billText, readCard } from "../card.mjs";
import { goalPlan } from "../goal.mjs";
import { AccountHistory } from "./AccountHistory";
import { CardFields, CardSummary, PayBill } from "./CardDetails";
import { Reconciliation } from "./Reconciliation";
import { Repayments } from "./Repayments";
import { Transfers } from "./Transfers";

const icons = { bank: Landmark, card: CreditCard };
const types = { bank: "Bank", wallet: "Wallet", cash: "Cash", card: "Credit card" };

function Guidance({ plan }) {
  if (!plan.remaining) return <>Goal reached</>;
  if (plan.overdue) return <>Deadline passed · Choose a new month</>;
  if (!plan.months) return null;
  return <>{formatCurrency(plan.monthly / 100)} {plan.months === 1 ? "this month" : `per month · ${plan.months} months`}</>;
}

function AccountForm({ account, save, pending, hidden }) {
  const [target, setTarget] = useState(account?.goal ? String(account.goal.targetPaise / 100) : "");
  const [dueMonth, setDueMonth] = useState(account?.goal?.dueMonth ?? "");
  const targetPaise = Math.round(Number(target) * 100);
  const validMonth = /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(dueMonth);
  const [saving, setSaving] = useState(!!account?.goal);
  const [type, setType] = useState(account?.type || "bank");
  const isCard = type === "card";
  function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body = { name: form.get("name").trim(), type };
    if (isCard) return save({ ...account ? { path: `/${account._id}` } : { method: "post" }, body: { ...body, ...readCard(form, !account) } });
    if (!account) {
      body.openingPaise = Math.round(Number(form.get("opening")) * 100);
      return save({ method: "post", body });
    }
    body.goal = saving ? {
      name: form.get("goal").trim(), targetPaise, dueMonth: dueMonth || undefined,
    } : null;
    save({ path: `/${account._id}`, body });
  }
  return <form onSubmit={submit}>
    <input className="note" aria-label="Account name" name="name" placeholder="Account name" defaultValue={account?.name} maxLength={80} required pattern=".*\S.*" />
    {!(account && isCard) && <label>Type<select name="type" value={type} onChange={e => setType(e.target.value)}>
      <option value="bank">Bank</option><option value="wallet">Wallet</option><option value="cash">Cash</option>
      {!account && <option value="card">Credit card</option>}
    </select></label>}
    {isCard ? <CardFields account={account} /> : !account ? <>
      <label>Opening balance (₹)<input className="note" name="opening" type="number" step="0.01" defaultValue="0" required /></label>
      <p>Existing transactions stay unassigned. Use your current balance to start tracking from today. You can link older ones later without changing it.</p>
    </> : <>
      <label>Savings goal<input type="checkbox" checked={saving} onChange={e => setSaving(e.target.checked)} /></label>
      {saving ? <>
        <input className="note" aria-label="Goal name" placeholder="Goal name" name="goal" defaultValue={account.goal?.name} required maxLength={80} pattern=".*\S.*" />
        <label>Target (₹)<input className="note" type="number" name="target" min="0.01" step="0.01" required value={target} onChange={e => setTarget(e.target.value)} /></label>
        <label className="fp-field">Deadline month (optional)
          <input type="month" value={dueMonth} placeholder="YYYY-MM" max="9999-12" min="1000-01"
            pattern="[1-9][0-9]{3}-(0[1-9]|1[0-2])" onChange={e => setDueMonth(e.target.value)} />
        </label>
        {dueMonth && <button className="row" type="button" onClick={() => setDueMonth("")}>Clear deadline</button>}
        {validMonth && targetPaise > 0 && !hidden && <div className="panel" aria-live="polite">
          <strong><Guidance plan={goalPlan({ targetPaise, dueMonth }, account.balancePaise)} /></strong>
          <p>Includes this month through the end of the deadline month. No automatic transfers.</p>
        </div>}
        <p>The full account balance counts toward this goal. Spending reduces progress.</p>
      </> : account.goal && <p>Saving will remove this goal and keep your balance.</p>}
    </>}
    <button className="primary" disabled={pending}>{account ? "Save changes" : "Create account"}</button>
  </form>;
}

function AccountRow({ account, hidden, format, open }) {
  const { type, name, balancePaise, bill, goal, isDefault } = account;
  const Icon = icons[type] || Wallet;
  return <button className="fp-account" onClick={open}>
    <Icon />
    <span><span>{name}</span>
      {bill && !hidden ? <small className={bill.overdue ? "fp-overdue" : undefined}>{billText(account)}</small> :
        <small>{types[type]}{isDefault && " · Default"}</small>}
    </span>
    <strong>{bill ? balanceText(account, balancePaise, format) : format(balancePaise / 100)}</strong>
    {goal && <div className="fp-goal"><Goal account={account} hidden={hidden} format={format} /></div>}
  </button>;
}

const sum = items => items.reduce((total, item) => total + item.balancePaise, 0);

// Money you have and money you owe are totalled apart. Cards with the nearest unpaid bill come first.
function groupAccounts(accounts, format) {
  const cards = accounts.filter(item => item.bill).sort((a, b) =>
    !a.bill.billPaise - !b.bill.billPaise || a.bill.dueDate.localeCompare(b.bill.dueDate));
  const rest = accounts.filter(item => !item.bill);
  return [
    { label: "Bank, wallet and cash", noun: "accounts", items: rest, total: format(sum(rest) / 100) },
    { label: "Credit cards", noun: "cards", items: cards, total: balanceText({ type: "card" }, sum(cards), format) },
  ].filter(group => group.items.length);
}

/** Lists every account with its actions. A step shortens long lists until someone asks for more. */
export function AccountCards({ format, hidden, step = Infinity }) {
  const { data: accounts = [], isLoading, error, refetch } = useAccounts();
  const groups = groupAccounts(accounts, format);
  const [reconciling, reconcile] = useState(false);
  const [linking, link] = useState(false);
  const [repaying, showRepayments] = useState(false);
  const [paying, pay] = useState(false);
  const [sheet, setSheet] = useState(null);
  const action = useAccountAction();
  function close() {
    reconcile(false);
    link(false);
    showRepayments(false);
    pay(false);
    setSheet(null);
    action.reset();
  }
  const save = request => action.mutate(request, { onSuccess: close });
  const account = sheet?._id ? sheet : null;
  return <>
    <div className="heading fp-accounts-title">
      <h2>Accounts</h2>
      {accounts.length > 1 && <button onClick={() => setSheet("transfer")}>Transfer</button>}
      {!error && !isLoading && <button aria-label="Add account" onClick={() => setSheet("new")}><Plus />Add account</button>}
    </div>
    {isLoading ? <p>Loading accounts…</p> : error ? <div className="panel"><p>Accounts unavailable. Your existing records are unchanged.</p><button onClick={() => refetch()}>Retry loading accounts</button></div> :
      accounts.length ? groups.map(({ label, noun, items, total }) => <div className="accounts" key={label}>
        {(groups.length > 1 || items.length > 1) && <header><span>{label}</span><span>{total}</span></header>}
        <ShowMore items={items} step={step} label={noun}>{shown => shown.map(item =>
          <AccountRow key={item._id} account={item} hidden={hidden} format={format} open={() => setSheet(item)} />)}</ShowMore>
      </div>) : <button className="panel fp-setup" onClick={() => setSheet("new")}>
        <b>Set up a bank account, wallet or cash</b>
        <small>Start with today’s balance. Earlier transactions stay unassigned, so they won’t be counted twice.</small>
      </button>}
    {sheet && <Sheet title={account ? "Manage account" : sheet === "transfer" ? "Transfers" : "Add account"} onClose={close}>
      {sheet === "transfer" ? <Transfers accounts={accounts} format={format} save={save} pending={action.isPending} /> : <>
        {account && <>
          {!account.bill ? <p>{format(account.balancePaise / 100)} · Opening balance {format(account.openingPaise / 100)}</p> :
            !hidden && <CardSummary account={account} />}
          {account.bill && !hidden && account.balancePaise < 0 && <button className="primary" disabled={action.isPending} onClick={() => pay(true)}>Pay bill</button>}
          {!hidden && <button className="row" disabled={action.isPending} onClick={() => reconcile(true)}>Reconcile balance</button>}
          {!hidden && <button className="row" disabled={action.isPending} onClick={() => link(true)}>Link older transactions</button>}
          {!hidden && <button className="row" disabled={action.isPending} onClick={() => showRepayments(true)}>Group repayments</button>}
          {account.isDefault ? <p>Default account</p> :
            <button className="row" disabled={action.isPending} onClick={() => save({ path: `/${account._id}/default` })}>Make default</button>}
        </>}
        <AccountForm hidden={hidden} account={account} save={save} pending={action.isPending} />
      </>}
      {action.error && <p role="alert">{action.error.message}</p>}
    </Sheet>}
    {account && linking && !hidden && <AccountHistory account={account} accounts={accounts} close={() => link(false)} />}
    {account && repaying && !hidden && <Sheet title="Group repayments" onClose={() => showRepayments(false)}><Repayments /></Sheet>}
    {account && paying && !hidden && <PayBill card={account} accounts={accounts} close={() => pay(false)} done={close} />}
    {account && reconciling && !hidden && <Reconciliation account={account} close={() => reconcile(false)}
      done={close} refresh={async () => {
        const result = await refetch();
        if (!result.isError) {
          setSheet(result.data.find(item => item._id === account._id));
          reconcile(false);
        }
      }} />}
  </>;
}

function Goal({ account: { goal, balancePaise }, hidden, format }) {
  const plan = goalPlan(goal, balancePaise);
  const saved = Math.max(0, balancePaise);
  return <small className="grid gap-1">
    {goal.name}
    {!hidden && <>
      <progress className="w-full max-w-full accent-emerald-400" aria-label={goal.name} max={goal.targetPaise} value={Math.min(saved, goal.targetPaise)} />
      {plan.remaining > 0 && `${format(plan.remaining / 100)} to go`}
      {goal.dueMonth && <small>By {new Date(`${goal.dueMonth}-01T00:00:00`).toLocaleDateString("en-IN", { month: "short", year: "numeric" })}</small>}
      <Guidance plan={plan} />
    </>}
  </small>;
}
