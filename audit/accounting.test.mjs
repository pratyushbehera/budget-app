import test from "node:test";
import assert from "node:assert/strict";
import { calculateSplit } from "../frontend/src/features/transactions/hooks/splitMath.mjs";
import ledgerUtils from "../server/utils/groupLedger.js";
import personal from "../server/utils/personalTransactions.js";

const { ledger, splitError } = ledgerUtils;
const group = { members: ["a", "b", "c"].map(userId => ({ userId, status: "accepted" })) };

test("equal allocations reconcile for small amounts and uneven groups", () => {
  for (let n = 1; n <= 32; n++) {
    for (const cents of [1, 2, 17, 10000, 1234567]) {
      const result = calculateSplit(cents / 100, "equal", Array(n).fill({}));
      const shares = result.splitDetails.map(m => Math.round(m.amount * 100));
      assert.ok(result.isSplitValid);
      assert.equal(shares.reduce((a,b) => a+b), cents);
      assert.ok(Math.max(...shares) - Math.min(...shares) <= 1);
    }
  }
});

test("percentage allocation uses largest remainder and rejects invalid weights", () => {
  const split = weights => calculateSplit(0.05, "percent", weights.map(percent => ({percent})));
  assert.deepEqual(split([20,30,50]).splitDetails.map(m => m.amount), [0.01,0.02,0.02]);
  for (const weights of [[-1,101],[20,79],[0.001,99.999]]) assert.equal(split(weights).isSplitValid,false);
});

test("exact splits validate precision without binary float drift", () => {
  const exact = values => calculateSplit(0.3, "exact", values.map(amount => ({amount})));
  assert.ok(exact(["0.10","0.20"]).isSplitValid);
  assert.equal(exact(["0.301","0"]).isSplitValid,false);
});

test("only active members may pay or participate once", () => {
  const members = { members: [...group.members, { userId: "d", status:"pending" }] };
  const splits = ids => ids.map(userId => ({userId, shareAmount: 5}));
  for (const ids of [["a","a"],["a","d"],["a","x"]])
    assert.ok(splitError(members,"a",10,splits(ids)));
  assert.ok(splitError(members,"d",10,splits(["a","b"])));
  assert.equal(splitError(members,"b",10,splits(["a","b"])), undefined);
});

test("legacy settlement clears debt without increasing group spending", () => {
  const meal = {groupId:"g",paidBy:"b",amount:10,splitDetails:[{userId:"a",shareAmount:10}]};
  const payment = {groupId:"g",paidBy:"a",amount:10,category:"Settlement",
    notes:"Settlement between members",splitDetails:[{userId:"b",shareAmount:10}]};
  assert.equal(personal.personalView(payment,"a"),null);
  assert.equal(personal.personalView(meal,"a").amount,10);
  assert.equal(personal.personalView(meal,"b").amount,0);
  const result = ledger(group,[meal,payment]);
  assert.equal(result.balances.a,0);
  assert.equal(result.balances.b,0);
  assert.equal(result.totalPaid.reduce((sum,m) => sum+m.amount,0),10);
  assert.equal(ledger(group,[{...meal,amount:9.99}]).review.length,0);
  assert.equal(ledger(group,[{...meal,amount:9.98}]).review.length,1);
});

import budget from "../server/models/Budget.js";
import Category from "../server/models/Category.js";
import dashboard from "../server/controllers/dashboardController.js";
import history from "../server/controllers/transactionController.js";

test("participant dashboard and history show the same share without settlement cash flow", async t => {
  const rows = [
    {groupId:"g", paidBy:"b", amount:100, date:"2026-01-10", splitDetails:[
      {userId:"a",shareAmount:33.34},{userId:"b",shareAmount:33.33},{userId:"c",shareAmount:33.33}]},
    {groupId:"g", kind:"settlement", paidBy:"a", amount:33.34, date:"2026-01-11",
      splitDetails:[{userId:"b",shareAmount:33.34}]},
  ];
  t.mock.method(budget.Transaction, "find", filter => ({
    sort: () => rows.filter(row => row.date >= filter.date.$gte && row.date < filter.date.$lt),
  }));
  t.mock.method(Category,"find",async () => []);
  t.mock.method(budget.Plan,"findOne",async () => null);
  const req = {user:{id:"a"},query:{month:"2026-01"}};
  let result;
  const res = { json(value) {result = value;} };
  await history.getTransactions(req,res);
  assert.equal(result.length,1);
  assert.equal(result[0].amount,33.34);
  assert.equal(result[0].canEdit,false);
  await dashboard.getDashboard(req,res);
  assert.equal(result.overview.totalExpense,33.34);
  assert.equal(result.monthlyTrend.spend[11],33.34);
  assert.equal(result.categorySpend["Group expense"],33.34);
});

import { goalPlan } from "../frontend/src/features/accounts/goal.mjs";

test("monthly guidance includes both endpoint months and rounds up to a paise", () => {
  const today = new Date(2026, 11, 31);
  const plan = (dueMonth, balance = 0) => goalPlan({targetPaise:10000,dueMonth},balance,today);
  assert.deepEqual(plan("2027-02"), { remaining:10000, months:3, monthly:3334 });
  assert.deepEqual(plan("2026-12", -500), { remaining:10500, months:1, monthly:10500 });
  assert.deepEqual(plan("2027-01", 4000), { remaining:6000, months:2, monthly:3000 });
  assert.deepEqual(plan("2026-11"), { remaining:10000, overdue:true });
  assert.deepEqual(plan("2026-11", 11000), { remaining:0 });
  assert.deepEqual(plan(undefined), { remaining:10000 });
});

import { comparison, difference } from "../frontend/src/features/dashboard/spending.mjs";

test("category comparisons use the prior three months including zeros and exclude the selected month", () => {
  const rows = [
    {name:"Food", amounts:[999,100,101,0,0,51]},
    {name:"Travel", amounts:[0,0,0,300,0,0]},
  ];
  assert.deepEqual(comparison(rows,true), [
    {name:"Food",current:51,prior:34,delta:17},
    {name:"Travel",current:0,prior:100,delta:-100},
  ]);
  assert.deepEqual(comparison(rows,false), [{name:"Food",current:51,prior:0,delta:51}]);
  assert.equal(difference(51,0),"No prior spend");
  assert.equal(difference(0,100),"100% lower");
  assert.equal(difference(51,34),"50% higher");
  assert.equal(difference(100,100),"No change");
});

test("budget use lists over-budget first and savings keep the latest six months",async()=>{
  const {budgetUse,monthlySavings} = await import("../frontend/src/features/dashboard/budgetUse.mjs");
  const rows = budgetUse({
    Food:{plannedAmount:100,spentAmount:40.1},Rent:{plannedAmount:50,spentAmount:60.05},
    Bonus:{plannedAmount:900,spentAmount:0},Gift:{plannedAmount:0,spentAmount:5},Idle:{plannedAmount:0,spentAmount:0},
  },[{name:"Bonus",type:"Income"},{name:"Food",type:"Expense"}]);
  assert.deepEqual(rows.map(r=>[r.name,r.left]),[["Rent",-1005],["Food",5990],["Gift",-500]]);
  assert.deepEqual(budgetUse(undefined,[]),[]);
  const labels = Array.from({length:12},(_,i)=>"M"+i);
  const months = monthlySavings({labels,income:labels.map(()=>10.1),spend:labels.map((_,i)=>i===11?20.2:0.2)});
  assert.equal(months.length,6);
  assert.deepEqual([months[0].label,months[0].saved,months[5].saved],["M6",990,-1010]);
});
