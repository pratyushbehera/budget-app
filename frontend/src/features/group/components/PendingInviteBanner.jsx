import { ChevronRight, UserPlus } from "lucide-react";
import { useNavigate } from "react-router-dom";

export function PendingInviteBanner({ pendingCount }) {
  const navigate = useNavigate();
  return <div className="fp-ui">
    <button className="panel row" onClick={() => navigate("/groups")}>
      <span className="icon"><UserPlus /></span>
      <span className="description">{pendingCount} pending group {pendingCount === 1 ? "invite" : "invites"}
        <small>Review and respond</small>
      </span>
      <ChevronRight />
    </button>
  </div>;
}
