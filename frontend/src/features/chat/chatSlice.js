import { createSlice } from "@reduxjs/toolkit";

// Kept in memory only: it survives moving between pages and is cleared on reload and logout.
const chatSlice = createSlice({
  name: "chat",
  initialState: { messages: [] },
  reducers: {
    ask: (state, { payload: { id, text } }) => {
      // Asking again replaces a reply that failed, with its question.
      if (state.messages.at(-1)?.failed) state.messages.splice(-2);
      state.messages.push(
        { id: `${id}-q`, from: "user", text },
        { id, from: "ai", text: "", lookups: [], pending: true },
      );
    },
    receive: (state, { payload: { id, event } }) => {
      const reply = state.messages.find(message => message.id === id);
      if (!reply) return;
      if (event.type === "text") reply.text += event.text;
      if (event.type === "lookup" && !reply.lookups.includes(event.text)) reply.lookups.push(event.text);
      if (event.type === "error") reply.failed = event.text;
    },
    finish: (state, { payload: id }) => {
      const reply = state.messages.find(message => message.id === id);
      if (!reply) return;
      reply.pending = false;
      if (!reply.text && !reply.failed) reply.failed = "Stopped.";
    },
    clearChat: (state) => { state.messages = []; },
  },
});

export const { ask, receive, finish, clearChat } = chatSlice.actions;
export default chatSlice.reducer;
