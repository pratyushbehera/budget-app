import { useState } from "react";
import { useStatement } from "../../../services/importApi";
import { mapRows, parseStatement } from "../statement";

export function useImport(categories) {
  const [file, setFile] = useState(null);
  const [mapping, setMapping] = useState({});
  const [accountId, choose] = useState("");
  const [order, setOrder] = useState("DMY");
  const [review, setReview] = useState(null);
  const [error, setError] = useState("");
  const [reading, setReading] = useState(false);
  const request = useStatement();

  async function read(input) {
    if (!input) return;
    setFile(null);
    setError("");
    setReading(true);
    try {
      if (input.size > 512000) throw Error("Choose a file smaller than 500 KB.");
      const parsed = parseStatement(new TextDecoder("utf-8", { fatal: true }).decode(await input.arrayBuffer()));
      setMapping(parsed.mapping);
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
    review, update, selected, save, busy: reading || request.isPending,
    back: () => { setReview(null); request.reset(); },
    result: request.data?.added !== undefined ? request.data : null,
    error: error || request.error?.message };
}
