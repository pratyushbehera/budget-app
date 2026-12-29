import { useState } from "react";
import { Bookmark, BookmarkCheck } from "lucide-react";
import { Sheet } from "../../../shared/components/Sheet";
import { formatCurrency } from "../../../shared/utils/formatCurrency";
import { balanceText } from "../../accounts/card.mjs";
import { useImport } from "../hooks/useImport";

const labels = { date: "Date", notes: "Description", amount: "Signed amount", debit: "Debit",
  credit: "Credit", reference: "Unique bank ID", category: "Category" };

function LayoutSettings({ flow, name }) {
  const { review, matches, hasSaved, remember, notice, canRemember } = flow;
  return <>
    {canRemember && (hasSaved || review) && <div className="panel grid gap-2 min-w-0 [overflow-wrap:anywhere]">
      <div className="flex items-center gap-2" role="status">
        {matches ? <BookmarkCheck size={18} /> : <Bookmark size={18} />}
        <b>{matches ? "Saved layout" : hasSaved ? "Layout changed" : "Reuse these columns?"}</b>
      </div>
      <small>{matches ? `Using saved columns and date order for ${name} on this device.` :
        `Remember column choices and date order for ${name} on this device. No statement rows are stored.`}</small>
      {review && !matches && <button className="secondary" onClick={() => remember()}>
        {hasSaved ? "Update layout" : "Save layout"}
      </button>}
      {hasSaved && <button className="row" onClick={() => remember(true)}>Forget layout</button>}
    </div>}
    {notice && <small role="status">{notice}</small>}
  </>;
}

function day(date) {
  return new Date(`${date}T12:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function PdfPassword({ unlock }) {
  const [password, setPassword] = useState("");
  return <form className="panel grid gap-2 min-w-0" onSubmit={event => { event.preventDefault(); unlock(password); }}>
    <b>This PDF needs a password</b>
    <small>Your bank usually explains the password in the email that came with the statement. It is used on this device only and is not saved.</small>
    <input className="note w-full" type="password" aria-label="PDF password" autoComplete="off"
      value={password} onChange={event => setPassword(event.target.value)} />
    <button className="primary" disabled={!password}>Open statement</button>
  </form>;
}

function PdfSummary({ file: { pdf, rows } }) {
  const { from, to, gaps, hasBalance, unread, verified } = pdf;
  return <div className="panel grid gap-2 min-w-0" role="status">
    <b>{rows.length} {rows.length === 1 ? "entry" : "entries"} found</b>
    <small>{from === to ? day(from) : `${day(from)} to ${day(to)}`}</small>
    <small>{!hasBalance || (!gaps && !verified) ?
      "There is no running balance to check these against. Compare the entries with your PDF." : gaps ? `The running balance does not add up at ${gaps} ${gaps === 1 ? "entry" : "entries"}. They are marked in the next step.` :
        "The amounts match the statement’s running balance."}</small>
    {unread > 0 && <small>{unread} dated {unread === 1 ? "line" : "lines"} had no readable amount and will be left out.</small>}
  </div>;
}

function matchText({ kind, date, label }) {
  const when = day(date.slice(0, 10));
  if (kind === "transfer") return `Looks like your transfer ${label ? `with ${label} ` : ""}on ${when}`;
  if (kind === "repayment") return `Looks like your group repayment on ${when}`;
  if (kind === "group") return `Looks like the group expense “${label}” you paid on ${when}`;
  return `Looks like “${label}” on ${when}`;
}

function FillCategories({ flow, categories }) {
  return ["Expense", "Income"].map(type => {
    const count = flow.selected.filter(row => !row.categoryId && (row.units > 0) === (type === "Income")).length;
    return count > 1 && <select key={type} aria-label={`Category for all ${type.toLowerCase()} entries without one`} value=""
      onChange={event => flow.fill(type, event.target.value)}>
      <option value="">Set {count} {type.toLowerCase()} entries without a category…</option>
      {categories.filter(c => c.type === type).map(c => <option key={c._id} value={c._id}>{c.name}</option>)}
    </select>;
  });
}

export function ImportSheet({ accounts, categories, onClose }) {
  const flow = useImport(categories);
  const { file, review, selected, result, busy, mapping, accountId } = flow;
  const account = accounts.find(item => item._id === accountId);
  const name = account?.name;
  const title = result ? "Import complete" : review ? "Review entries" : "Import statement";
  return <Sheet key={title} title={title} onClose={onClose}>
    {result ? <>
      <h2>{result.added} added to {name}</h2>
      <p>{result.skipped} selected entries skipped as duplicates or new matches. Check Activity for the statement dates.</p>
      <button className="primary" onClick={onClose}>Done</button>
    </> : <fieldset disabled={busy} className="grid gap-3 min-w-0 fp-import">
      {!accounts.length ? <p>Create an account on Home first.</p> : !review ? <>
        <p>Choose an INR statement · PDF, CSV, OFX or QFX · Up to 500 entries.</p>
        <small>Your file stays on this device. PDFs work best when downloaded from your bank, not scanned.</small>
        <input className="note w-full" type="file" aria-label="Statement file" accept=".pdf,.csv,.ofx,.qfx,.tsv"
          onChange={event => flow.read(event.target.files[0])} />
        {flow.locked && <PdfPassword unlock={flow.unlock} />}
        {file && <>
          {file.pdf && <PdfSummary file={file} />}
          <label>Account<select aria-label="Account" value={accountId} onChange={event => flow.choose(event.target.value)}>
            <option value="">Choose account</option>
            {accounts.map(a => <option key={a._id} value={a._id}>{a.name}</option>)}
          </select></label>
          {!accountId ? <small>{file.pdf ? "Choose the account this statement belongs to." :
            "Choose an account to check for saved columns and date order."}</small> : <>
            {!file.pdf && <>
              <LayoutSettings flow={flow} name={name} />
              <label>Date order<select value={flow.order} onChange={event => flow.setOrder(event.target.value)}>
                <option value="DMY">Day first</option><option value="MDY">Month first</option>
              </select></label>
              <small>ISO dates are automatic. Use negative amounts for expenses or map separate positive debit and credit columns.</small>
              {Object.entries(labels).map(([key, label]) => <label key={key}>{label}
                <select className="max-w-[54%]" value={mapping[key]}
                  onChange={event => flow.setMapping({ ...mapping, [key]: Number(event.target.value) })}>
                  <option value={-1}>Unused</option>
                  {file.headers.map(({ name: header, column }) => <option key={column} value={column}>{column + 1} · {header}</option>)}
                </select>
              </label>)}
            </>}
            <small>Preview sends mapped entries to FinPal to check for duplicates. No transactions are saved until you confirm.</small>
            <button className="primary" onClick={flow.preview}>Preview entries</button>
          </>}
        </>}
      </> : <>
        <p>{name} · {selected.length} of {review.length} selected</p>
        <small>Check suggested categories. Leave out transfers between your own accounts.</small>
        <LayoutSettings flow={flow} name={name} />
        <button className="row" onClick={flow.back}>{file.pdf ? "Change file or account" : "Edit mapping"}</button>
        <FillCategories flow={flow} categories={categories} />
        {review.map((row, i) => row.error ? <p key={row.entry}>{row.error} Skipped</p> :
          <div key={row.entry} className="split grid gap-2 min-w-0 [overflow-wrap:anywhere]">
            <label><span>{row.date} · {formatCurrency(row.units / 100)}</span>
              <input type="checkbox" aria-label={`Include entry ${i + 1}`} checked={row.selected}
                disabled={row.status === "duplicate"} onChange={event => flow.update(i, { selected: event.target.checked })} />
            </label>
            <strong>{row.notes || "No description"}</strong>
            {row.status !== "new" && <small>{row.status === "duplicate" ? "Duplicate · skipped" :
              `Possible duplicate · ${row.match ? matchText(row.match) : "check before including"}`}</small>}
            {row.transfer && <small>{account.type === "card" && row.units > 0 ? "This looks like a bill payment. Record it with Pay bill on the card instead." :
              "This looks like a transfer or a card bill payment. Include it only if it is income or spending."}</small>}
            {row.gap && <small>The balance jumps here. An entry just before this one may be missing.</small>}
            {row.selected && <select aria-label={`Category for entry ${i + 1}`} value={row.categoryId}
              onChange={event => flow.update(i, { categoryId: event.target.value })}>
              <option value="">Choose {row.units > 0 ? "income" : "expense"} category</option>
              {categories.filter(c => c.type === (row.units > 0 ? "Income" : "Expense")).map(c =>
                <option key={c._id} value={c._id}>{c.name}</option>,
              )}
            </select>}
          </div>,
        )}
        {flow.covered > 0 && <label><span>Keep today’s balance for {flow.covered} {flow.covered === 1 ? "entry" : "entries"} up to {day(flow.openedOn)}</span>
          <input type="checkbox" aria-label="Keep today’s balance" checked={flow.keepBalance}
            onChange={event => flow.setKeepBalance(event.target.checked)} /></label>}
        {flow.covered > 0 && <small>You added {name} that day, so its opening balance already includes them. They still count in spending and reports.</small>}
        <strong>{flow.change ? `${name} goes from ${balanceText(account)} to ${balanceText(account, account.balancePaise + flow.change)}` :
          `${name} stays at ${balanceText(account)}`}</strong>
        <button className="primary" disabled={!selected.length || selected.some(row => !row.categoryId)} onClick={flow.save}>
          Import {selected.length} selected
        </button>
      </>}
    </fieldset>}
    {busy && <p role="status">Processing…</p>}
    {flow.error && <p role="alert">{flow.error}</p>}
  </Sheet>;
}
