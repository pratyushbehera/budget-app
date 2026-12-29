import { useCallback, useEffect, useRef } from "react";
import { useDispatch, useSelector } from "react-redux";
import { streamChat } from "../../../services/chatApi";
import { ask, clearChat, finish, receive } from "../chatSlice";

const RECENT = 8;

export function useChat(page) {
  const dispatch = useDispatch();
  const messages = useSelector(state => state.chat.messages);
  const { dateMode, selectedMonth, startDate, endDate } = useSelector(state => state.app);
  const running = useRef(null);
  const stop = useCallback(() => running.current?.abort(), []);
  useEffect(() => stop, [stop]);

  const send = async (text) => {
    const query = text.trim();
    if (!query || running.current) return;
    const id = crypto.randomUUID();
    const controller = new AbortController();
    running.current = controller;
    // A failed reply has no answer to refer back to, so leave out its question too.
    const history = messages
      .filter((message, i) => !message.failed && !messages[i + 1]?.failed)
      .slice(-RECENT).map(message => ({ from: message.from, text: message.text.slice(0, 2000) }));
    const view = { page, ...(dateMode === "month" ? { month: selectedMonth } : { startDate, endDate }) };
    dispatch(ask({ id, text: query }));
    try {
      for await (const event of streamChat({ query, history, view }, controller.signal))
        dispatch(receive({ id, event }));
    } catch {
      if (!controller.signal.aborted)
        dispatch(receive({ id, event: { type: "error", text: "Connection lost. Check your internet and try again." } }));
    } finally {
      running.current = null;
      dispatch(finish(id));
    }
  };

  const clear = () => {
    stop();
    dispatch(clearChat());
  };

  return { messages, busy: !!messages.at(-1)?.pending, send, stop, clear };
}
