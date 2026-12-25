import { useState } from "react";
import { useSelector } from "react-redux";
import { Pencil, Plus, Trash2 } from "lucide-react";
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
                <div className="fp-person" key={item._id}>
                  <div>{item.name}<small className="block">{item.group}</small></div>
                  <button aria-label={`Edit ${item.name}`} onClick={() => setAdding(item)}><Pencil /></button>
                  <button aria-label={`Delete ${item.name}`} onClick={() => setTarget(item)}>
                    <Trash2 size={18} className="shrink-0" />
                  </button>
                </div>,
              )}
            </section>;
          })}
        </div>}
    </div>
    {adding && <AddCategory item={adding === true ? undefined : adding} onClose={() => setAdding(false)} />}
    {target && <DeleteCategory category={target} onClose={() => setTarget(null)} />}
  </>;
}
