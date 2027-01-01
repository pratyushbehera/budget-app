import { Mail } from "lucide-react";
import { useGroupEmail, useSwitchGroupEmail } from "../../../services/groupApi";

/** The signed-in person's own choice. Other members can't see it. */
export function SummaryEmailSwitch({ groupId }) {
  const { data } = useGroupEmail(groupId);
  const change = useSwitchGroupEmail(groupId);
  if (typeof data?.on !== "boolean") return null;
  const on = change.isPending ? change.variables : data.on;
  return <div className="fp-ui fp-email-switch">
    <button className="panel row" role="switch" aria-checked={on} aria-label="Monthly summary email" disabled={change.isPending} onClick={() => change.mutate(!on)}>
      <Mail /><span className="flex-1 min-w-0">Monthly summary email<small>Skipped when everyone is settled</small></span><span className="fp-toggle" />
    </button>
    {change.error && <p role="alert">Couldn’t change the summary email. {change.error.message}</p>}
  </div>;
}
