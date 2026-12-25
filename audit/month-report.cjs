const assert = require('node:assert/strict');
const { Plan, Transaction } = require('../server/models/Budget');
const { monthReport } = require('../server/utils/monthReport');

module.exports = async function testReports({app, alex, riya, a, category, income}) {
  app.use('/api/dashboard', require('../server/routes/dashboardRoutes'));
  app.use('/api/v1/plans', require('../server/routes/rolloverRoutes'));
  const userId = a.id;
  const plan = await Plan.create({userId,data:{Food:100, Pay:500}});
  const add = (date, amount, cat=category) => Transaction.create({
    id:'report-'+date+'-'+cat.id, date, amount, userId, category:cat.name, categoryId:cat.id,
  });
  await add('2023-01-01',10);
  await add('2023-12-31',20.01);
  await add('2023-12-31',500,income);
  await add('2024-01-01',15);
  await add('2024-02-01',30);
  const get = () => alex('GET','dashboard?month=2024-01');
  const result = await get();
  assert.equal(result.monthlyTrend.yoy.spendChangePercent,50);
  assert.equal(result.report.available,7999);
  assert.equal(result.report.budget,10000);
  assert.deepEqual(result.report.categories,[{name:'Food',current:1500,previous:2001}]);
  const path = 'v1/plans/2024-01/rollover';
  const enable = {enabled:true,base:10000};
  await riya('PUT',path,enable,404);
  await alex('PUT',path,{...enable, base:999},409);
  await alex('PUT','v1/plans/2024-13/rollover',enable,400);
  await alex('PUT',path,enable);
  await alex('PUT',path,enable);
  assert.equal((await get()).report.budget,17999);
  assert.equal((await alex('GET','dashboard?month=2024-02')).report.budget,10000);
  await Plan.updateOne({_id:plan.id},{$set:{'data.Food':110}});
  await add('2023-12-15',10);
  assert.equal((await get()).report.budget,17999);
  await alex('PUT',path,{enabled:false});
  assert.equal((await get()).report.budget,11000);
  assert.equal(monthReport(500,500,{Food:8},{}).budget,500);
  console.log('PASS January report, year-over-year, rollover, retries, ownership, edits and removal');
};
