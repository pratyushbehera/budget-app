import { Sheet } from "./Sheet";

export function ConfirmSheet({ title, children, action, request, onConfirm, onClose }) {
  return <Sheet title={title} onClose={onClose}>
    <div className="fp-stack">
      <p>{children}</p>
      {request.error && <p role="alert">{request.error.message}</p>}
      <div className="fp-actions">
        <button className="secondary" disabled={request.isPending} onClick={onClose}>Cancel</button>
        <button className="danger" disabled={request.isPending} onClick={onConfirm}>{action}</button>
      </div>
    </div>
  </Sheet>;
}
