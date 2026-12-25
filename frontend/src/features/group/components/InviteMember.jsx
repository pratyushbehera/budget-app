import { Sheet } from "../../../shared/components/Sheet";
import { useInviteMember } from "../../../services/groupApi";

export default function InviteMember({ groupId, onClose }) {
  const invite = useInviteMember(groupId);
  function submit(event) {
    event.preventDefault();
    const email = new FormData(event.currentTarget).get("email").trim().toLowerCase();
    invite.mutate({ email }, { onSuccess: onClose });
  }
  return <Sheet title="Invite member" onClose={onClose}>
    <form className="fp-stack" onSubmit={submit}>
      <label className="fp-field">Email address
        <input name="email" type="email" autoComplete="email" placeholder="friend@example.com" required />
      </label>
      <small>They can share expenses after accepting the invitation.</small>
      {invite.error && <p role="alert">{invite.error.message}</p>}
      <button className="primary" disabled={invite.isPending}>Send invitation</button>
    </form>
  </Sheet>;
}
