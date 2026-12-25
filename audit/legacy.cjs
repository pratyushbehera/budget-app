// Read a local JSON array exported from MongoDB. Never opens a database.
const fs = require("node:fs");
const { paise, isSettlement } = require("../server/utils/groupLedger");
const id = value => value?.$oid || value;
const rows = JSON.parse(fs.readFileSync(0,"utf8"));
if (!Array.isArray(rows)) throw new Error("Expected a JSON array of transactions");
let reviewed = 0;
for (const row of rows) {
  const reasons = [];
  const splits = row.splitDetails || [];
  if (!row.groupId && !splits.length) continue;
  reviewed++;
  if (!row.groupId) reasons.push("missing group");
  if (row.categoryId) reasons.push("check category ownership");
  if (!row.kind && isSettlement(row)) reasons.push("verify legacy settlement");
  if (!row.paidBy) reasons.push("confirm payer");
  const ids = splits.map(s => id(s.userId));
  if (ids.some(v => !v) || new Set(ids).size !== ids.length) reasons.push("resolve participants");
  const allocated = splits.reduce((sum,s) => sum + paise(s.shareAmount),0);
  if (!paise(row.amount) || allocated !== paise(row.amount)) reasons.push("reconcile amount");
  if (reasons.length) console.log(JSON.stringify({id:row.id || id(row._id),reasons}));
}
console.error("Group records reviewed:",reviewed);
