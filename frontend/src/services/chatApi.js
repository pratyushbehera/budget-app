const API_BASE_URL = import.meta.env.VITE_BACKEND_URL || "";

// Yields { type: "lookup" | "text" | "error", text } as the reply arrives, one JSON object per line.
export async function* streamChat({ query, history, view }, signal) {
  const token = localStorage.getItem("auth-token");
  const response = await fetch(`${API_BASE_URL}/api/ai/chat`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/x-ndjson",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ query, history, view }),
    signal,
  });

  if (response.status === 401 && token && token === localStorage.getItem("auth-token")) {
    localStorage.removeItem("auth-token");
    window.dispatchEvent(new Event("finpal:expired"));
  }
  if (!response.ok) {
    const { message } = await response.json().catch(() => ({}));
    yield { type: "error", text: message || "The assistant couldn’t reply. Try again." };
    return;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let rest = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) return;
    const lines = (rest + decoder.decode(value, { stream: true })).split("\n");
    rest = lines.pop();
    for (const line of lines) yield JSON.parse(line);
  }
}
