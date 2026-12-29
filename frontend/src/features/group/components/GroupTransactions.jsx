import { useSelector } from "react-redux";
import { useGroupTransactions } from "../../../services/groupApi";
import { ShowMore } from "../../../shared/components/ShowMore";
import { formatCurrency } from "../../../shared/utils/formatCurrency";

export default function GroupTransactions({ group, groupId }) {
  const { data = [], isLoading, error, refetch } = useGroupTransactions(groupId);
  const user = useSelector(s => s.auth.user);
  const name = id => id === user?._id ? "You" :
    group.members.find(m => m.userId?._id === id)?.userId?.firstName;
  return <div className="fp-ui">
    <div className="panel">
      <h2>Shared activity</h2>
      {isLoading ? <p>Loading…</p> : error ? <button onClick={() => refetch()}>Retry loading activity</button> :
        !data.length && <p>No expenses yet. Tap Add to split the first one.</p>}
      <ShowMore items={data} label="expenses">{shown => shown.map(tx => {
        const settlement = tx.kind === "settlement" || (!tx.kind && tx.category === "Settlement" && tx.notes === "Settlement between members");
        const payer = name(tx.paidBy || tx.userId) || "Former member";
        return <details className="fp-more" key={tx.id}>
          <summary>{settlement ? tx.reversedAt ? "Reversed settlement" : "Settlement" : tx.notes || "Group expense"} · {formatCurrency(tx.amount)}
            <small>{payer} paid · {tx.date}</small>
          </summary>
          {tx.splitDetails.map(s => <div className="row" key={s._id || s.userId || s.email}>
            {name(s.userId) || s.email || "Former member"}
            <strong>{formatCurrency(s.shareAmount)}</strong>
          </div>)}
        </details>;
      })}</ShowMore>
    </div>
  </div>;
}
