// Remembers a group link while someone signs in or creates an account, which can include a trip to their email.
const KEY = "finpal-join";
const DAY = 24 * 60 * 60 * 1000;

export function savePendingJoin(token) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ token, at: Date.now() }));
  } catch {
    // Without storage they can open the link again after signing in.
  }
}

export function clearPendingJoin() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing was stored.
  }
}

function pendingJoin() {
  try {
    const { token, at } = JSON.parse(localStorage.getItem(KEY)) || {};
    return Date.now() - at < DAY && /^[\w-]+$/.test(token) ? token : "";
  } catch {
    return "";
  }
}

export const hasPendingJoin = () => !!pendingJoin();

/** Where to go once signed in: the group someone was joining, or Home. */
export const signedInPath = () => pendingJoin() ? `/join/${pendingJoin()}` : "/dashboard";
