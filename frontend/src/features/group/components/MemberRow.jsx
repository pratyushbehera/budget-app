import { LogOut, UserMinus } from "lucide-react";
import { useSelector } from "react-redux";

export default function MemberRow({ member, owner, isAdmin, onSelect }) {
  const current = useSelector(s => s.auth.user?._id);
  const id = member.userId?._id || member.userId;
  const name = member.userId?.firstName || member.email.split("@")[0];
  const self = id === current;
  const action = self ? "Leave group" : member.status === "pending" ? "Cancel invite" : "Remove member";
  return <div className="fp-person">
    <span className="fp-initial">{name.charAt(0).toUpperCase()}</span>
    <div><b>{name}{self && " (you)"}</b><small>{member.email}</small></div>
    {id === owner ? <small className="fp-role">Admin</small> : <>
      {member.status === "pending" && <small>Pending</small>}
      {(self || isAdmin) && <button aria-label={self ? action : `${action} · ${name}`}
        onClick={() => onSelect({ id, email: member.email, self, action, name })}>
        {self ? <LogOut /> : <UserMinus />}
      </button>}
    </>}
  </div>;
}
