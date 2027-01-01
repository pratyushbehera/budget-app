import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useAccounts } from "../../../services/accountApi";
import { useContributions, useGoalAction } from "../../../services/goalApi";
import { ConfirmSheet } from "../../../shared/components/ConfirmSheet";
import { Sheet } from "../../../shared/components/Sheet";
import { ShowMore } from "../../../shared/components/ShowMore";
import { formatCurrency } from "../../../shared/utils/formatCurrency";
import { ContributionForm } from "./ContributionForm";
import { GoalForm } from "./GoalForm";
import { GoalProgress } from "./GoalProgress";

const dayName = date => new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

export function GoalDetails({ goal, onClose }) {
  const { data: entries = [], isLoading, error, refetch } = useContributions(goal._id);
  const { data: accounts = [] } = useAccounts();
  const remove = useGoalAction();
  // What is open on top: { add }, { edit }, { entry }, { removing: entry } or { deleting }.
  const [open, setOpen] = useState({});
  const close = () => { remove.reset(); setOpen({}); };
  const names = new Map(accounts.map(account => [account._id, account.name]));
  const { removing, deleting } = open;

  function confirm() {
    const path = deleting ? `/${goal._id}` : `/${goal._id}/contributions/${removing._id}`;
    remove.mutate({ method: "del", path }, { onSuccess: deleting ? onClose : close });
  }

  return <>
    <Sheet title={goal.name} onClose={onClose}>
      <div className="fp-stack">
        <GoalProgress goal={goal} savedPaise={goal.savedPaise} label="Progress" />
        <button className="primary" onClick={() => setOpen({ add: true })}><Plus />Add money</button>
        <div className="fp-actions">
          <button className="secondary" onClick={() => setOpen({ edit: true })}>Edit goal</button>
          <button className="secondary" onClick={() => setOpen({ deleting: true })}>Delete goal</button>
        </div>
        <div>
          <h2>Contributions</h2>
          {isLoading ? <p>Loading contributions…</p> : error ? <button className="secondary" onClick={() => refetch()}>Retry loading contributions</button> :
            !entries.length ? <p>Nothing added yet.</p> :
              <ShowMore items={entries} label="contributions">{shown => shown.map(entry => {
                const amount = formatCurrency(entry.amountPaise / 100);
                return <div className="row fp-contribution" key={entry._id}>
                  <button onClick={() => setOpen({ entry })} aria-label={`Edit ${amount} from ${dayName(entry.date)}`}>
                    <strong>{amount}</strong>
                    <small>{dayName(entry.date)}{entry.move && ` · ${names.get(entry.move.from) || "Account"} → ${names.get(entry.move.to) || "Account"}`}</small>
                  </button>
                  <button aria-label={`Remove ${amount} from ${dayName(entry.date)}`} onClick={() => setOpen({ removing: entry })}><Trash2 /></button>
                </div>;
              })}</ShowMore>}
        </div>
      </div>
    </Sheet>
    {open.edit && <GoalForm goal={goal} onClose={close} />}
    {(open.add || open.entry) && <ContributionForm goal={goal} entry={open.entry} onClose={close} />}
    {(removing || deleting) && <ConfirmSheet title={deleting ? "Delete goal?" : "Remove contribution?"} action={deleting ? "Delete" : "Remove"}
      request={remove} onConfirm={confirm} onClose={close}>
      {deleting ? "This deletes the goal and its contribution history. Your accounts and their transfers stay as they are." :
        removing.move ? "This also reverses the transfer and restores both account balances." : "The goal’s progress goes down by this amount."}
    </ConfirmSheet>}
  </>;
}
