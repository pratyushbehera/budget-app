import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Pencil, Trash2, UserPlus, Plus } from "lucide-react";
import { EditGroup } from "./EditGroup";
import { useDeleteGroup } from "../../../services/groupApi";
import InviteMember from "./InviteMember";
import { ConfirmSheet } from "../../../shared/components/ConfirmSheet";
import { AddTransaction } from "../../transactions/components/AddTransaction";

export default function GroupHeader({ group, isAdmin }) {
  const [sheet, open] = useState(null);
  const navigate = useNavigate();
  const remove = useDeleteGroup(group._id);
  const close = () => { open(null); remove.reset(); };
  return <div className="fp-ui fp-stack">
    <div className="fp-group-title">
      <div><h1>{group.name}</h1>{group.description && <p>{group.description}</p>}</div>
      {isAdmin && <button aria-label="Edit group" onClick={() => open("edit")}><Pencil /></button>}
      {isAdmin && <button aria-label="Delete group" onClick={() => open("delete")}><Trash2 /></button>}
    </div>
    <div className="fp-actions">
      <button className="primary" onClick={() => open("add")}><Plus />Add Transaction</button>
      {isAdmin && <button className="secondary" onClick={() => open("invite")}><UserPlus />Invite</button>}
    </div>
    {sheet === "delete" && <ConfirmSheet title="Delete group?" action="Delete group" onClose={close} request={remove}
      onConfirm={() => remove.mutate(undefined, { onSuccess: () => navigate("/groups", { replace: true }) })}>
      Everyone will lose access to “{group.name}” and its balances. This cannot be undone.
    </ConfirmSheet>}
    {sheet === "edit" && <EditGroup group={group} onClose={close} />}
    {sheet === "invite" && <InviteMember groupId={group._id} onClose={close} />}
    {sheet === "add" && <AddTransaction groupId={group._id} onClose={close} />}
  </div>;
}
