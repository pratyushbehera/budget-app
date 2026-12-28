const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const trigger = require('./trigger-job.cjs');
const { indiaDay } = require('../server/utils/recurringDate');
const { runRecurringCron } = require('../server/jobs/recurringCron');
const { RecurringInstance, RecurringRule } = require('../server/models/Recurring');
const Notification = require('../server/models/Notification');
const { Transaction } = require('../server/models/Budget');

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
  console.log('PASS authenticated workflow calls, reminder retries, forecast, subscription ownership and no auto-charge');
};
