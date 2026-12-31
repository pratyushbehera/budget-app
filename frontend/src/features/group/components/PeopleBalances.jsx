import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { useSharedBalances } from "../../../services/groupApi";
import { formatCurrency } from "../../../shared/utils/formatCurrency";
import { SettleAllSheet } from "./SettleAllSheet";

const money = paise => formatCurrency(Math.abs(paise) / 100);
const total = (people, sign) => people.reduce((sum, person) => sum + Math.max(0, sign * person.netPaise), 0);

/** One balance per person, added up over every group they share with the signed-in user. */
export function PeopleBalances({ userId }) {
  const { data, error, refetch } = useSharedBalances(userId);
  const [open, setOpen] = useState(null);
  if (error && !data) return <div className="fp-ui"><button className="secondary" onClick={() => refetch()}>Retry loading balances</button></div>;
  const people = data?.people || [];
  const review = data?.review || [];
  const person = people.find(item => item.id === open);
  if (!people.length && !review.length) return null;
  return <section className="fp-ui fp-stack" aria-label="Balances with people">
    <h2>Between you and others</h2>
    <div className="panel">
      {!!people.length && <div className="grid grid-cols-2 gap-3 pb-3">
        <div><small>You owe</small><strong className="block">{money(total(people, -1))}</strong></div>
        <div><small>You get</small><strong className="block positive">{money(total(people, 1))}</strong></div>
      </div>}
      {people.map(item => <button key={item.id} className="row" onClick={() => setOpen(item.id)}>
        <span className="fp-initial">{item.name.charAt(0).toUpperCase()}</span>
        <span className="flex-1 min-w-0">{item.name}
          <small>{item.netPaise < 0 ? "You owe" : item.netPaise ? "Owes you" : "Cancels out"} · {item.groups.length} {item.groups.length === 1 ? "group" : "groups"}</small>
        </span>
        <strong className={item.netPaise > 0 ? "positive" : undefined}>{money(item.netPaise)}</strong>
        <ChevronRight />
      </button>)}
      {!!review.length && <small className="block pt-3">Not included, because some shares don’t add up: {review.map(group => group.name).join(", ")}. Open the group to fix them.</small>}
    </div>
    {person && <SettleAllSheet person={person} review={review} onClose={() => setOpen(null)} />}
  </section>;
}
