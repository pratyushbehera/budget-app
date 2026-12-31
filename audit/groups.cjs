// Standalone group regression checks. No database connection. Exit 1 for broken invariants.
const assert = require("node:assert/strict");
process.env.EMAIL_PROVIDER = "brevo";
const { Transaction } = require("../server/models/Budget");
const Category = require("../server/models/Category");
const Group = require("../server/models/Group");
const { ledger, suggestions } = require("../server/utils/groupLedger");
const Activity = require("../server/models/GroupActivity");
const groups = require("../server/controllers/groupController");
const { addTransaction, editTransaction, deleteTransaction } = require("../server/controllers/transactionController");

const [a,b,c,groupId,categoryId] = [1,2,3,4,5].map(n => String(n).padStart(24,"0"));
const members = [a,b,c].map(userId => ({userId}));
Group.findById = () => ({
  members,
  populate: () => ({members: members.map(({userId}) => ({userId:{_id:userId}}))})
});
let rows = [];
const categories = [];
Transaction.find = () => rows;
Transaction.findOne = ({id}) => rows.find(row => row.id === id);
Transaction.deleteOne = ({id}) => { rows = rows.filter(row => row.id !== id); };
require("../server/models/Notification").insertMany = async () => {};
Transaction.prototype.save = async function () {
  await this.validate();
  if (!rows.includes(this)) rows.push(this);
  return this;
};
Transaction.create = data => new Transaction(data).save();
Activity.create = async () => {};
Category.find = filter => categories.filter(row =>
  Object.entries(filter).every(([key,value]) => String(row[key]) === String(value)));
Category.create = async data => {
  const row = new Category(data);
  await row.validate();
  categories.push(row);
  return row;
};

async function call(controller, body = {}, actor = a, expectedStatus) {
  let result;
  const res = {
    status(code) { this.code = code; return this; },
    json(value) { result = value; }
  };
  await controller({user:{id:actor}, params:{groupId,id:body.id}, body},res);
  if (expectedStatus) return assert.equal(res.code,expectedStatus);
  assert.ok(result && !(res.code >= 400), JSON.stringify(result));
  return result;
}
function check(label, actual, expected) {
  console.log(actual === expected ? "PASS" : "FAIL", label, {actual,expected});
  if (actual !== expected) process.exitCode = 1;
}
async function expense(amount, shares, status) {
  rows = [];
  return call(addTransaction, {
    id:"meal", date:"2026-01-01", amount, category:"Dinner", categoryId,
    groupId, paidBy:b,
    splitDetails:shares.map((shareAmount,i) => ({userId:members[i].userId,shareAmount}))
  },a,status);
}
async function run() {
  const meal = await expense(1500,[500,500,500]);
  check("Category inserts on ordinary expense",categories.length,0);
  check("No personal category attached",meal.categoryId,undefined);
  const {personalView} = require("../server/utils/personalTransactions");
  check("Payer spending",personalView(meal,b).amount,500);
  check("Participant spending",personalView(meal,c).amount,500);
  check("Editable original amount",personalView(meal,b).groupAmount,1500);
  const {rawBalances} = await call(groups.getGroupSummary);
  for (const [id,net] of [[a,-500],[b,1000],[c,-500]]) check("Net "+id.slice(-1),rawBalances[id],net);
  await call(groups.settleUp,{id:"partial",from:a,to:b,amount:200});
  const partial = await call(groups.getGroupSummary);
  check("Outstanding after partial payment",partial.rawBalances[a],-300);
  check("New personal categories after settlement",categories.length,0);
  await call(groups.settleUp,{id:"second",from:c,to:b,amount:500},a,403);
  await call(groups.settleUp,{id:"excess",from:c,to:b,amount:501},c,400);
  const second = await call(groups.settleUp,{id:"second",from:c,to:b,amount:500},c);
  check("Retry returns the first payment",await call(groups.settleUp,{id:"second",from:c,to:b,amount:500},c),second);
  await call(groups.settleUp,{id:"second",from:c,to:b,amount:400},c,409);
  check("One debt update after a retry",(await call(groups.getGroupSummary)).rawBalances[c],0);
  second.reversedAt = new Date();
  check("Reversal restores the debt",(await call(groups.getGroupSummary)).rawBalances[c],-500);
  second.reversedAt = undefined;
  check("Settlement excluded from personal spending",personalView(second,c),null);
  check("Settlement excluded from group spend",(await call(groups.getGroupSummary)).totalPaid.reduce((sum,m)=>sum+m.amount,0),1500);
  check("No new category for second payer",categories.length,0);
  check("Second payer references first payer's category",categories.some(row =>
    String(row.userId) === a && row._id.equals(second.categoryId)),false);

  await expense(100,[33.33,33.33,33.33],400);
  await expense(100,[-1,51,50],400);
  await expense(100,[0.001,99.999,0],400);
  await expense(100,[33.34,33.33,33.33]);
  await call(editTransaction,{id:"meal",amount:101},b,400);
  await call(editTransaction,{id:"meal",amount:120,splitDetails:members.map(m=>({...m,shareAmount:40}))},b);
  check("Edited payer net",(await call(groups.getGroupSummary)).rawBalances[b],80);
  await call(deleteTransaction,{id:"meal"},b);
  check("Deleted group expense",(await call(groups.getGroupSummary)).settlements.length,0);
  await expense(100,[33.34,33.33,33.33]);
  const summary = await call(groups.getGroupSummary);
  check("Net paise after rounded thirds",Object.values(summary.rawBalances)
    .reduce((sum,n) => sum + Math.round(n*100),0),0);
  // Older clients rounded each share on its own and saved settlements with float drift.
  rows[0].splitDetails[0].shareAmount = 33.33;
  const legacy = await call(groups.getGroupSummary);
  check("Legacy rounding keeps each stored share",legacy.rawBalances[a],-33.33);
  check("Payer absorbs the leftover paisa",legacy.rawBalances[b],66.66);
  check("Legacy total keeps the full amount",legacy.totalPaid.find(m=>m.id===b).amount,100);
  rows.push(new Transaction({id:"drift",userId:a,paidBy:a,groupId,amount:33.330000000000005,date:"2026-01-02",
    category:"Settlement",notes:"Settlement between members",splitDetails:[{userId:b,shareAmount:33.330000000000005}]}));
  check("Drifted settlement clears the debt",(await call(groups.getGroupSummary)).rawBalances[a],0);
  rows.pop();
  rows[0].splitDetails[0].shareAmount = 33.31;
  assert.deepEqual(ledger({members},rows).review.map(r=>[r.id,r.amount,r.allocated]),[["meal",100,99.97]]);
  assert.equal(ledger({members},[{...rows[0].toObject(),splitDetails:[]}]).review[0].allocated,0);
  await call(groups.getGroupSummary,{},a,409);
  await call(groups.settleUp,{id:"blocked",from:a,to:b,amount:1},a,409);
  // Paying one suggestion must never bring back a debt between the same two people.
  const owed = {d1:-1000,d2:-900,d3:-100,c1:1050,c2:950};
  const all = suggestions(owed);
  for (const paid of all) {
    const left = {...owed,[paid.from]:owed[paid.from]+paid.units,[paid.to]:owed[paid.to]-paid.units};
    assert.deepEqual(suggestions(left),all.filter(s=>s!==paid));
  }
  await expense(0.01,[0.01,0,0]);
  check("One-paisa debt appears in settlement suggestions",
    (await call(groups.getGroupSummary)).settlements.length,1);
}
run().catch(error => { console.error(error); process.exitCode = 2; });
