import { useState } from "react";
import { useSelector } from "react-redux";
import { identifyLayout, layoutKey, restoreLayout, serializeLayout } from "../layout";
import { useStatement } from "../../../services/importApi";
import { mapRows, parseStatement, parseStatementPdf } from "../statement";

export function useImport(categories) {
  const [file, setFile] = useState(null);
  const [mapping, setMapping] = useState({});
  const [accountId, setAccountId] = useState("");
  const [order, setOrder] = useState("DMY");
  const [review, setReview] = useState(null);
  const [error, setError] = useState("");
  const [reading, setReading] = useState(false);
  // Bytes of a password-protected PDF, kept only until it opens. The password is never stored.
  const [locked, setLocked] = useState(null);
  const [openedOn, setOpenedOn] = useState("");
  const [keepBalance, setKeepBalance] = useState(true);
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

  async function readText(buffer) {
    const parsed = parseStatement(new TextDecoder("utf-8", { fatal: true }).decode(buffer));
    if (!parsed.bankFormat) {
      try {
        parsed.layout = await identifyLayout(parsed.headers);
        if (!parsed.layout) parsed.warning = "Use unique, non-empty column names to save this layout.";
      } catch {
        parsed.warning = "This browser cannot save layouts. Manual mapping is available.";
      }
    }
    return parsed;
  }

  async function open(load) {
    setFile(null);
    setError("");
    setReading(true);
    try {
      const parsed = await load();
      configure(parsed, accountId);
      setFile(parsed);
      setLocked(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setReading(false);
    }
  }

  async function readPdf(bytes, password) {
    try {
      return await parseStatementPdf(bytes, password);
    } catch (err) {
      setLocked(err.needsPassword ? bytes : null);
      throw err;
    }
  }

  function read(input) {
    if (!input) return;
    setLocked(null);
    open(async () => {
      const pdf = (await input.slice(0, 5).text()) === "%PDF-";
      if (!pdf && input.size > 512000) throw Error("Choose a file smaller than 500 KB.");
      if (input.size > 10485760) throw Error("Choose a PDF smaller than 10 MB.");
      const buffer = await input.arrayBuffer();
      return pdf ? readPdf(new Uint8Array(buffer)) : readText(buffer);
    });
  }

  function unlock(password) {
    open(() => readPdf(locked, password));
  }

  async function preview() {
    setError("");
    try {
      const all = mapRows(file, mapping, order, categories);
      const rows = all.filter(r => !r.error);
      if (!rows.length) throw Error(all[0].error);
      const { statuses, matches = [], openedOn: opened = "" } = await request.mutateAsync({ accountId, rows, confirm: false });
      let i = 0;
      setOpenedOn(opened);
      setReview(all.map(row => {
        if (row.error) return row;
        const match = matches[i], status = statuses[i++];
        const transfer = status === "new" && /transfer|self txn|payment received|payment.{0,12}thank you|credit ?card|card payment|cred club/i.test(row.notes);
        return { ...row, status, match, transfer, selected: status === "new" && !transfer };
      }));
    } catch (err) {
      setError(err.message);
    }
  }

  const selected = review?.filter(row => row.selected) || [];
  // The opening balance already includes entries up to the day the account was added.
  const covered = selected.filter(row => row.date <= openedOn);
  const moving = keepBalance ? selected.filter(row => row.date > openedOn) : selected;
  const change = moving.reduce((sum, row) => sum + row.units, 0);
  function update(index, patch) {
    setReview(review.map((row, i) => index === i ? { ...row, ...patch } : row));
  }
  function fill(type, categoryId) {
    setReview(review.map(row => row.selected && !row.categoryId && (row.units > 0) === (type === "Income")
      ? { ...row, categoryId } : row));
  }
  function save() {
    const rows = selected.map(({ date, notes, reference, units, categoryId, status }) =>
      ({ date, notes, reference, units, categoryId, allowMatch: status === "possible" }),
    );
    request.mutate({ accountId, rows, confirm: true, keepBalance });
  }
  return { file, read, mapping, setMapping, accountId, choose, order, setOrder, preview,
    remember, notice, canRemember: !!key, hasSaved: !!saved, matches: !!saved && saved === current,
    review, update, fill, selected, save, locked: !!locked, unlock,
    covered: covered.length, openedOn, keepBalance, setKeepBalance, change, busy: reading || request.isPending,
    back: () => { setReview(null); request.reset(); },
    result: request.data?.added !== undefined ? request.data : null,
    error: error || request.error?.message };
}
