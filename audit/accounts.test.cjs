const test = require('node:test');
const assert = require('node:assert/strict');
const { balances } = require('../server/utils/accountLedger');
const inventory = require('./account-preview.cjs');

test('Cash balance includes opening value, signed movements and active transfers', () => {
  const accounts = [{_id:'a',openingPaise:123},{_id:'b',openingPaise:0}];
  const postings = [100,-10].map(deltaPaise=>({posting:{accountId:'a',deltaPaise}}));
  const move = {from:'a',to:'b',amountPaise:14};
  const result = balances(accounts,postings,[move,{...move,reversedAt:new Date()}]);
  assert.deepEqual(result.map(r=>r.balancePaise),[199,14]);
  assert.deepEqual(result.map(r=>r.isDefault),[true,false]);
  assert.throws(()=>balances(accounts,[],[{...move,to:'missing'}]),/Missing/);
  assert.throws(()=>balances([{_id:'a',openingPaise:Number.MAX_SAFE_INTEGER}],postings,[]),/range/);
});

test('Legacy preview never infers a bank account or changes input', () => {
  const tx = {userId:'a',amount:1,categoryId:'food'};
  const records = [tx,{...tx,groupId:'g'},{...tx,kind:'settlement',groupId:'g'},
    {...tx,posting:{accountId:'bank',userId:'a',deltaPaise:-100}},
    {...tx,posting:{accountId:'bank',userId:'b',deltaPaise:-100}}];
  const copy = structuredClone(records);
  assert.deepEqual(inventory(records),{linked:1,unassigned:1,groupConfirmation:1,settlements:1,review:1});
  assert.deepEqual(records,copy);
});
