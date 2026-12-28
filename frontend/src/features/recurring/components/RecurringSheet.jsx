import { useState } from "react";
import { RotateCcw } from "lucide-react";
import {
  useDeleteRecurringRule, useEnableRecurringRule, useRecurringRules, useStopRecurringRule,
} from "../../../services/recurringApi";
import { useToast } from "../../../contexts/ToastContext";
import { ConfirmSheet } from "../../../shared/components/ConfirmSheet";
import { Sheet } from "../../../shared/components/Sheet";
import { ShowMore } from "../../../shared/components/ShowMore";
import { formatCurrency } from "../../../shared/utils/formatCurrency";

export function RecurringSheet({ onClose }) {
  const { data: rules = [], isLoading, error, refetch } = useRecurringRules();
  const enable = useEnableRecurringRule();
  const stop = useStopRecurringRule();
  const remove = useDeleteRecurringRule();
  const { addToast } = useToast();
  const [confirm, setConfirm] = useState(null);
  const stopping = confirm?.action === "stop";
  const request = stopping ? stop : remove;
  const ask = (action, rule) => { stop.reset(); remove.reset(); setConfirm({ action, rule }); };

  return <>
    <Sheet title="Recurring transactions" onClose={onClose}>
      <div className="fp-stack">
        {isLoading ? <p>Loading recurring transactions…</p> :
          error ? <button onClick={() => refetch()}>Retry loading recurring transactions</button> :
            !rules.length && <p>Nothing repeats yet.</p>}
        <ShowMore items={rules} step={10} label="rules">{shown => shown.map(rule =>
          <div key={rule._id} className="panel grid gap-3 min-w-0 [overflow-wrap:anywhere]">
            <div className="flex items-center gap-3">
              <span className="icon"><RotateCcw /></span>
              <span className="flex-1 min-w-0"><b>{rule.title}</b>
                <small className="capitalize">{rule.frequency} · {rule.isActive ? "Active" : "Stopped"}</small>
              </span>
              <b>{formatCurrency(rule.amount)}</b>
            </div>
            <div className="fp-actions">
              {rule.isActive ?
                <button className="secondary" aria-label={`Stop ${rule.title}`} onClick={() => ask("stop", rule)}>Stop</button> : <>
                  <button className="secondary" aria-label={`Delete ${rule.title}`} onClick={() => ask("delete", rule)}>Delete</button>
                  <button className="secondary" aria-label={`Enable ${rule.title}`} disabled={enable.isPending}
                    onClick={() => enable.mutate(rule._id, { onSuccess: () =>
                      addToast({ type: "success", title: "Recurring enabled", message: `${rule.title} will start again.` }) })}>Enable</button>
                </>}
            </div>
          </div>)}
        </ShowMore>
        {enable.error && <p role="alert">{enable.error.message}</p>}
        <small>To add one, tap Add and choose Repeat.</small>
      </div>
    </Sheet>
    {confirm && <ConfirmSheet title={stopping ? "Stop recurring?" : "Delete recurring rule?"}
      action={stopping ? "Stop" : "Delete"} request={request} onClose={() => setConfirm(null)}
      onConfirm={() => request.mutate(confirm.rule._id, { onSuccess: () => {
        addToast({ type: "success", title: stopping ? "Recurring stopped" : "Recurring deleted", message: confirm.rule.title });
        setConfirm(null);
      } })}>
      {stopping ? `“${confirm.rule.title}” will no longer repeat. Past transactions stay as they are.` :
        `“${confirm.rule.title}” will be removed permanently. This cannot be undone.`}
    </ConfirmSheet>}
  </>;
}
