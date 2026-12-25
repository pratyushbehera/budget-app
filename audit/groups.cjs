// Standalone Phase 0 probe. No database connection. Exit 1 for broken invariants.
const assert = require("node:assert/strict");
const { Transaction } = require("../server/models/Budget");
const Category = require("../server/models/Category");
const Group = require("../server/models/Group");
const Activity = require("../server/models/GroupActivity");
const groups = require("../server/controllers/groupController");
const { addTransaction } = require("../server/controllers/transactionController");

const [a,b,c,groupId,categoryId] = [1,2,3,4,5].map(n => String(n).padStart(24,"0"));
const members = [a,b,c].map(userId => ({userId}));
Group.findById = () => ({
  members,
  populate: () => ({members: members.map(({userId}) => ({userId:{_id:userId}}))})
});
let rows = [];
const categories = [];
Transaction.find = () => rows;
Transaction.prototype.save = async function () {
  await this.validate();
  rows.push(this);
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

async function call(controller, body = {}) {
  let result;
  const res = {
    status(code) { this.code = code; return this; },
    json(value) { result = value; }
  };
  await controller({user:{id:a}, params:{groupId}, body},res);
  assert.ok(result && !(res.code >= 400), JSON.stringify(result));
  return result;
}
function check(label, actual, expected) {
  console.log(actual === expected ? "PASS" : "FAIL", label, {actual,expected});
  if (actual !== expected) process.exitCode = 1;
}
async function expense(amount, shares) {
  rows = [];
  return call(addTransaction, {
    id:"meal", date:"2026-01-01", amount, category:"Dinner", categoryId,
    groupId, paidBy:b,
    splitDetails:shares.map((shareAmount,i) => ({userId:members[i].userId,shareAmount}))
  });
}
async function run() {
  const meal = await expense(1500,[500,500,500]);
  check("Category inserts on ordinary expense",categories.length,0);
  console.log("Creator category carried on payer transaction",String(meal.categoryId) === categoryId);
  const {rawBalances} = await call(groups.getGroupSummary);
  for (const [id,net] of [[a,-500],[b,1000],[c,-500]]) check("Net "+id.slice(-1),rawBalances[id],net);
  await call(groups.settleUp,{id:"partial",from:a,to:b,amount:200});
  const partial = await call(groups.getGroupSummary);
  check("Outstanding after partial payment",partial.rawBalances[a],-300);
  check("New personal categories after settlement",categories.length,0);
  const second = await call(groups.settleUp,{id:"second",from:c,to:b,amount:500});
  check("Second payer references first payer's category",categories.some(row =>
    String(row.userId) === a && row._id.equals(second.categoryId)),false);

  await expense(100,[33.33,33.33,33.33]);
  const summary = await call(groups.getGroupSummary);
  check("Net paise after rounded thirds",Object.values(summary.rawBalances)
    .reduce((sum,n) => sum + Math.round(n*100),0),0);
  await expense(0.01,[0.01,0,0]);
  check("One-paisa debt appears in settlement suggestions",
    (await call(groups.getGroupSummary)).settlements.length,1);
}
run().catch(error => { console.error(error); process.exitCode = 2; });
