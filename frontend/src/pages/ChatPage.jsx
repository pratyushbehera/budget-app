import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  ArrowLeft, ArrowUp, CalendarClock, GitCompare, PieChart, Receipt, Square, SquarePen, TrendingDown, Trophy, Users, Wallet,
} from "lucide-react";
import { ChatMessage } from "../features/chat/components/ChatMessage";
import { useChat } from "../features/chat/hooks/useChat";
import { DateRangePicker } from "../shared/components/DateRangePicker";

const OVERSPENT = ["Where did I overspend?", TrendingDown];
const COMPARE = ["Compare with the previous month", GitCompare];
const BILLS = ["Which bills are due?", CalendarClock];
const BIGGEST = ["What were my biggest expenses?", Receipt];
const TOP = ["My top 3 categories", Trophy];

// Starting questions follow the page the chat was opened from.
const STARTERS = {
  Home: [OVERSPENT, TOP, BILLS, ["How much is in my accounts?", Wallet]],
  Activity: [BIGGEST, TOP, COMPARE, ["Summarise my income", Wallet]],
  Plan: [OVERSPENT, ["How much of my budget is left?", PieChart], BILLS, COMPARE],
  Groups: [["What was my share of group expenses?", Users], BIGGEST, TOP, COMPARE],
};

export default function ChatPage() {
  const { state } = useLocation();
  const navigate = useNavigate();
  const page = state?.page;
  const { messages, busy, send, stop, clear } = useChat(page);
  const [input, setInput] = useState("");
  const scrollRef = useRef(null);
  const threadRef = useRef(null);
  const following = useRef(true);
  const inputRef = useRef(null);

  // Follow the reply as it is typed out, unless the reader has scrolled up.
  useEffect(() => {
    const box = scrollRef.current;
    const observer = new ResizeObserver(() => {
      if (following.current) box.scrollTop = box.scrollHeight;
    });
    observer.observe(threadRef.current);
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  // Only the app's own links set state, so without it there is no FinPal page to go back to.
  const back = () => (state ? navigate(-1) : navigate("/dashboard", { replace: true }));

  const submit = (text) => {
    if (busy || !text.trim()) return;
    following.current = true;
    setInput("");
    send(text);
  };
  const lastQuestion = messages.at(-2)?.text;

  return (
    <div className="fp-ui"><div className="fp-chat">
      <div className="fp-chat-top">
        <h1 className="sr-only">FinPal AI</h1>
        <button className="secondary" aria-label="Back" onClick={back}><ArrowLeft /></button>
        <DateRangePicker />
        <button className="secondary" aria-label="New chat" disabled={!messages.length}
          onClick={() => { clear(); inputRef.current?.focus(); }}><SquarePen /></button>
      </div>

      <div ref={scrollRef} className="fp-messages" role="log" aria-label="Conversation" aria-busy={busy} tabIndex={0}
        onScroll={({ currentTarget: box }) => {
          following.current = box.scrollHeight - box.scrollTop - box.clientHeight < 60;
        }}>
        <div ref={threadRef} className="fp-thread">
          {messages.map((message, i) => (
            <ChatMessage key={message.id} message={message}
              onRetry={message.failed && i === messages.length - 1 ? () => submit(lastQuestion) : undefined} />
          ))}

          {!messages.length && (
            <div className="fp-chat-start">
              <h2>What would you like to know?</h2>
              <p>I look up only what your question needs. The question and matching entries are sent to Google Gemini to write the reply.</p>
              <div className="fp-suggestions">
                {(STARTERS[page] || STARTERS.Home).map(([text, Icon]) => (
                  <button key={text} className="secondary" onClick={() => submit(text)}><Icon />{text}</button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <form className="fp-composer" onSubmit={(event) => { event.preventDefault(); submit(input); }}>
        <textarea
          ref={inputRef}
          aria-label="Your question"
          rows={1}
          maxLength={1000}
          value={input}
          onChange={event => setInput(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
            event.preventDefault();
            submit(input);
          }}
          placeholder={messages.length ? "Ask a follow-up" : "Ask about your money"}
          autoComplete="off"
          enterKeyHint="send"
        />
        {busy
          ? <button className="primary" type="button" aria-label="Stop" onClick={stop}><Square /></button>
          : <button className="primary" type="submit" aria-label="Send" disabled={!input.trim()}><ArrowUp /></button>}
      </form>
      <small className="fp-disclaimer">This is informational only, not financial advice.</small>
    </div></div>
  );
}
