import { useParams } from "react-router-dom";
import { useEmailLink, useSwitchEmailLink } from "../services/groupApi";
import { StatusPage } from "../shared/components/StatusPage";

// Opened from an email, often signed out. Mail scanners open links too, so nothing changes until a tap.
export default function UnsubscribePage() {
  const { token } = useParams();
  const { data, isLoading, error, refetch } = useEmailLink(token);
  const change = useSwitchEmailLink(token);
  const home = <a className="secondary" href="/">Go to FinPal</a>;
  if (isLoading) return <StatusPage label="Group summary" title="One moment…" message="Checking your link." />;
  if (!data) return <StatusPage label="Group summary" title="Couldn’t open this link" message={error?.message}>
    {error?.status !== 404 && <button className="primary" onClick={() => refetch()}>Try again</button>}
    {home}
  </StatusPage>;
  return <StatusPage label="Group summary" title={data.on ? "Stop this email?" : "You’re unsubscribed"}
    message={data.on ? `You’ll stop getting the monthly summary for “${data.name}”. Other groups and members aren’t affected.` :
      `You won’t get the monthly summary for “${data.name}” any more.`}>
    {change.error && <p role="alert">{change.error.message}</p>}
    <button className={data.on ? "primary" : "secondary"} disabled={change.isPending} onClick={() => change.mutate(!data.on)}>
      {data.on ? "Unsubscribe" : "Turn it back on"}</button>
    {home}
  </StatusPage>;
}
