import { useState } from "react";
import { useSelector } from "react-redux";
import { Plus, Trash2 } from "lucide-react";
import { useCategory } from "../services/categoryApi";
import { AddCategory } from "../features/plan/components/AddCategory";
import { DeleteCategory } from "../features/plan/components/DeleteCategory";

export default function CategoryPage() {
  const userId = useSelector(state => state.auth.user?._id);
  const { data = [], isLoading, error, refetch } = useCategory(userId);
  const [adding, setAdding] = useState(false);
  const [target, setTarget] = useState(null);
  return <>
    <div className="fp-ui">
      <div className="heading">
        <h1>Categories</h1>
        <button onClick={() => setAdding(true)} aria-label="Add category"><Plus />Add</button>
      </div>
      {isLoading ? <p>Loading categories…</p> : error ?
        <button onClick={() => refetch()}>Retry loading categories</button> :
        <div className="grid gap-4 md:grid-cols-2 items-start">
          {["Expense", "Income"].map(type => {
            const list = data.filter(c => c.type === type);
            return <section key={type} className="panel min-w-0">
              <h2>{type} · {list.length}</h2>
              {!list.length && <p>No categories yet.</p>}
              {list.map(item =>
                <button className="row" key={item._id} aria-label={`Delete ${item.name}`} onClick={() => setTarget(item)}>
                  <span className="text-left [overflow-wrap:anywhere]">{item.name}<small className="block">{item.group}</small></span>
                  <Trash2 size={18} className="shrink-0" />
                </button>,
              )}
            </section>;
          })}
        </div>}
    </div>
    {adding && <AddCategory onClose={() => setAdding(false)} />}
    {target && <DeleteCategory category={target} onClose={() => setTarget(null)} />}
  </>;
}
