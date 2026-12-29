import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { parseStatementPdf } from "../frontend/src/features/imports/statement.js";
import { mapRows } from "../frontend/src/features/imports/statement.js";

const require = createRequire(import.meta.url);
const { makePdf, savings } = require("./statement-pdf.cjs");
const lib = await import(createRequire(new URL("../frontend/package.json", import.meta.url)).resolve("pdfjs-dist/legacy/build/pdf.mjs"));
const reader = async () => ({ lib });
const parse = (pages, password, options) => parseStatementPdf(new Uint8Array(makePdf(pages, { password, ...options })), password, reader);
const rows = file => mapRows(file, file.mapping, "DMY", []);
const brief = file => rows(file).map(row => row.error ? "error" : [row.date, row.units, row.notes]);

const march = [
  ["01/03/26", ["UPI-FRESH MART-FRESHMART@OK", "BANK-123456-GROCERIES"], -450.5],
  ["01/03/26", "UPI-TEA STALL", -20],
  ["01/03/26", "UPI-TEA STALL", -20],
  ["05/03/26", "NEFT CR-EXAMPLE EMPLOYER 01/03/2026 SALARY", 125000],
  ["09/03/26", ["REFUND OF 20.00 FROM SHOP", "ORDER 55", "THIRD LINE"], 20],
];

test("withdrawal and deposit columns, wrapped text, equal purchases and footers", async () => {
  const file = await parse([savings(march)]);
  assert.deepEqual(brief(file), [
    ["2026-03-01", -45050, "UPI-FRESH MART-FRESHMART@OK BANK-123456-GROCERIES"],
    ["2026-03-01", -2000, "UPI-TEA STALL"],
    ["2026-03-01", -2000, "UPI-TEA STALL"],
    ["2026-03-05", 12500000, "NEFT CR-EXAMPLE EMPLOYER 01/03/2026 SALARY"],
    ["2026-03-09", 2000, "REFUND OF 20.00 FROM SHOP ORDER 55 THIRD LINE"],
  ]);
  assert.deepEqual([file.pdf.verified, file.pdf.gaps, file.pdf.unread, file.pdf.from, file.pdf.to],
    [4, 0, 0, "2026-03-01", "2026-03-09"]);
  assert.equal(new Set(rows(file).map(row => row.reference)).size, 5);
});

test("the same entry keeps its identity in an overlapping statement", async () => {
  const [first, second] = await Promise.all([parse([savings(march)]), parse([savings(march.slice(3), 9509.5)])]);
  assert.deepEqual(rows(second).map(row => row.reference), rows(first).slice(3).map(row => row.reference));
});

test("a second page without headings and a missing entry", async () => {
  const second = [["12/03/26", 36, 40], ["ATM CASH", 75, 40], ["500.00", 455, 40, "right"], ["1,34,029.50", 585, 40, "right"],
    ["15/03/26", 36, 60], ["RENT", 75, 60], ["1,000.00", 455, 60, "right"], ["1,00,000.00", 585, 60, "right"]];
  const file = await parse([savings(march), second]);
  assert.equal(rows(file)[5].units, -50000);
  assert.equal(rows(file)[6].units, -100000);
  assert.deepEqual(rows(file).map(row => row.gap), [false, false, false, false, false, false, true]);
  assert.equal(file.pdf.gaps, 1);
});

test("newest first, dates split over two lines and dashes in empty columns", async () => {
  const page = [["Txn Date", 40, 100], ["Description", 100, 100], ["Ref No./Cheque", 250, 95], ["No.", 250, 105],
    ["Debit", 390, 100], ["Credit", 460, 100], ["Balance", 540, 100]];
  [["2 Apr", "BY TRANSFER", "-", "300.00", "1,250.00"], ["1 Apr", "TO TRANSFER", "50.00", "-", "950.00"],
    ["1 Apr", "CHARGES", "1.00", "-", "1,000.00"]].forEach(([date, notes, debit, credit, balance], i) => {
    const y = 120 + i * 24;
    page.push([date, 40, y], ["2026", 40, y + 10], [notes, 100, y], ["REF" + i, 250, y],
      [debit, 415, y, "right"], [credit, 488, y, "right"], [balance, 572, y, "right"]);
  });
  assert.deepEqual(brief(await parse([page])), [["2026-04-01", -100, "CHARGES"], ["2026-04-01", -5000, "TO TRANSFER"],
    ["2026-04-02", 30000, "BY TRANSFER"]]);
});

test("descriptions centred around the row", async () => {
  const page = [["S No.", 30, 100], ["Value Date", 60, 100], ["Transaction Date", 115, 100], ["Cheque Number", 185, 100],
    ["Transaction Remarks", 260, 100], ["Withdrawal", 390, 95], ["Amount (INR)", 385, 105], ["Deposit Amount", 455, 95],
    ["(INR )", 470, 105], ["Balance (INR)", 530, 100]];
  [["02/03/2026", "01/03/2026", ["UPI/ONE", "CAFE", "TAIL"], "100.00", "0.00", "900.00"],
    ["03/03/2026", "03/03/2026", ["UPI/TWO", "BOOKS", "END"], "0.00", "50.00", "950.00"]]
    .forEach(([value, date, notes, out, into, balance], i) => {
      const y = 130 + i * 40;
      page.push([String(i + 1), 35, y], [value, 60, y], [date, 118, y], ["-", 200, y], [out, 440, y, "right"],
        [into, 510, y, "right"], [balance, 580, y, "right"]);
      notes.forEach((line, n) => page.push([line, 260, y - 10 + n * 10]));
    });
  assert.deepEqual(brief(await parse([page])), [["2026-03-01", -10000, "UPI/ONE CAFE TAIL"], ["2026-03-03", 5000, "UPI/TWO BOOKS END"]]);
});

test("one amount column with Dr and Cr, an opening balance and an overdraft", async () => {
  const page = [["Date", 40, 100], ["Particulars", 110, 100], ["Withdrawal (Dr)/ Deposit (Cr)", 350, 100], ["Balance", 520, 100],
    ["Opening Balance", 110, 115], ["100.00(Cr)", 570, 115, "right"],
    ["01-Mar-2026", 40, 130], ["CARD", 110, 130], ["150.00(Dr)", 450, 130, "right"], ["50.00(Dr)", 570, 130, "right"],
    ["02-Mar-2026", 40, 145], ["CASH", 110, 145], ["80.00(Cr)", 450, 145, "right"], ["30.00(Cr)", 570, 145, "right"]];
  const file = await parse([page]);
  assert.deepEqual(brief(file), [["2026-03-01", -15000, "CARD"], ["2026-03-02", 8000, "CASH"]]);
  assert.equal(file.pdf.verified, 2);
});

test("a direction that cannot be determined is never guessed", async () => {
  const page = [["Date", 40, 100], ["Details", 110, 100], ["Amount", 420, 100], ["Balance", 520, 100],
    ["01/03/2026", 40, 115], ["FIRST", 110, 115], ["10.00", 450, 115, "right"], ["90.00", 550, 115, "right"],
    ["02/03/2026", 40, 130], ["SECOND", 110, 130], ["15.00", 450, 130, "right"], ["105.00", 550, 130, "right"]];
  assert.deepEqual(brief(await parse([page])), ["error", ["2026-03-02", 1500, "SECOND"]]);
});

test("card statement without a balance or year, with repeated purchases", async () => {
  const page = [["Statement Date 12 Jan 2026", 40, 60], ["Date", 40, 100], ["Transaction Description", 110, 100], ["Amount (in Rs.)", 480, 100],
    ["30 DEC", 40, 115], ["METRO", 110, 115], ["40.00", 540, 115, "right"],
    ["30 DEC", 40, 130], ["METRO", 110, 130], ["40.00", 540, 130, "right"],
    ["02 JAN", 40, 145], ["PAYMENT RECEIVED", 110, 145], ["1,500.00 Cr", 540, 145, "right"]];
  const file = await parse([page]);
  assert.deepEqual(brief(file), [["2025-12-30", -4000, "METRO"], ["2025-12-30", -4000, "METRO"], ["2026-01-02", 150000, "PAYMENT RECEIVED"]]);
  assert.equal(file.pdf.hasBalance, false);
  assert.equal(new Set(rows(file).map(row => row.reference)).size, 3);
});

test("a table without headings needs an unbroken balance", async () => {
  const line = (date, notes, amount, balance, y) => [[date, 40, y], [notes, 110, y], [amount, 450, y, "right"], [balance, 550, y, "right"]];
  const good = [...line("01/03/2026", "ONE", "10.00", "90.00", 100), ...line("02/03/2026", "TWO", "15.00", "75.00", 115)];
  assert.deepEqual(brief(await parse([good])), ["error", ["2026-03-02", -1500, "TWO"]]);
  await assert.rejects(parse([[...line("01/03/2026", "ONE", "10.00", "90.00", 100), ...line("02/03/2026", "TWO", "15.00", "71.00", 115)]]), /layout/);
});

test("passwords, scans, other currencies, damaged files and empty statements", async () => {
  const locked = new Uint8Array(makePdf([savings(march)], { password: "SAM1234" }));
  await assert.rejects(parseStatementPdf(locked, "", reader), error => error.needsPassword && !error.message);
  await assert.rejects(parseStatementPdf(locked, "nope", reader), error => error.needsPassword && /did not open/.test(error.message));
  assert.equal((await parseStatementPdf(locked, "SAM1234", reader)).rows.length, 5);
  await assert.rejects(parse([[]]), /scanned image/);
  await assert.rejects(parse([[["Currency : USD", 40, 70], ...savings(march)]]), /Only INR/);
  await assert.rejects(parse([[["Hello", 40, 40]]]), /No transactions/);
  await assert.rejects(parseStatementPdf(new Uint8Array([37, 80, 68, 70, 45]), "", reader), /damaged/);
});
