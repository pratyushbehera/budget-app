import ReactMarkdown from "react-markdown";
import { RotateCcw } from "lucide-react";
import { Logo } from "../../../shared/components/Logo";

const list = new Intl.ListFormat("en", { type: "conjunction" });

export function ChatMessage({ message, onRetry }) {
  const { from, text, lookups, pending, failed } = message;
  if (from === "user") return <div className="fp-message" data-from="user"><p>{text}</p></div>;

  const checked = lookups.length > 0 && list.format(lookups);
  return (
    <div className="fp-message" data-from="ai">
      <Logo />
      <div className="fp-reply">
        {pending && !text && <p className="fp-thinking" role="status">{checked ? `Checking your ${checked}` : "Thinking"}</p>}
        {text && <ReactMarkdown>{text}</ReactMarkdown>}
        {failed && <p className="fp-failed" role="alert">{failed}</p>}
        {onRetry && failed && <button className="fp-retry" onClick={onRetry}><RotateCcw />Try again</button>}
        {!pending && text && checked && <small>Based on your {checked}</small>}
      </div>
    </div>
  );
}
