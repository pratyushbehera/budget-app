import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Pencil, Trash2, UserPlus, Plus, QrCode, FileDown } from "lucide-react";
import { EditGroup } from "./EditGroup";
import { useDeleteGroup } from "../../../services/groupApi";
import { useGroupExport } from "../hooks/useGroupExport";
import { JoinCode } from "./JoinCode";
import InviteMember from "./InviteMember";
import { ConfirmSheet } from "../../../shared/components/ConfirmSheet";
import { AddTransaction } from "../../transactions/components/AddTransaction";

export default function GroupHeader({ group, isAdmin }) {
  const [sheet, open] = useState(null);
  const navigate = useNavigate();
  const remove = useDeleteGroup(group._id);
  const pdf = useGroupExport(group._id);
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
    <div className="fp-actions">
      <button className="secondary" onClick={() => open("code")}><QrCode />QR code</button>
      <button className="secondary" disabled={pdf.isPending} onClick={() => pdf.mutate()}><FileDown />{pdf.isPending ? "Creating…" : "Export PDF"}</button>
    </div>
    {sheet === "delete" && <ConfirmSheet title="Delete group?" action="Delete group" onClose={close} request={remove}
      onConfirm={() => remove.mutate(undefined, { onSuccess: () => navigate("/groups", { replace: true }) })}>
      Everyone will lose access to “{group.name}” and its balances. This cannot be undone.
    </ConfirmSheet>}
    {sheet === "edit" && <EditGroup group={group} onClose={close} />}
    {sheet === "invite" && <InviteMember groupId={group._id} onClose={close} />}
    {sheet === "code" && <JoinCode group={group} isAdmin={isAdmin} onClose={close} />}
    {sheet === "add" && <AddTransaction groupId={group._id} onClose={close} />}
  </div>;
}
