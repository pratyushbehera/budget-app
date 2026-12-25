import { useState } from "react";
import { Landmark, Plus, Wallet } from "lucide-react";
import { useAccounts, useCreateAccount } from "../../../services/accountApi";
import { Sheet } from "../../../shared/components/Sheet";

export function AccountCards({ format }) {
  const { data: accounts = [], isLoading, error, refetch } = useAccounts();
  const [sheet, setSheet] = useState(null);
  const create = useCreateAccount();
  function close() {
    setSheet(null);
    create.reset();
  }
  function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    create.mutate({
      name: form.get("name").trim(),
      type: form.get("type"),
      openingPaise: Math.round(Number(form.get("opening")) * 100),
    }, { onSuccess: close });
  }

  return <>
    <div className="heading">
      <h2>Accounts</h2>
      {!error && !isLoading && <button aria-label="Add account" onClick={() => setSheet("new")}><Plus /></button>}
    </div>
    {isLoading ? <p>Loading accounts…</p> : error ? <button onClick={() => refetch()}>Retry loading accounts</button> :
      accounts.length ? <div className="accounts">{accounts.map(account =>
        <button key={account._id} onClick={() => setSheet(account)}>
          <span>{account.type === "bank" ? <Landmark /> : <Wallet />}{account.name}</span>
          <strong>{format(account.balancePaise / 100)}</strong>
        </button>,
      )}</div> : <button className="row" onClick={() => setSheet("new")}>Set up a bank account, wallet or cash</button>}
    {sheet && <Sheet title={sheet.name || "Add account"} onClose={close}>
      {sheet === "new" ? <form onSubmit={submit}>
        <input className="note" aria-label="Account name" name="name" placeholder="Account name" maxLength={80} required pattern=".*\S.*" />
        <label>Type<select name="type"><option value="bank">Bank</option><option value="wallet">Wallet</option><option value="cash">Cash</option></select></label>
        <label>Opening balance (₹)<input className="note" name="opening" type="number" step="0.01" defaultValue="0" required /></label>
        <p>Existing transactions stay unassigned. Use your current balance to start tracking from today.</p>
        {create.error && <p role="alert">{create.error.message}</p>}
        <button className="primary" disabled={create.isPending}>Create account</button>
      </form> : <>
        <p>{sheet.type} {sheet.isDefault && "· Default account"}</p>
        <h2>{format(sheet.balancePaise / 100)}</h2>
        <p>Opening balance {format(sheet.openingPaise / 100)}</p>
      </>}
    </Sheet>}
  </>;
}
