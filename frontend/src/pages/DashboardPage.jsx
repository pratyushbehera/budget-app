import { LoadingPage } from "../shared/components/LoadingPage";
import { MonthlyReport } from "../features/dashboard/components/MonthlyReport";
import { lazy, Suspense, useState } from "react";
import { useSelector } from "react-redux";
import { useNavigate, useOutletContext } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { useDashboard } from "../services/dashboardApi";
import { usePlan } from "../services/planApi";
import { useAccounts } from "../services/accountApi";
import { useTransaction } from "../services/transactionApi";
import { usePendingRecurring } from "../services/recurringApi";
import { AccountCards } from "../features/accounts/components/AccountCards";
import { PendingInviteBanner } from "../features/group/components/PendingInviteBanner";
import { PendingRecurringCard } from "../features/recurring/components/PendingRecurringCard";
import { CategorySpendChart } from "../features/dashboard/components/CategorySpendChart";
import { Landscape } from "../shared/components/Landscape";
import { DateRangePicker } from "../shared/components/DateRangePicker";
import { ActivityRow } from "../features/transactions/components/ActivityRow";
import { formatCurrency } from "../shared/utils/formatCurrency";
import { Bills } from "../features/recurring/components/Bills";
import { Sheet } from "../shared/components/Sheet";

const MonthlySpendCard = lazy(() => import("../features/dashboard/components/MonthlySpendChart")
  .then(module => ({ default: module.MonthlySpendCard })));

export default function DashboardPage() {
  const navigate = useNavigate();
  const { hidden, add } = useOutletContext();
  const [detail, setDetail] = useState(null);
  const [charts, setCharts] = useState(false);
  const { selectedMonth: month, startDate, endDate, dateMode } = useSelector(s => s.app);
  const categories = useSelector(s => s.category.category) || [];
  const groups = useSelector(s => s.group.groups) || [];
  const user = useSelector(s => s.auth.user);
  const { data, isLoading, error, refetch } = useDashboard({ month, startDate, endDate });
  const history = useTransaction({ month, startDate, endDate, limit: 5 });
  const plan = usePlan();
  const { data: accounts = [] } = useAccounts();
  const { data: recurring = [] } = usePendingRecurring();
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata" }).format(new Date());
  const pending = recurring.filter(r => r.status === "pending" && r.dueDate <= today);
  const invites = groups.filter(g => g.members.some(m => m.email === user?.email && m.status === "pending"));
  const format = n => hidden ? "••••" : formatCurrency(n);
  const budget = dateMode === "month" ? data?.report?.budget ?? categories.filter(c => c.type === "Expense")
    .reduce((n, c) => n + Math.round(Number(plan.data?.[c.name] || 0) * 100), 0) : 0;
  const spent = Math.round((data?.overview?.totalExpense || 0) * 100);
  const remaining = budget - spent;
  const label = budget ? (remaining < 0 ? "Over budget" : "Left to spend") : "Total spent";
  if (isLoading || plan.isLoading) return <LoadingPage page="dashboard" />;

  return <>
    <div className="fp-ui">
      <article className="home">
        <div className="overview">
          {error ?
            <button onClick={() => refetch()}>Retry loading overview</button> :
            <button className="hero" onClick={() => navigate("/plan")}>
              <Landscape /><span>{label}</span>
              <strong>{format((budget ? Math.abs(remaining) : spent) / 100)}</strong>
              <div className="meter">
                {budget > 0 ? <>
                  <progress max={budget} value={spent} aria-label="Budget used" />
                  <div>{Math.round(spent / budget * 100)}% used <span>{format(budget / 100)} budget</span></div>
                </> : <div>{dateMode !== "month" ? "View monthly plan" : plan.error ? "Plan unavailable" : "Set a monthly budget"} <ChevronRight /></div>}
              </div>
            </button>}
          <AccountCards hidden={hidden} format={format} />
        </div>
        <div className="recent">
          <div className="heading"><h2>Recent activity</h2>
            <button onClick={() => navigate("/transactions")}>View all <ChevronRight /></button>
          </div>
          {history.isLoading ? <p>Loading activity…</p> : history.error ?
            <button onClick={() => history.refetch()}>Retry loading activity</button> :
            !history.data?.length ? <button className="row" onClick={add}>No activity yet. Add a transaction</button> :
              history.data.map(tx => <ActivityRow key={tx.id} tx={tx} accounts={accounts}
                categories={categories} format={format} onClick={setDetail} />)}
        </div>
      </article>
    </div>
    {!hidden && dateMode === "month" && data?.report && <MonthlyReport key={month} month={month} report={data.report} overview={data.overview} />}
    <div className="fp-tools"><DateRangePicker /></div>
    {!hidden && dateMode === "month" && <Bills key={month} month={month} userId={user?._id} />}
    {!hidden && pending.length > 0 && <PendingRecurringCard items={pending} />}
    {invites.length > 0 && <PendingInviteBanner pendingCount={invites.length} />}
    {!hidden && data?.overview && <details className="fp-more" onToggle={event => setCharts(event.currentTarget.open)}>
      <summary>Income, savings and spending trends</summary>
      <div className="fp-ui"><div className="fp-amounts">
        {["totalIncome", "totalExpense", "savings"].map((key, i) =>
          <div key={key}><small>{["Income", "Expenses", "Savings"][i]}</small>{format(data.overview[key])}</div>,
        )}
        <div><small>Top category</small>{data.overview.topCategory}</div>
      </div></div>
      <div className="grid gap-4 mt-4 lg:grid-cols-4">
        {charts && data.monthlyTrend && <Suspense fallback={<p>Loading trends…</p>}><MonthlySpendCard monthlyTrend={data.monthlyTrend} /></Suspense>}
        <CategorySpendChart data={data.categoryPlanUsage} />
      </div>
    </details>}
    {detail && <Sheet title={detail.notes || detail.category} onClose={() => setDetail(null)}>
      <p>{detail.date} · {detail.category}</p><h2>{format(detail.amount)}</h2>
      {detail.groupId && <p>Your share of {format(detail.groupAmount)}</p>}
      <button className="primary" onClick={() => navigate(detail.groupId ? `/groups/${  detail.groupId}` : "/transactions")}>View {detail.groupId ? "group" : "activity"}</button>
    </Sheet>}
  </>;
}
