// Canonical positions let a saved layout survive column reordering without
// persisting header text, filenames or transaction details.
export async function identifyLayout(headers) {
  const names = headers.map(({ name }) => name.trim().toLowerCase());
  if (names.includes("") || new Set(names).size !== names.length) return null;
  const sorted = [...names].sort();
  const bytes = new TextEncoder().encode(JSON.stringify(sorted));
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  const id = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
  return { id, columns: sorted.map(name => names.indexOf(name)) };
}

export function layoutKey(userId, accountId, layout) {
  return userId && accountId && layout ? `finpal.layout.v1:${userId}:${accountId}:${layout.id}` : null;
}

export function serializeLayout(layout, mapping, order) {
  const positions = Object.fromEntries(Object.entries(mapping).map(([key, column]) =>
    [key, layout.columns.indexOf(column)],
  ));
  return JSON.stringify({ positions, order });
}

export function restoreLayout(file, raw) {
  if (!raw) return null;
  try {
    const { positions, order } = JSON.parse(raw);
    if (!["DMY", "MDY"].includes(order)) return null;
    const mapping = {};
    for (const key of Object.keys(file.mapping)) {
      const position = positions[key];
      if (!Number.isInteger(position) || position < -1 || position >= file.headers.length) return null;
      mapping[key] = position === -1 ? -1 : file.layout.columns[position];
    }
    if (!validMapping(mapping)) return null;
    return { mapping, order };
  } catch {
    return null;
  }
}

export function validMapping(mapping) {
  const used = Object.values(mapping).filter(column => column >= 0);
  return used.length === new Set(used).size && mapping.date >= 0 &&
    (mapping.amount >= 0) !== (mapping.debit >= 0 || mapping.credit >= 0);
}
