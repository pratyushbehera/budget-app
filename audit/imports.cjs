const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { indiaDay } = require('../server/utils/recurringDate');
module.exports = async ({ alex, riya, bank, wallet, group, users, category, income, totals }) => {
  const row = {date:'2024-03-14',units:-1050,notes:'Food',reference:'abc',categoryId:category.id};
  const credit = {...row,units:1025,notes:'Pay',reference:'def',categoryId:income.id};
  const body = {rows:[row,credit],accountId:bank,confirm:true};
  const send = (data,status=200) => alex('POST','v1/imports',data,status);
  await riya('POST','v1/imports',body,404);
  await send({...body,rows:[row,{...credit,categoryId:category.id}]},400);
  await send({...body,rows:[{...row,date:'2024-02-30'}]},400);
  assert.deepEqual((await send({...body,confirm:false,rows:[row,row,credit]})).statuses,['new','duplicate','new']);
  await totals({Bank:10000,Wallet:-1335});
  const results = await Promise.all([send(body),send(body)]);
  assert.equal(results.reduce((n,r)=>n+r.added,0),2);
  await totals({Bank:9975,Wallet:-1335});
  assert.equal((await send(body)).added,0);
  const match={...row,reference:'ghi'};
  assert.deepEqual((await send({...body,rows:[match],confirm:false})).statuses,['possible']);
  assert.equal((await send({...body,rows:[match]})).added,0);
  assert.equal((await send({...body,rows:[{...match,allowMatch:true}]})).added,1);
  await totals({Bank:8925,Wallet:-1335});

  const check = async (extra, account=bank) => {
    const preview = await send({accountId:account,confirm:false,rows:[{...row,reference:randomUUID(),...extra}]});
    return preview.matches[0] && [preview.statuses[0],preview.matches[0].kind,preview.matches[0].label];
  };
  // Entries typed by hand match a few days either way. Imported ones only match their own day.
  await alex('POST','transactions',{id:'typed',category:'Food',categoryId:category.id,amount:77,date:'2024-05-10',notes:'Dinner',accountId:bank},201);
  assert.deepEqual(await check({units:-7700,date:'2024-05-13'}),['possible','entry','Dinner']);
  assert.equal(await check({units:-7700,date:'2024-05-14'}),null);
  assert.equal(await check({units:7700,date:'2024-05-10'}),null);
  assert.equal(await check({units:-7700,date:'2024-05-10'},wallet),null);
  assert.equal(await check({date:'2024-03-15'}),null);
  await alex('DELETE','transactions/typed');

  const today = indiaDay();
  const {transfer} = await alex('POST','v1/accounts/transfers',{from:bank,to:wallet,amountPaise:4321,requestId:randomUUID()},201);
  assert.deepEqual(await check({units:-4321,date:today}),['possible','transfer','Wallet']);
  assert.deepEqual(await check({units:4321,date:today},wallet),['possible','transfer','Bank']);
  assert.equal(await check({units:4321,date:today}),null);
  await alex('PUT','v1/accounts/transfers/'+transfer._id+'/reverse');
  assert.equal(await check({units:-4321,date:today}),null);

  // The bank shows the full group payment, while Activity shows a share.
  const [a,b] = users;
  const shared = {id:'cab',groupId:group,paidBy:a.id,amount:60,category:'Food',date:'2024-06-01',notes:'Cab',
    splitDetails:users.map(u=>({userId:u.id,shareAmount:30}))};
  await alex('POST','transactions',shared,201);
  assert.deepEqual(await check({units:-6000,date:'2024-06-02'}),['possible','group','Cab']);
  assert.equal(await check({units:-3000,date:'2024-06-02'}),null);
  await alex('DELETE','transactions/cab');
  const {Transaction} = require('../server/models/Budget');
  await Transaction.create({id:'repaid',userId:b.id,paidBy:b.id,groupId:group,kind:'settlement',category:'Settlement',
    amount:33,date:'2024-06-05',splitDetails:[{userId:a.id,shareAmount:33}]});
  assert.deepEqual(await check({units:3300,date:'2024-06-05'}),['possible','repayment','']);
  assert.equal(await check({units:-3300,date:'2024-06-05'}),null);
  await Transaction.deleteOne({id:'repaid'});

  // Equal purchases in one statement are separate entries when the bank's running balance differs.
  const twins = ['bal 1','bal 2'].map(reference=>({...row,date:'2024-07-01',units:-2000,notes:'Tea',reference}));
  const old = {rows:twins,accountId:bank,confirm:false,keepBalance:true};
  const preview = await send(old);
  assert.deepEqual([preview.statuses,preview.openedOn],[['new','new'],today]);
  await send({...old,keepBalance:'yes'},400);
  // Entries the opening balance already covers leave it alone and can be undone together.
  const adds = await Promise.all([send({...old,confirm:true}),send({...old,confirm:true})]);
  assert.equal(adds[0].added+adds[1].added,2);
  assert.deepEqual((await send(old)).statuses,['duplicate','duplicate']);
  await totals({Bank:8925,Wallet:-1335});
  const {batches} = await alex('GET',`v1/accounts/${bank}/history/batches`);
  assert.deepEqual([batches.reduce((n,x)=>n+x.count,0),batches.reduce((n,x)=>n+x.linked,0),batches.reduce((n,x)=>n+x.totalPaise,0)],[2,2,-4000]);
  for (const item of batches) await alex('PUT',`v1/accounts/${bank}/history/batches/${item._id}/undo`);
  await totals({Bank:8925,Wallet:-1335});
  for (const {id} of await Transaction.find({notes:'Tea',date:'2024-07-01'})) await alex('DELETE','transactions/'+id);
  await require('../server/models/HistoryBatch').deleteMany({accountId:bank});
  const many = Array.from({length:500},(_, i)=>({...row,date:'2024-08-01',units:-100-i,notes:'ब'.repeat(150),reference:'long '+i}));
  assert.equal((await send({...old,rows:many})).statuses.length,500);
  await send({...old,rows:[...many,row]},400);
  console.log('PASS statement matches with transfers, group payments, repayments, nearby dates and covered history');
  console.log('PASS preview isolation, concurrent retries, duplicates and signed postings');
};
