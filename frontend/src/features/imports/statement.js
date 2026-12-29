import { validMapping } from "./layout.js";
import { parsePdf } from "./pdf.js";
import { MAX_ENTRIES } from "./pdfTable.js";
import Papa from "papaparse";

const fields = {
  date: /^(transactiondate|txndate|posteddate|date|valuedate)$/,
  notes: /^(description|narration|particulars|notes|memo|merchant|details|transactiondetails)$/,
  amount: /^(amount|signedamount|transactionamount)$/,
  debit: /^(dr|debit|withdrawal|withdrawals|debitamount|withdrawalamt|withdrawalamount)$/,
  credit: /^(cr|credit|deposit|deposits|creditamount|depositamt|depositamount)$/,
  reference: /^(reference|refno|transactionid|referenceno|fitid|utr)$/,
  category: /^category$/,
};

function bankRows(text) {
  const currencies = [...text.matchAll(/<CURDEF>\s*([^<\s]+)/gi)];
  if (currencies.length !== 1 || currencies[0][1].toUpperCase() !== "INR")
    throw Error("Choose a statement for one INR account.");
  return text.split(/<STMTTRN>/i).slice(1).map(block => {
    const record = block.split(/<\/STMTTRN>/i)[0];
    const field = name => record.match(new RegExp(`<${name}>\\s*([^<\\r\\n]*)`, "i"))?.[1].trim() || "";
    const date = field("DTPOSTED").slice(0, 8).replace(/^(\d{4})(\d\d)(\d\d)$/, "$1-$2-$3");
    return [date, field("NAME") || field("MEMO"), field("TRNAMT"), field("FITID")];
  });
}

export function parseStatement(text) {
  let headers, rows;
  const bankFormat = /<OFX>/i.test(text);
  if (bankFormat) {
    headers = ["Date", "Description", "Amount", "FITID"];
    rows = bankRows(text);
  } else {
    const result = Papa.parse(text, { skipEmptyLines: "greedy", delimitersToGuess: [",", ";", "\t"] });
    if (result.errors.length) throw Error("Check the CSV delimiter and quotation marks.");
    [headers, ...rows] = result.data;
  }
  if (!headers || headers.length > 60 || !rows.length || rows.length > MAX_ENTRIES)
    throw Error(`Choose a header and 1–${MAX_ENTRIES} entries, with up to 60 columns.`);
  const keys = headers.map(h => h.toLowerCase().replace(/[^a-z]/g, "").replace(/inr$/, ""));
  const mapping = Object.fromEntries(Object.entries(fields).map(([key, regex]) =>
    [key, keys.findIndex(h => regex.test(h))],
  ));
  if (mapping.debit >= 0 || mapping.credit >= 0) mapping.amount = -1;
  const currency = keys.indexOf("currency");
  if (currency >= 0 && rows.some(row => row[currency]?.trim().toUpperCase() !== "INR"))
    throw Error("Only INR statements are supported.");
  return { bankFormat, headers: headers.map((name, column) => ({ name, column })), rows, mapping };
}

// PDF rows arrive already read, so they skip column mapping and saved layouts.
export async function parseStatementPdf(bytes, password, reader) {
  const table = await parsePdf(bytes, password, reader);
  return { ...table, bankFormat: true,
    headers: ["Date", "Description", "Amount", "Reference"].map((name, column) => ({ name, column })),
    mapping: { date: 0, notes: 1, amount: 2, debit: -1, credit: -1, reference: 3, category: -1 } };
}

function units(value) {
  if (!value) return 0;
  const number = value.replace(/^₹\s*/, "");
  if (!/^[+-]?(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3})(?:\.\d{1,2})?$/.test(number)) return NaN;
  return Math.round(Number(number.replaceAll(",", "")) * 100);
}

export function mapRows(file, mapping, order, categories) {
  const signed = mapping.amount >= 0;
  if (!validMapping(mapping))
    throw Error("Use unique columns for date and either signed amount or debit / credit.");
  return file.rows.map((row, index) => {
    const get = key => row[mapping[key]]?.trim() || "";
    const raw = get("date");
    const match = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
    const parts = match && [match[1], match[2]].map(n => n.padStart(2, "0"));
    const date = match ? [match[3], ...(order === "DMY" ? parts.reverse() : parts)].join("-") : raw;
    const debit = units(get("debit")), credit = units(get("credit"));
    const amount = signed ? units(get("amount")) : credit - debit;
    const notes = get("notes"), reference = get("reference");
    if (row.length !== file.headers.length || !/^[1-9]\d{3}-\d\d-\d\d$/.test(date) ||
        !Number.isFinite(Date.parse(date)) || !new Date(date).toISOString().startsWith(date) ||
        !amount || Math.abs(amount) > 999999999999 || debit < 0 || credit < 0 || (credit && debit) ||
        notes.length > 200 || reference.length > 100)
      return { entry: index + 1, error: file.pdf
        ? `${date} · ${notes || "No description"} · Could not tell the amount or direction. Add it yourself.`
        : `Entry ${index + 1} · Check date, amount, field lengths and columns.` };
    const type = amount > 0 ? "Income" : "Expense";
    const choices = categories.filter(c => c.type === type);
    const hint = get("category").toLowerCase();
    const suggestion = choices.find(c => c.name.toLowerCase() === hint) ||
      choices.find(c => notes.toLowerCase().includes(c.name.toLowerCase())) ||
      (choices.length === 1 ? choices[0] : null);
    return { entry: index + 1, date, notes, reference, units: amount, categoryId: suggestion?._id || "",
      ...(file.pdf && { gap: file.gaps[index] }) };
  });
}
