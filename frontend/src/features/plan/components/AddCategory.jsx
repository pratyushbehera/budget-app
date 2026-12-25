import { useState } from "react";
import { useSaveCategory } from "../../../services/categoryApi";
import { Sheet } from "../../../shared/components/Sheet";

const groups = ["Fixed Needs", "Variable Wants", "Savings & Investments", "Annual/Irregular"];

export function AddCategory({ onClose, item, initialType = "Expense", onSaved }) {
  const [type, setType] = useState(item?.type ?? initialType);
  const [group, choose] = useState(item?.type === "Expense" ? item.group : groups[0]);
  const add = useSaveCategory();
  function submit(event) {
    event.preventDefault();
    const name = new FormData(event.currentTarget).get("name").trim();
    add.mutate({ id: item?._id, category: { name, type, group: type === "Income" ? "Income" : group } }, { onSuccess: () => { onSaved?.(type); onClose(); } });
  }
  return <Sheet title={item ? "Edit category" : "New category"} onClose={onClose}>
    <form className="fp-stack" onSubmit={submit}>
      <div className="fp-switch">{["Expense", "Income"].map(key =>
        <button key={key} type="button" aria-pressed={type === key} onClick={() => setType(key)}>{key}</button>,
      )}</div>
      <label className="fp-field">Category name
        <input defaultValue={item?.name} name="name" required maxLength={80} pattern=".*\S.*" placeholder="Category Name (e.g., Groceries)" />
      </label>
      {type === "Expense" && <div className="fp-options-grid">
        {[...new Set([...groups, group])].map(name => <button key={name} type="button" aria-pressed={group === name} onClick={() => choose(name)}>{name}</button>)}
      </div>}
      {add.error && <p role="alert">{add.error.message}</p>}
      <button className="primary" disabled={add.isPending}>{item ? "Save category" : "Add Category"}</button>
    </form>
  </Sheet>;
}
