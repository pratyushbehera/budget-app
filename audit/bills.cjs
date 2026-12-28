const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const trigger = require('./trigger-job.cjs');
const { indiaDay } = require('../server/utils/recurringDate');
const { runRecurringCron } = require('../server/jobs/recurringCron');
const { RecurringInstance, RecurringRule } = require('../server/models/Recurring');
const Notification = require('../server/models/Notification');
const { Transaction } = require('../server/models/Budget');
const Group = require('../server/models/Group');
const { Types } = require('../server/node_modules/mongoose');

module.exports = async ({server,alex,riya,a,category}) => {
  const env = {BACKEND_URL:'https://example.test/api/',CRON_SECRET:randomUUID()};
  process.env.CRON_SECRET = env.CRON_SECRET;
  const local = (url,opts)=>fetch('http://127.0.0.1:'+server.address().port+new URL(url).pathname,opts);
  for (const job of ['daily','recurring','weekly']) {
    await assert.rejects(trigger(job,{...env,CRON_SECRET:'wrong'},local),/401/);
  }
  const overdue = await RecurringRule.create({userId:a.id,title:'Catch up',amount:5,categoryId:category.id,
    type:'expense',frequency:'weekly',startDate:'2023-01-01',nextRunAt:'2023-01-01'});
  await RecurringInstance.create({recurringRuleId:overdue.id,userId:a.id,dueDate:'2023-01-01',amount:5});
  const batch = await runRecurringCron(new Date('2023-04-01T00:00:00Z'));
  assert.equal(batch.advanced,12);
  assert.equal(batch.created,11);
  assert.equal(batch.backlog,1);
  assert.equal((await runRecurringCron(new Date('2023-04-01T00:00:00Z'))).advanced,1);
  assert.equal(await RecurringInstance.countDocuments({recurringRuleId:overdue.id}),13);
  await alex('POST','recurring-rules/'+overdue.id+'/stop',{});
  const today = indiaDay();
  const reminderDay = indiaDay(new Date(Date.now()-6*3600000));
  const startDate = indiaDay(new Date(Date.now()+86400000));
  const rule = await alex('POST','recurring-rules',{title:'Stream',amount:9.99,categoryId:category.id,
    startDate,frequency:'monthly',subscription:true},201);
  const path = 'v1/bills?month='+startDate.slice(0,7);
  const stream = async () => (await alex('GET',path)).items.filter(i=>i.ruleId===rule._id);
  assert.equal((await stream()).length,1);
  assert.equal((await stream())[0].subscription,true);
  assert.equal((await stream())[0].paise,999);
  assert.equal((await riya('GET',path)).items.length,0);
  await riya('PUT','v1/bills/'+rule._id,{subscription:false},404);
  await alex('PUT','v1/bills/'+rule._id,{subscription:false});
  assert.equal((await stream())[0].subscription,false);
  const count = await Transaction.countDocuments();
  const first = await trigger('recurring',env,local);
  assert.ok(first.reminders>=1);
  await trigger('recurring',env,local);
  assert.equal(await Notification.countDocuments({relatedId:rule._id}),1);
  await runRecurringCron(new Date(startDate+'T06:00:00Z'));
  assert.equal(await Notification.countDocuments({relatedId:rule._id}),2);
  assert.equal(await RecurringInstance.countDocuments({recurringRuleId:rule._id}),1);
  assert.ok((await RecurringRule.findById(rule._id)).nextRunAt>startDate);
  await Promise.all([trigger('daily',env,local),trigger('daily',env,local)]);
  assert.equal(await Notification.countDocuments({jobKey:'daily:'+a.id+':'+reminderDay}),1);
  assert.equal((await trigger('weekly',env,local)).job,'weekly');
  assert.equal(await Transaction.countDocuments(),count);
  await alex('POST','recurring-rules/'+rule._id+'/stop',{});
  assert.equal((await stream()).length,0);

  // Recording from the bills sheet and approving on Home share one occurrence.
  const early = await alex('POST','recurring-rules',{title:'Rent',amount:50,categoryId:category.id,
    startDate:today,frequency:'weekly'},201);
  const record = 'v1/bills/'+early._id+'/record';
  const due = await RecurringInstance.findOne({recurringRuleId:early._id});
  const upcoming = indiaDay(new Date(Date.now()+7*86400000));
  const paid = () => Transaction.countDocuments({notes:'Recurring: Rent'});
  await riya('POST',record,{dueDate:today},404);
  await alex('POST',record,{dueDate:startDate},400);
  await alex('POST',record,{dueDate:upcoming,amount:-1},400);
  assert.equal(await RecurringInstance.countDocuments({recurringRuleId:early._id}),1);
  await alex('POST',record,{dueDate:today,amount:51.5});
  await alex('POST',record,{dueDate:today},409);
  await alex('POST','recurring-instances/'+due.id+'/approve',{},400);
  assert.equal(await paid(),1);
  // Paid a week ahead: posted on the chosen day, and the job does not ask for it again.
  const ahead = await alex('POST',record,{dueDate:upcoming,date:today});
  assert.equal(ahead.transaction.date,today);
  assert.equal(ahead.transaction.amount,50);
  await runRecurringCron(new Date(upcoming+'T06:00:00Z'));
  const settled = await RecurringInstance.find({recurringRuleId:early._id});
  assert.deepEqual(settled.map(i=>i.status),['approved','approved']);
  assert.equal(await paid(),2);
  const both = await Promise.allSettled([1,2].map(()=>alex('POST',record,
    {dueDate:indiaDay(new Date(Date.now()+14*86400000))})));
  assert.equal(both.filter(i=>i.status==='fulfilled').length,1);
  assert.equal(await paid(),3);
  await Transaction.deleteMany({notes:'Recurring: Rent'});
  await alex('POST','recurring-rules/'+early._id+'/stop',{});
  // A shared bill lists the owner's share but records the full amount with its split.
  const other = new Types.ObjectId();
  const flat = await Group.create({name:'Flat',createdBy:a.id,members:[
    {userId:a.id,email:a.email,status:'accepted'},{userId:other,email:'flat@example.test',status:'accepted'}]});
  const wifi = await alex('POST','recurring-rules',{title:'Wifi',amount:100,groupId:flat.id,paidBy:a.id,
    startDate:today,frequency:'monthly',splitDetails:[{userId:a.id,email:a.email,shareAmount:40},
      {userId:other,email:'flat@example.test',shareAmount:60}]},201);
  const listed = (await alex('GET','v1/bills?month='+today.slice(0,7))).items.find(i=>i.ruleId===wifi._id);
  assert.deepEqual([listed.paise,listed.amount,listed.shared],[4000,100,true]);
  const {transaction} = await alex('POST','v1/bills/'+wifi._id+'/record',{dueDate:today,amount:listed.amount});
  assert.deepEqual([transaction.groupId,transaction.amount],[flat.id,100]);
  assert.deepEqual(transaction.splitDetails.map(i=>i.shareAmount),[40,60]);
  await Transaction.deleteOne({_id:transaction._id});
  await alex('POST','recurring-rules/'+wifi._id+'/stop',{});
  await Group.deleteOne({_id:flat.id});
  console.log('PASS bills recorded once from the sheet, Home or ahead of schedule');
  console.log('PASS authenticated workflow calls, reminder retries, forecast, subscription ownership and no auto-charge');
};
