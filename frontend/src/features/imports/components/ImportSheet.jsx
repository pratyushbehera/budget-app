import { Bookmark, BookmarkCheck } from "lucide-react";
import { Sheet } from "../../../shared/components/Sheet";
import { formatCurrency } from "../../../shared/utils/formatCurrency";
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

export function ImportSheet({ accounts, categories, onClose }) {
  const flow = useImport(categories);
  const { file, review, selected, result, busy, mapping, accountId } = flow;
  const total = selected.reduce((sum, row) => sum + row.units, 0);
  const name = accounts.find(item => item._id === accountId)?.name;
  const title = result ? "Import complete" : review ? "Review entries" : "Import statement";
  return <Sheet key={title} title={title} onClose={onClose}>
    {result ? <>
      <h2>{result.added} added to {name}</h2>
      <p>{result.skipped} selected entries skipped as duplicates or new matches. Check Activity for the statement dates.</p>
      <button className="primary" onClick={onClose}>Done</button>
    </> : <fieldset disabled={busy} className="grid gap-3 min-w-0 fp-import">
      {!accounts.length ? <p>Create an account on Home first.</p> : !review ? <>
        <p>Choose an INR statement · CSV, OFX or QFX · Up to 100 entries.</p>
        <input className="note w-full" type="file" aria-label="Statement file" accept=".csv,.ofx,.qfx,.tsv"
          onChange={event => flow.read(event.target.files[0])} />
        {file && <>
          <label>Account<select aria-label="Account" value={accountId} onChange={event => flow.choose(event.target.value)}>
            <option value="">Choose account</option>
            {accounts.map(a => <option key={a._id} value={a._id}>{a.name}</option>)}
          </select></label>
          {!accountId ? <small>Choose an account to check for saved columns and date order.</small> : <>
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
            <small>Preview sends mapped entries to FinPal to check for duplicates. No transactions are saved until you confirm.</small>
            <button className="primary" onClick={flow.preview}>Preview entries</button>
          </>}
        </>}
      </> : <>
        <p>{name} · {selected.length} of {review.length} selected</p>
        <small>Check suggested categories. Exclude transfers and entries already included in your opening balance.</small>
        <LayoutSettings flow={flow} name={name} />
        <button className="row" onClick={flow.back}>Edit mapping</button>
        {review.map((row, i) => row.error ? <p key={row.entry}>{row.error} Skipped</p> :
          <div key={row.entry} className="split grid gap-2 min-w-0 [overflow-wrap:anywhere]">
            <label><span>{row.date} · {formatCurrency(row.units / 100)}</span>
              <input type="checkbox" aria-label={`Include entry ${i + 1}`} checked={row.selected}
                disabled={row.status === "duplicate"} onChange={event => flow.update(i, { selected: event.target.checked })} />
            </label>
            <strong>{row.notes || "No description"}</strong>
            {row.status !== "new" && <small>{row.status === "duplicate" ? "Duplicate · skipped" : "Possible duplicate · check before including"}</small>}
            {row.selected && <select aria-label={`Category for entry ${i + 1}`} value={row.categoryId}
              onChange={event => flow.update(i, { categoryId: event.target.value })}>
              <option value="">Choose {row.units > 0 ? "income" : "expense"} category</option>
              {categories.filter(c => c.type === (row.units > 0 ? "Income" : "Expense")).map(c =>
                <option key={c._id} value={c._id}>{c.name}</option>,
              )}
            </select>}
          </div>,
        )}
        <strong>Net change {formatCurrency(total / 100)}</strong>
        <button className="primary" disabled={!selected.length || selected.some(row => !row.categoryId)} onClick={flow.save}>
          Import {selected.length} selected
        </button>
      </>}
    </fieldset>}
    {busy && <p role="status">Processing…</p>}
    {flow.error && <p role="alert">{flow.error}</p>}
  </Sheet>;
}
