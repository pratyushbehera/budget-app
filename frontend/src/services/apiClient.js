const API_BASE_URL = import.meta.env.VITE_BACKEND_URL || "";

async function apiClient(path, options = {}) {
  if (!navigator.onLine && options.method !== "GET") throw new Error("Offline. Reconnect and try again.");
  const token = localStorage.getItem("auth-token");

  // Auto-attach token (if exists)
  const headers = {
    "Content-Type": "application/json",
    ...(token && { Authorization: `Bearer ${token}` }),
    ...options.headers,
  };
  const response = await fetch(`${API_BASE_URL}${path}`, {
    cache: "no-store",
    ...(options.method === "GET" ? { signal: AbortSignal.timeout(25000) } : {}),
    ...options,
    headers,
  });

  // Handle unauthorized
  if (response.status === 401 && token && token === localStorage.getItem("auth-token")) {
    localStorage.removeItem("auth-token");
    window.dispatchEvent(new Event("finpal:expired"));
  }

  // Try parse JSON safely
  const data = await response.json().catch(() => {
    if (response.ok && options.method === "GET") throw new Error("Unexpected server response. Try again.");
    return {};
  });

  if (!response.ok) {
    const error = new Error(data.message || "Request failed");
    error.status = response.status;
    error.data = data;
    throw error;
  }

  return data;
}

export const api = {
  get: (path) => apiClient(path, { method: "GET" }),
  post: (path, body) =>
    apiClient(path, { method: "POST", body: JSON.stringify(body) }),
  put: (path, body) =>
    apiClient(path, { method: "PUT", body: JSON.stringify(body) }),
  del: (path) => apiClient(path, { method: "DELETE" }),
};
