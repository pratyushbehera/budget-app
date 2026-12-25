import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useRemoveMember, useLeaveGroup } from "../../../services/groupApi";
import { ConfirmSheet } from "../../../shared/components/ConfirmSheet";
import MemberRow from "./MemberRow";

export default function GroupMembers({ members, owner, isAdmin, groupId }) {
  const [target, select] = useState(null);
  const navigate = useNavigate();
  const remove = useRemoveMember(groupId);
  const leave = useLeaveGroup(groupId);
  const request = target?.self ? leave : remove;
  const close = () => { select(null); request.reset(); };
  function confirm() {
    if (target.self) leave.mutate(null, { onSuccess: () => navigate("/groups", { replace: true }) });
    else remove.mutate({ memberId: target.id, email: target.email }, { onSuccess: close });
  }
  return <div className="fp-ui">
    <div className="panel fp-people">
      {members.map(member => <MemberRow key={member.email} {...{ member, owner, isAdmin }} onSelect={select} />)}
    </div>
    {target && <ConfirmSheet title={`${target.action}?`} action={target.action} onClose={close} request={request} onConfirm={confirm}>
      {target.self ? "You’ll lose access to this group." : `${target.name} · ${target.email}`}
    </ConfirmSheet>}
  </div>;
}
