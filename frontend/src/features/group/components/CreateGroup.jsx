import { Sheet } from "../../../shared/components/Sheet";
import { useCreateGroup } from "../../../services/groupApi";

export function GroupForm({ group, request, onClose }) {
  function submit(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const details = { name: data.get("name").trim(), description: data.get("description").trim() };
    request.mutate(group ? { group: details } : { ...details, members: [] }, { onSuccess: onClose });
  }
  return <Sheet title={group ? "Edit group" : "New group"} onClose={onClose}>
    <form className="fp-stack" onSubmit={submit}>
      <label className="fp-field">Group name
        <input name="name" defaultValue={group?.name} placeholder="Goa trip" required pattern=".*\S.*" />
      </label>
      <label className="fp-field">Description (optional)
        <textarea name="description" defaultValue={group?.description} rows={3} placeholder="What are you sharing?" />
      </label>
      {request.error && <p role="alert">{request.error.message}</p>}
      <button className="primary" disabled={request.isPending}>{group ? "Save changes" : "Create group"}</button>
    </form>
  </Sheet>;
}

export default function CreateGroup({ onClose }) {
  const request = useCreateGroup();
  return <GroupForm request={request} onClose={onClose} />;
}
