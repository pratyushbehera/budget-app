import { useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Users } from "lucide-react";
import { useGroupByLink, useJoinGroup } from "../services/groupApi";
import { clearPendingJoin } from "../shared/utils/pendingJoin";

export default function JoinGroupPage() {
  const { token } = useParams();
  const navigate = useNavigate();
  const { data: group, isLoading, error, refetch } = useGroupByLink(token);
  const join = useJoinGroup(token);
  // Signed in now, so the next sign-in should go Home again.
  useEffect(clearPendingJoin, []);
  const open = ({ groupId }) => navigate(`/groups/${groupId}`, { replace: true });

  if (isLoading) return <p>Checking the link…</p>;
  if (!group) return <div className="fp-ui fp-stack">
    <h1>Couldn’t open this group</h1>
    <p role="alert">{error?.message}</p>
    {error?.status !== 404 && <button className="primary" onClick={() => refetch()}>Try again</button>}
    <button className="secondary" onClick={() => navigate("/groups", { replace: true })}>Go to Groups</button>
  </div>;
  return <div className="fp-ui fp-stack max-w-xl mx-auto">
    <h1>{group.joined ? "You’re already in this group" : "Join this group?"}</h1>
    <div className="panel [overflow-wrap:anywhere]">
      <div className="fp-person">
        <span className="icon"><Users /></span>
        <div><b>{group.name}</b>
          {group.description && <small>{group.description}</small>}
          <small>{group.members} {group.members === 1 ? "member" : "members"}{group.admin && ` · Run by ${group.admin}`}</small>
        </div>
      </div>
    </div>
    {group.joined ? <button className="primary" onClick={() => open(group)}>Open group</button> : <>
      <p>Members can see your name and email, and can split expenses with you.</p>
      {join.error && <p role="alert">{join.error.message}</p>}
      <div className="fp-actions">
        <button className="secondary" disabled={join.isPending} onClick={() => navigate("/groups", { replace: true })}>Not now</button>
        <button className="primary" disabled={join.isPending} onClick={() => join.mutate(undefined, { onSuccess: open })}>Join group</button>
      </div>
    </>}
  </div>;
}
