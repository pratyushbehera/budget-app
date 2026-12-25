import { useState } from "react";
import { Landmark, Plus, Wallet } from "lucide-react";
import { useAccounts, useAccountAction } from "../../../services/accountApi";
import { Sheet } from "../../../shared/components/Sheet";
import { Transfers } from "./Transfers";

function AccountForm({ account, save, pending }) {
  const [saving, setSaving] = useState(!!account?.goal);
  function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body = { name: form.get("name").trim(), type: form.get("type") };
    if (!account) {
      body.openingPaise = Math.round(Number(form.get("opening")) * 100);
      return save({ method: "post", body });
    }
    body.goal = saving ? {
      name: form.get("goal").trim(), targetPaise: Math.round(Number(form.get("target")) * 100),
    } : null;
    save({ path: `/${account._id}`, body });
  }
  return <form onSubmit={submit}>
    <input className="note" aria-label="Account name" name="name" placeholder="Account name" defaultValue={account?.name} maxLength={80} required pattern=".*\S.*" />
    <label>Type<select name="type" defaultValue={account?.type}><option value="bank">Bank</option><option value="wallet">Wallet</option><option value="cash">Cash</option></select></label>
    {!account ? <>
      <label>Opening balance (₹)<input className="note" name="opening" type="number" step="0.01" defaultValue="0" required /></label>
      <p>Existing transactions stay unassigned. Use your current balance to start tracking from today.</p>
    </> : <>
      <label>Savings goal<input type="checkbox" checked={saving} onChange={e => setSaving(e.target.checked)} /></label>
      {saving ? <>
        <input className="note" aria-label="Goal name" placeholder="Goal name" name="goal" defaultValue={account.goal?.name} required maxLength={80} pattern=".*\S.*" />
        <label>Target (₹)<input className="note" type="number" name="target" min="0.01" step="0.01" required defaultValue={account.goal ? account.goal.targetPaise / 100 : ""} /></label>
        <p>The full account balance counts toward this goal. Spending reduces progress.</p>
      </> : account.goal && <p>Saving will remove this goal and keep your balance.</p>}
    </>}
    <button className="primary" disabled={pending}>{account ? "Save changes" : "Create account"}</button>
  </form>;
}

export function AccountCards({ format, hidden }) {
  const { data: accounts = [], isLoading, error, refetch } = useAccounts();
  const [sheet, setSheet] = useState(null);
  const action = useAccountAction();
  function close() {
    setSheet(null);
    action.reset();
  }
  const save = request => action.mutate(request, { onSuccess: close });
  const account = sheet?._id ? sheet : null;
  return <>
    <div className="heading">
      <h2>Accounts</h2>
      {accounts.length > 1 && <button onClick={() => setSheet("transfer")}>Transfer</button>}
      {!error && !isLoading && <button aria-label="Add account" onClick={() => setSheet("new")}><Plus /></button>}
    </div>
    {isLoading ? <p>Loading accounts…</p> : error ? <button onClick={() => refetch()}>Retry loading accounts</button> :
      accounts.length ? <div className="accounts">{accounts.map(item =>
        <button className="break-words [overflow-wrap:anywhere]" key={item._id} onClick={() => setSheet(item)}>
          <span>{item.type === "bank" ? <Landmark /> : <Wallet />}{item.name}</span>
          <strong>{format(item.balancePaise / 100)}</strong>
          {item.goal && <Goal account={item} hidden={hidden} format={format} />}
        </button>,
      )}</div> : <button className="row" onClick={() => setSheet("new")}>Set up a bank account, wallet or cash</button>}
    {sheet && <Sheet title={account ? "Manage account" : sheet === "transfer" ? "Transfers" : "Add account"} onClose={close}>
      {sheet === "transfer" ? <Transfers accounts={accounts} format={format} save={save} pending={action.isPending} /> : <>
        {account && <>
          <p>{format(account.balancePaise / 100)} · Opening balance {format(account.openingPaise / 100)}</p>
          {account.isDefault ? <p>Default account</p> :
            <button className="row" disabled={action.isPending} onClick={() => save({ path: `/${account._id}/default` })}>Make default</button>}
        </>}
        <AccountForm account={account} save={save} pending={action.isPending} />
      </>}
      {action.error && <p role="alert">{action.error.message}</p>}
    </Sheet>}
  </>;
}

function Goal({ account: { goal, balancePaise }, hidden, format }) {
  const saved = Math.max(0, balancePaise);
  return <small className="grid gap-1">
    {goal.name}
    {!hidden && <>
      <progress className="w-full max-w-full accent-emerald-400" aria-label={goal.name} max={goal.targetPaise} value={Math.min(saved, goal.targetPaise)} />
      {saved >= goal.targetPaise ? "Goal reached" : `${format((goal.targetPaise - balancePaise) / 100)} to go`}
    </>}
  </small>;
}
