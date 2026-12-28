import { useState } from "react";
import { format, parseISO } from "date-fns";
import { CalendarDays, ChevronRight } from "lucide-react";
import { useBills, useClassifyBill } from "../../../services/recurringApi";
import { Sheet } from "../../../shared/components/Sheet";
import { BillPayment } from "./BillPayment";
import { formatCurrency } from "../../../shared/utils/formatCurrency";

const total = rows => formatCurrency(rows.reduce((sum, item) => sum + item.paise, 0) / 100);
const dateLabel = day => format(parseISO(day), "d MMM");

export function Bills({ month, userId }) {
  const { data, isLoading, error, refetch } = useBills(month, userId);
  const update = useClassifyBill();
  const [open, setOpen] = useState(false);
  const [subscriptions, filter] = useState(false);
  const items = data?.items || [];
  const plans = items.filter(row => row.subscription);
  const rows = subscriptions ? plans : items;
  const next = items[0];

  return <div className="fp-ui">
    <button className="panel row w-full text-left" onClick={() => setOpen(true)} aria-haspopup="dialog">
      <CalendarDays />
      <span className="flex-1 min-w-0 mx-3"><b>Bills &amp; subscriptions</b>
        <small>{isLoading ? "Checking schedule…" : error ? "Schedule unavailable" :
          !next ? "No bills due" : next.dueDate < data.today ? `Overdue · ${dateLabel(next.dueDate)}` :
            `Next due · ${dateLabel(next.dueDate)}`}</small>
      </span>
      {data && <b>{total(items)}</b>}<ChevronRight />
    </button>
    {open && <Sheet title="Bills &amp; subscriptions" onClose={() => setOpen(false)}>
      <div className="fp-stack">
        {error ? <button onClick={() => refetch()}>Retry loading bills</button> : isLoading ? <p>Checking schedule…</p> : <>
          <div className="panel grid gap-2">
            <small>{format(parseISO(month), "MMMM yyyy")} · Still to pay</small>
            <strong>{total(items)}</strong>
            <small>{total(plans)} in subscriptions · {items.length} scheduled {items.length === 1 ? "payment" : "payments"}</small>
          </div>
          <div className="fp-switch">
            <button aria-pressed={!subscriptions} onClick={() => filter(false)}>All bills</button>
            <button aria-pressed={subscriptions} onClick={() => filter(true)}>Subscriptions</button>
          </div>
          {!rows.length && <p>{subscriptions ? "No subscriptions due this month." :
            "No bills due this month. To schedule one, add an expense and choose Repeat."}</p>}
          {rows.map(row => <div key={row.ruleId + row.dueDate} className="panel grid gap-2 min-w-0 [overflow-wrap:anywhere]">
            <small>{dateLabel(row.dueDate)} · {row.dueDate < data.today ? "Overdue" :
              row.dueDate === data.today ? "Due today" : "Upcoming"} · {row.frequency}</small>
            <div className="flex justify-between gap-3"><b>{row.title}</b><b>{formatCurrency(row.paise / 100)}</b></div>
            {row.shared && <small>Your share</small>}
            <BillPayment bill={row} today={data.today} />
            <label className="min-h-11">Track as subscription
              <input type="checkbox" className="size-5 accent-emerald-600" checked={row.subscription} disabled={update.isPending}
                aria-label={`Subscription for ${row.title} on ${row.dueDate}`}
                onChange={e => update.mutate({ ruleId: row.ruleId, subscription: e.target.checked })} />
            </label>
          </div>)}
          {update.error && <p role="alert">{update.error.message}</p>}
          <small>Bills you add to transactions, approve on Home or skip leave this list. When enabled, reminders arrive the day before and on the due date.</small>
        </>}
      </div>
    </Sheet>}
  </div>;
}
