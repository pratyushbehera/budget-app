import { UserPlus } from "lucide-react";
import { useAcceptInvite } from "../../../services/groupApi";

export function InviteCard({ group }) {
  const respond = useAcceptInvite();
  const inviter = group.members.find(m => m.userId === group.createdBy)?.email;
  return <div className="panel [overflow-wrap:anywhere]">
    <div className="fp-person">
      <span className="icon"><UserPlus /></span>
      <div><b>{group.name}</b>
        {group.description && <small>{group.description}</small>}
        {inviter && <small>Invited by {inviter}</small>}
      </div>
    </div>
    <div className="fp-actions">
      <button className="secondary" disabled={respond.isPending}
        onClick={() => respond.mutate({ groupId: group._id, reject: true })}>Decline</button>
      <button className="primary !mt-0" disabled={respond.isPending}
        onClick={() => respond.mutate({ groupId: group._id })}>Accept</button>
    </div>
    {respond.error && <p role="alert">{respond.error.message}</p>}
  </div>;
}
