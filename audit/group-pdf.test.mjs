import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import { groupReport } from "../frontend/src/features/group/report.js";
import { drawGroupPdf } from "../frontend/src/features/group/pdfPages.js";

const require = createRequire(new URL("../frontend/package.json", import.meta.url));
const { jsPDF } = require("jspdf");
const lib = await import(require.resolve("pdfjs-dist/legacy/build/pdf.mjs"));
const fonts = ["400Regular", "600SemiBold"].map(name => fs.readFileSync(new URL(`../frontend/src/assets/fonts/Inter-${name}.ttf`, import.meta.url)).toString("base64"));
const today = new Date("2026-12-31T06:00:00Z");
const member = (id, firstName, email) => ({ userId: { _id: id, firstName }, email, status: "accepted" });
const members = [member("a", "Asha", "asha@x.test"), member("b", "Riya", "riya@x.test"), member("c", "Riya", "riya2@x.test"),
  { userId: null, email: "waiting@x.test", status: "pending" }];
const share = (userId, shareAmount) => ({ userId, shareAmount });
const transactions = [
  { id: "3", date: "2026-02-03", kind: "settlement", amount: 100.5, paidBy: "a", splitDetails: [share("b", 100.5)], reversedAt: "2026-02-04" },
  { id: "2", date: "2026-02-02", kind: "settlement", amount: 50, paidBy: "a", splitDetails: [share("b", 50)] },
  { id: "1", date: "2026-02-01", notes: "Hotel", amount: 1500.01, paidBy: "b", splitDetails: [share("a", 500.01), share("b", 500), share("c", 500), share("z", 0)] },
];
const summary = { rawBalances: { a: -450.01, b: 950.01, c: -500, "waiting@x.test": 0 },
  settlements: [{ from: { id: "a" }, to: { id: "b" }, amount: 450.01 }, { from: { id: "c" }, to: { id: "b" }, amount: 500 }] };
const base = { group: { name: "Goa Trip", description: "New year", members }, transactions, summary };

async function read(report, picture = () => { throw new Error("The embedded font should cover this"); }) {
  const bytes = drawGroupPdf(jsPDF, report, { fonts, picture }).output("arraybuffer");
  if (process.env.PDF_OUT) fs.writeFileSync(process.env.PDF_OUT, Buffer.from(bytes));
  const doc = await lib.getDocument({ data: new Uint8Array(bytes), verbosity: 0 }).promise;
  const pages = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const items = (await (await doc.getPage(n)).getTextContent()).items.filter(item => item.str.trim());
    for (const { str, transform: [, , , , x, y], width } of items)
      assert.ok(x >= 39 && x + width <= 556 && y >= 20 && y <= 800, `Outside the page: ${str}`);
    pages.push(items.map(item => item.str));
  }
  return pages;
}

test("the report adds up to the paisa and leaves out invitations and reversed repayments", () => {
  const report = groupReport(base, today);
  assert.equal(report.total, 150001);
  assert.deepEqual(report.members, [
    { name: "Asha", paid: 0, share: 50001, balance: -45001 },
    { name: "Riya (riya@x.test)", paid: 150001, share: 50000, balance: 95001 },
    { name: "Riya (riya2@x.test)", paid: 0, share: 50000, balance: -50000 }]);
  const counted = report.repayments.filter(item => !item.reversed).reduce((sum, item) => sum + item.amount, 0);
  assert.equal(report.members[0].paid + counted - report.members[0].share, report.members[0].balance);
  assert.deepEqual(report.repayments.map(item => item.reversed), [false, true]);
});

test("the PDF prints rupees, names, balances and repayments as text", async () => {
  const [page, ...rest] = await read(groupReport(base, today));
  assert.equal(rest.length, 0);
  const text = page.join(" ");
  for (const part of ["Goa Trip", "₹1,500.01", "Owes ₹450.01", "Gets ₹950.01", "Asha pays Riya (riya@x.test)", "Paid by Riya", "Asha ₹500.01",
    "31 Dec 2026", "(reversed, not counted)", "Page 1 of 1"]) assert.ok(text.includes(part), part);
  assert.ok(!text.includes("waiting@x.test"));
});

test("long groups and long names stay inside the pages", async () => {
  const many = Array.from({ length: 120 }, (_, i) => ({ id: String(i), date: "2026-03-01", notes: `Expense ${i} ${i % 40 ? "" : "word".repeat(60)}`,
    amount: 1234567.89, paidBy: "a", splitDetails: [share("a", 1234567.89)] }));
  const pages = await read(groupReport({ ...base, group: { ...base.group, name: "A very long group name ".repeat(8) }, transactions: many }, today));
  assert.ok(pages.length > 5);
  const text = pages.flat().join(" ");
  for (let i = 0; i < 120; i++) assert.ok(text.includes(`Expense ${i}`), `Missing expense ${i}`);
  assert.ok(text.includes(`Page ${pages.length} of ${pages.length}`));
});

test("other scripts and emoji are drawn as pictures, and a group on hold shows no balances", async () => {
  const drawn = [];
  const pixel = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
  const picture = (text, size, weight, color) => {
    if (color) drawn.push(text);
    return { width: text.length * size / 2, height: size, above: size, data: pixel };
  };
  const review = [{ id: "1", date: "2026-02-01", notes: "Hotel", amount: 1500.01, payer: "Riya" }];
  const pages = await read(groupReport({ ...base, group: { ...base.group, name: "गोवा 🏖️" }, summary: undefined, review }, today), picture);
  assert.deepEqual(drawn, ["गोवा 🏖️"]);
  const text = pages.flat().join(" ");
  assert.ok(text.includes("Balance on hold") && text.includes("On hold") && !text.includes("Who pays whom") && !text.includes("Settled"));
});
