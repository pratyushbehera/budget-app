// Read-only inventory of a JSON array from mongoexport --jsonArray.
const { paise, isSettlement } = require('../server/utils/groupLedger');
const id = value => value?.$oid || value;

function inventory(rows) {
  if (!Array.isArray(rows)) throw new Error('Expected a JSON array');
  const counts = { linked:0, unassigned:0, groupConfirmation:0, settlements:0, review:0 };
  for (const tx of rows) {
    if (isSettlement(tx)) counts.settlements++;
    else if (!paise(tx.amount) || !tx.userId || (!tx.groupId && tx.splitDetails?.length))
      counts.review++;
    else if (tx.posting) {
      const owner = id(tx.paidBy || tx.userId);
      if (id(tx.posting.userId) !== owner || !id(tx.posting.accountId) ||
          !Number.isSafeInteger(tx.posting.deltaPaise) ||
          Math.abs(tx.posting.deltaPaise) !== (tx.posting.historyBatchId ? 0 : paise(tx.amount)) ||
          (tx.groupId && tx.posting.deltaPaise > 0)) counts.review++;
      else counts.linked++;
    } else if (tx.groupId) counts.groupConfirmation++;
    else if (!tx.categoryId || (tx.paidBy && id(tx.paidBy) !== id(tx.userId))) counts.review++;
    else counts.unassigned++;
  }
  return counts;
}
if (require.main === module) {
  const rows = JSON.parse(require('node:fs').readFileSync(0,'utf8'));
  process.stdout.write(JSON.stringify(inventory(rows))+'\n');
}
module.exports = inventory;
