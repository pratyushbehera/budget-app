import { useState, useRef, useEffect } from "react";
import { useSelector } from "react-redux";
import { Lightbulb, PieChart, Send, TrendingDown, Trophy } from "lucide-react";
import ReactMarkdown from "react-markdown";
import { streamChatResponse } from "../services/chatApi";
import { useDashboard } from "../services/dashboardApi";

const PREDEFINED_QUESTIONS = [
  { text: "Where did I overspend?", Icon: TrendingDown },
  { text: "Monthly budget summary", Icon: PieChart },
  { text: "How to save ₹5000?", Icon: Lightbulb },
  { text: "My top 3 categories", Icon: Trophy },
];

export default function ChatPage() {
  const selectedMonth = useSelector((state) => state.app.selectedMonth);
  const { data: dashboardData } = useDashboard({ month: selectedMonth });
  const { categoryPlanUsage } = dashboardData || {};

  const [messages, setMessages] = useState([
    {
      id: "welcome",
      from: "ai",
      text: "Hello! I'm your FinPal AI assistant. How can I help you with your finances today?",
    },
  ]);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const scrollRef = useRef(null);
  const token = localStorage.getItem("auth-token");

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const streamAIMessage = async (query) => {
    if (!query.trim()) return;

    const userMsg = { id: crypto.randomUUID(), from: "user", text: query };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setIsStreaming(true);

    let aiText = "";
    const aiMsgSlot = { id: crypto.randomUUID(), from: "ai", text: "" };
    setMessages((prev) => [...prev, aiMsgSlot]);

    try {
      const generator = streamChatResponse(query, categoryPlanUsage, token);
      for await (const chunk of generator) {
        aiText += chunk;
        setMessages((prev) => {
          const updated = [...prev];
          updated[updated.length - 1] = { ...aiMsgSlot, text: aiText };
          return updated;
        });
      }
    } catch {
      setMessages((prev) => {
        const updated = [...prev];
        updated[updated.length - 1] = {
          ...aiMsgSlot,
          from: "ai",
          text: "I'm sorry, I encountered an error. Please try again.",
        };
        return updated;
      });
    } finally {
      setIsStreaming(false);
    }
  };

  const handleSend = (event) => {
    event.preventDefault();
    if (isStreaming) return;
    streamAIMessage(input);
  };

  return (
    <div className="fp-ui"><div className="fp-chat">
      <div className="heading"><h1>FinPal AI</h1></div>

      <div ref={scrollRef} className="fp-messages" role="log" aria-label="Conversation" aria-busy={isStreaming} tabIndex={0}>
        {messages.map((msg) => (
          <div key={msg.id} className="fp-message" data-from={msg.from}>
            {msg.text ? <ReactMarkdown>{msg.text}</ReactMarkdown> : <p className="fp-thinking">Thinking…</p>}
          </div>
        ))}

        {messages.length === 1 && (
          <div className="fp-suggestions">
            {PREDEFINED_QUESTIONS.map(({ text, Icon }) => (
              <button key={text} className="secondary" onClick={() => streamAIMessage(text)}>
                <Icon />{text}
              </button>
            ))}
          </div>
        )}
      </div>

      <form className="fp-composer" onSubmit={handleSend}>
        <input
          aria-label="Your question"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask anything about your budget..."
          autoComplete="off"
          enterKeyHint="send"
        />
        <button className="primary" type="submit" aria-label="Send" disabled={!input.trim() || isStreaming}><Send /></button>
      </form>
      <small className="fp-disclaimer">This is informational only, not financial advice.</small>
    </div></div>
  );
}
