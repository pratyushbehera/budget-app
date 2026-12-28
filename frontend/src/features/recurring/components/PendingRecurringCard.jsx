import { RotateCcw } from "lucide-react";
import { ShowMore } from "../../../shared/components/ShowMore";
import { PendingRecurringRow } from "./PendingRecurringRow";

export function PendingRecurringCard({ items = [] }) {
  if (!items.length) return null;
  return <div className="fp-ui">
    <div className="panel">
      <div className="flex items-center gap-3">
        <span className="icon"><RotateCcw /></span>
        <span><b>Payments to approve</b><small>{items.length} recurring {items.length === 1 ? "payment is" : "payments are"} due</small></span>
      </div>
      <ShowMore items={items} step={3} label="payments">
        {shown => shown.map(item => <PendingRecurringRow key={item._id} item={item} />)}
      </ShowMore>
    </div>
  </div>;
}
