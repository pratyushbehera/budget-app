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

test('Linked history signs amounts for review, skips unusable rows and counts as linked in the preview', () => {
  const {eligibleHistory,signedPaise} = require('../server/utils/accountHistory');
  const types = new Map([['food',{type:'Expense'}],['pay',{type:'Income'}]]);
  const rows = [['food',12.34],['pay',5],['gone',5],['food',1.005],['food',-1]];
  assert.deepEqual(rows.map(([categoryId,amount])=>signedPaise({categoryId,amount},types)),[-1234,500,0,0,0]);
  assert.deepEqual(eligibleHistory('a','2026-01-31').date,{$lte:'2026-01-31'});
  const posting = {accountId:'bank',userId:'a',deltaPaise:0,historyBatchId:'batch'};
  const tx = {userId:'a',amount:1,categoryId:'food',posting};
  assert.equal(inventory([tx]).linked,1);
  assert.equal(inventory([{...tx,posting:{...posting,historyBatchId:undefined}}]).review,1);
});

test('Monthly payments clamp to February and return to the original day', () => {
  const {addMonths,addWeeks} = require('../server/utils/recurringDate');
  assert.equal(addMonths('2024-01-31'), '2024-02-29');
  assert.equal(addMonths('2024-02-29',1,31), '2024-03-31');
  assert.equal(addMonths('2025-01-31'), '2025-02-28');
  assert.equal(addWeeks('2025-12-29'), '2026-01-05');
});

test('adjustments stack with postings, preserve opening balances and track account versions', () => {
  const accounts = [{_id:'a',openingPaise:100},{_id:'b',openingPaise:0}];
  const rows = balances(accounts,[{posting:{accountId:'a',deltaPaise:-10}}],[],[
    {accountId:'a',deltaPaise:12,sequence:2},{accountId:'a',deltaPaise:-25,sequence:1},
  ]);
  assert.deepEqual(rows.map(a=>[a.balancePaise,a.adjustmentVersion]),[[77,2],[0,0]]);
  assert.equal(rows[0].openingPaise,100);
});

test('workflow rejects redirects, error pages, missing credentials and unconfirmed jobs', async () => {
  const trigger = require('./trigger-job.cjs');
  const env = {BACKEND_URL:'https://example.test',CRON_SECRET:'dummy'};
  await assert.rejects(trigger('daily',{},()=>assert.fail()),/Set BACKEND/);
  await assert.rejects(trigger('daily',{...env,BACKEND_URL:'http://example.test'},()=>assert.fail()),/HTTPS/);
  for (const status of [302,401,404,500])
    await assert.rejects(trigger('daily',env,async()=>new Response('',{status})),new RegExp(String(status)));
  for(const body of ['<html>', '{"ok":true,"job":"recurring"}'])
    await assert.rejects(trigger('daily',env,async()=>new Response(body)),/confirm/);
});

test('India calendar, month-end and weekly bill projections respect shares and completed payments', () => {
  const forecast = require('../server/utils/billForecast');
  const {indiaDay} = require('../server/utils/recurringDate');
  assert.equal(indiaDay(new Date('2026-01-31T21:30:00Z')),'2026-02-01');
  const rule = {_id:'one',userId:'a',title:'Test',amount:50,startDate:'2024-01-31',nextRunAt:'2024-01-31',frequency:'monthly'};
  assert.equal(forecast([rule],[],'2024-02-01','2024-02-29')[0].dueDate,'2024-02-29');
  assert.equal(forecast([rule],[],'2025-03-01','2025-03-31')[0].dueDate,'2025-03-31');
  const weekly = {...rule,frequency:'weekly',groupId:'g',splitDetails:[{userId:'a',shareAmount:12.35}]};
  const instances = ['approved','skipped','pending'].map((status,i)=>({status,recurringRuleId:'one',dueDate:['2024-02-07','2024-02-14','2024-02-21'][i]}));
  const rows = forecast([weekly],instances,'2024-02-01','2024-02-29');
  assert.deepEqual(rows.map(i=>[i.dueDate,i.paise]),[['2024-02-21',1235],['2024-02-28',1235]]);
});

test('Weekly spending splits the two weeks, and the email rows add up to the total', () => {
  const weeklySpend = require('../server/utils/weeklySpend');
  const weeklyInsightEmail = require('../server/utils/emailTemplates/weeklyInsightEmail');
  const row = (date,category,amount,notes) => ({date,category,amount,notes});
  const spend = weeklySpend([row('2024-03-07','Food',50),row('2024-03-08','Food',0.1),row('2024-03-09','Food',0.2),
    row('2024-03-14','Rent & <i>bills</i>',900,'March'),...['A','B','C','D'].map(name=>row('2024-03-10',name,10))],'2024-03-08');
  assert.deepEqual([spend.total,spend.previous,spend.count],[94030,5000,7]);
  assert.deepEqual(spend.largest,{name:'March',paise:90000,date:'2024-03-14'});
  const email = weeklyInsightEmail({firstName:'Asha',start:'2024-03-08',end:'2024-03-14',spend});
  assert.match(email.text,/₹890\.30 more than the 7 days before \(₹50\)/);
  assert.match(email.text,/2 other categories: ₹10\.30/);
  assert.ok(!email.html.includes('<i>bills'));
});
