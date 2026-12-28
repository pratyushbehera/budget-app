import { CircleCheck } from "lucide-react";

export function AuthDone({ title, children }) {
  return <div className="fp-auth-done" role="status">
    <CircleCheck />
    <h3>{title}</h3>
    {children}
  </div>;
}
