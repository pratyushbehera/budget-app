import { ArrowRightLeft, Bell, LogOut, Pencil, Receipt, Trash2, Undo2, UserMinus, UserPlus } from "lucide-react";
import { useSelector } from "react-redux";
import { useGroupActivity } from "../../../services/groupApi";
import { ShowMore } from "../../../shared/components/ShowMore";
import { formatCurrency } from "../../../shared/utils/formatCurrency";

const events = {
  invite: [UserPlus, data => `invited ${data.email}`],
  joined: [UserPlus, () => "joined with the group link"],
  transaction: [Receipt, data => `added an expense of ${formatCurrency(data.amount)}`],
  transaction_edited: [Pencil, () => "edited an expense"],
  transaction_deleted: [Trash2, data => `deleted an expense of ${formatCurrency(data.amount)}`],
  settle: [ArrowRightLeft, data => `settled ${formatCurrency(data.amount)}`],
  settle_reversed: [Undo2, data => `reversed a settlement of ${formatCurrency(data.amount)}`],
  removed: [UserMinus, () => "removed a member"],
  left: [LogOut, () => "left the group"],
};

export default function GroupActivityList({ groupId }) {
  const { data = [], isLoading, error, refetch } = useGroupActivity(groupId);
  const user = useSelector(s => s.auth.user);
  const actor = person => person?._id && person._id === user?._id ? "You" :
    person?.firstName || person?.email || "Former member";
  return <div className="fp-ui">
    <div className="panel">
      {isLoading ? <p>Loading history…</p> : error ? <button onClick={() => refetch()}>Retry loading history</button> :
        !data.length && <p>No updates yet.</p>}
      <ShowMore items={data} label="updates">{shown => shown.map(item => {
        const [Icon, describe] = events[item.type] || [Bell, () => "updated the group"];
        return <div className="row" key={item._id}>
          <span className="icon"><Icon /></span>
          <span className="flex-1 min-w-0">{actor(item.actorId)} {describe(item.data || {})}
            <small>{new Date(item.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</small>
          </span>
        </div>;
      })}</ShowMore>
    </div>
  </div>;
}
