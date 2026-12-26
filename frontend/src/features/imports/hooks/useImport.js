import { useState } from "react";
import { useSelector } from "react-redux";
import { identifyLayout, layoutKey, restoreLayout, serializeLayout } from "../layout";
import { useStatement } from "../../../services/importApi";
import { mapRows, parseStatement } from "../statement";

export function useImport(categories) {
  const [file, setFile] = useState(null);
  const [mapping, setMapping] = useState({});
  const [accountId, setAccountId] = useState("");
  const [order, setOrder] = useState("DMY");
  const [review, setReview] = useState(null);
  const [error, setError] = useState("");
  const [reading, setReading] = useState(false);
  const request = useStatement();

  const userId = useSelector(state => state.auth.user?._id);
  const [saved, setSaved] = useState(null);
  const [notice, setNotice] = useState("");
  const key = layoutKey(userId, accountId, file?.layout);
  const current = key && serializeLayout(file.layout, mapping, order);

  function configure(statement, id) {
    const storageKey = layoutKey(userId, id, statement.layout);
    let settings;
    setNotice(statement.warning || "");
    try {
      if (storageKey) settings = restoreLayout(statement, localStorage.getItem(storageKey));
    } catch {
      setNotice("Saved layouts are unavailable. You can still map the columns manually.");
    }
    setSaved(settings ? serializeLayout(statement.layout, settings.mapping, settings.order) : null);
    setMapping(settings?.mapping ?? statement.mapping);
    setOrder(settings?.order ?? "DMY");
    setError("");
    request.reset();
  }

  function choose(id) {
    setAccountId(id);
    configure(file, id);
  }

  function remember(forget = false) {
    if (!key) return;
    try {
      if (forget) localStorage.removeItem(key);
      else localStorage.setItem(key, current);
      setSaved(forget ? null : current);
      setNotice(forget ? "Layout forgotten. Your current choices still apply to this file." : "");
    } catch {
      setNotice("Could not update this device’s saved layout. You can still import.");
    }
  }

  async function read(input) {
    if (!input) return;
    setFile(null);
    setError("");
    setReading(true);
    try {
      if (input.size > 512000) throw Error("Choose a file smaller than 500 KB.");
      const parsed = parseStatement(new TextDecoder("utf-8", { fatal: true }).decode(await input.arrayBuffer()));
      if (!parsed.bankFormat) {
        try {
          parsed.layout = await identifyLayout(parsed.headers);
          if (!parsed.layout) parsed.warning = "Use unique, non-empty column names to save this layout.";
        } catch {
          parsed.warning = "This browser cannot save layouts. Manual mapping is available.";
        }
      }
      configure(parsed, accountId);
      setFile(parsed);
    } catch (err) {
      setError(err.message);
    } finally {
      setReading(false);
    }
  }

  async function preview() {
    setError("");
    try {
      const all = mapRows(file, mapping, order, categories);
      const rows = all.filter(r => !r.error);
      if (!rows.length) throw Error(all[0].error);
      const { statuses } = await request.mutateAsync({ accountId, rows, confirm: false });
      let i = 0;
      setReview(all.map(row => {
        if (row.error) return row;
        const status = statuses[i++];
        return { ...row, status, selected: status === "new" && !/transfer|self txn/i.test(row.notes) };
      }));
    } catch (err) {
      setError(err.message);
    }
  }

  const selected = review?.filter(row => row.selected) || [];
  function update(index, patch) {
    setReview(review.map((row, i) => index === i ? { ...row, ...patch } : row));
  }
  function save() {
    const rows = selected.map(({ date, notes, reference, units, categoryId, status }) =>
      ({ date, notes, reference, units, categoryId, allowMatch: status === "possible" }),
    );
    request.mutate({ accountId, rows, confirm: true });
  }
  return { file, read, mapping, setMapping, accountId, choose, order, setOrder, preview,
    remember, notice, canRemember: !!key, hasSaved: !!saved, matches: !!saved && saved === current,
    review, update, selected, save, busy: reading || request.isPending,
    back: () => { setReview(null); request.reset(); },
    result: request.data?.added !== undefined ? request.data : null,
    error: error || request.error?.message };
}
