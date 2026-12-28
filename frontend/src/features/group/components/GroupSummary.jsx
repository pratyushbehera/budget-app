import { useState } from "react";
import { useSelector } from "react-redux";
import { useGroupSummary, useSettleUp } from "../../../services/groupApi";
import { uid } from "../../../shared/utils/generateUid";
import { formatCurrency } from "../../../shared/utils/formatCurrency";
import { useToast } from "../../../contexts/ToastContext";
import { Sheet } from "../../../shared/components/Sheet";
import { Landscape } from "../../../shared/components/Landscape";

export default function GroupSummary({ groupId }) {
  const { addToast } = useToast();
  const user = useSelector(s => s.auth.user);
  const { data, isLoading, error } = useGroupSummary(groupId);
  const settle = useSettleUp(groupId);
  const [payment, setPayment] = useState(null);
  if (isLoading || !user) return <p>Loading balances…</p>;
  if (error?.data?.review?.length) return <Review items={error.data.review} />;
  if (error || !data) return <p role="alert">{error?.message || "Group balances unavailable"}</p>;
  const net = data.rawBalances[user._id] ?? 0;
  const total = data.totalPaid.reduce((n, m) => n + Math.round(m.amount * 100), 0);
  const label = person => person.id === user._id ? "You" : person.name;
  function record() {
    settle.mutate({ settlements: {
      id: uid(), from: payment.from.id, to: payment.to.id, amount: payment.amount,
    } }, {
      onSuccess: () => {
        setPayment(null);
        addToast({ type: "success", title: "Payment recorded", message: "Balances updated." });
      },
    });
  }
  return <div className="fp-ui">
    <div className="hero">
      <Landscape />
      <span>{net < 0 ? "You owe" : net > 0 ? "You get" : "Your balance"}</span>
      <strong>{net ? formatCurrency(Math.abs(net)) : "Settled"}</strong>
      <div className="meter"><div>Group expenses <span>{formatCurrency(total / 100)}</span></div></div>
    </div>
    <details className="fp-more">
      <summary>Paid by each member</summary>
      {data.totalPaid.map(m => <div key={m.id} className="row">{label(m)}<strong>{formatCurrency(m.amount)}</strong></div>)}
    </details>
    {data.settlements.map(s => <div key={s.from.id + s.to.id} className="row flex-wrap">
      <span>{label(s.from)} → {label(s.to)}</span><strong>{formatCurrency(s.amount)}</strong>
      {s.from.id === user._id && <button onClick={() => { settle.reset(); setPayment(s); }}>Settle</button>}
    </div>)}
    {payment && <Sheet title="Record settlement" onClose={() => setPayment(null)}>
      <p>Confirm you already paid {payment.to.name} {formatCurrency(payment.amount)}. This updates group balances only.</p>
      {settle.error && <p role="alert">{settle.error.message}</p>}
      <button className="primary" disabled={settle.isPending} onClick={record}>Confirm payment</button>
    </Sheet>}
  </div>;
}

function Review({ items }) {
  return <div className="fp-ui">
    <div className="panel">
      <h2>Balance on hold</h2>
      <p>The shares below don’t add up to the amount paid. The payer can open each one in Activity and edit the split. The balance returns once they match.</p>
      {items.map(item => <div key={item.id} className="row">
        <span className="flex-1 min-w-0">{item.notes || "Group expense"}
          <small>{item.payer} paid · {item.date}</small>
          <small>{item.allocated ? `Shares add up to ${formatCurrency(item.allocated)}` : "No valid shares"}</small>
        </span>
        <strong>{formatCurrency(item.amount)}</strong>
      </div>)}
    </div>
  </div>;
}
