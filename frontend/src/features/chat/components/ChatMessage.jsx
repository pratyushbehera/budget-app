import ReactMarkdown from "react-markdown";
import { RotateCcw } from "lucide-react";
import { Logo } from "../../../shared/components/Logo";
import { useTyped } from "../hooks/useTyped";

const list = new Intl.ListFormat("en", { type: "conjunction" });

// A note written by someone else could make the model add an address that leaks data when loaded or opened.
const BLOCKED = ["a", "img"];

// Hides half-typed bold marks, so "**₹4,2" reads as bold rather than showing asterisks.
function tidy(text) {
  const whole = text.replace(/\*+$/, "");
  return whole.split("**").length % 2 ? whole : `${whole.trimEnd()}**`;
}

function Reply({ message, onRetry }) {
  const { text, lookups, pending, failed } = message;
  const typed = useTyped(text, pending);
  const typing = typed.length < text.length;
  const checked = lookups.length > 0 && list.format(lookups);
  return (
    <div className="fp-message" data-from="ai">
      <Logo />
      <div className="fp-reply">
        {pending && !text && <p className="fp-thinking" role="status">{checked ? `Checking your ${checked}` : "Thinking"}</p>}
        {typed && <div className="fp-typed" data-typing={pending || typing}>
          <ReactMarkdown disallowedElements={BLOCKED} unwrapDisallowed>{typing ? tidy(typed) : typed}</ReactMarkdown>
        </div>}
        {failed && !typing && <p className="fp-failed" role="alert">{failed}</p>}
        {onRetry && failed && !typing && <button className="fp-retry" onClick={onRetry}><RotateCcw />Try again</button>}
        {!pending && !typing && text && checked && <small>Based on your {checked}</small>}
      </div>
    </div>
  );
}

export function ChatMessage({ message, onRetry }) {
  if (message.from === "user") return <div className="fp-message" data-from="user"><p>{message.text}</p></div>;
  return <Reply message={message} onRetry={onRetry} />;
}
