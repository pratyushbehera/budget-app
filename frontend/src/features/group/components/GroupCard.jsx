import { useNavigate } from "react-router-dom";
import { Users, ChevronRight } from "lucide-react";

export default function GroupCard({ group, isAdmin }) {
  const navigate = useNavigate();
  const count = group.members.filter(m => m.status === "accepted").length;
  return <div className="fp-ui">
    <button className="panel row" onClick={() => navigate(`/groups/${  group._id}`)}>
      <span className="icon"><Users /></span>
      <span className="description">{group.name}
        <small>{count} {count === 1 ? "member" : "members"} · {isAdmin ? "Administrator" : "Member"}</small>
        {group.description && <small>{group.description}</small>}
      </span>
      <ChevronRight />
    </button>
  </div>;
}
