// Isolated HTTP regression test. Never reads MONGODB_URI or application secrets.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { randomUUID } = require('node:crypto');
const serverRequire = require('node:module').createRequire(require.resolve('../server/package.json'));
const mongoose = serverRequire('mongoose');

const jwt = serverRequire('jsonwebtoken');
const User = require('../server/models/User');
const Category = require('../server/models/Category');
const Group = require('../server/models/Group');
const Account = require('../server/models/Account');
const Transfer = require('../server/models/Transfer');
const { Transaction } = require('../server/models/Budget');

async function run() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'finpal-test-'));
  const port = 30000 + Math.floor(Math.random() * 20000);
  const mongo = spawn(process.env.MONGOD || 'mongod', [
    '--dbpath', dir, '--bind_ip', '127.0.0.1', '--port', String(port),
    '--nounixsocket', '--logpath', path.join(dir, 'mongo.log'),
  ]);
  let server;
  try {
    await once(mongo, 'spawn');
    for (let i = 0; i < 150; i++) {
      if (mongo.exitCode !== null) throw new Error('Test mongod exited during startup');
      const log = path.join(dir, 'mongo.log');
      if (fs.existsSync(log) && fs.readFileSync(log, 'utf8').includes('Waiting for connections')) break;
      if (i === 149) throw new Error('Test mongod startup timeout');
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    process.env.MONGODB_URI = `mongodb://127.0.0.1:${port}/finpal_test`;
    await require("../server/config/db")();
    await Promise.all([Account.init(), require('../server/models/BalanceAdjustment').init(), Transfer.init(), Transaction.init(), require('../server/models/RepaymentPosting').init(), require('../server/models/HistoryBatch').init()]);
    process.env.JWT_SECRET = randomUUID();
    process.env.EMAIL_PROVIDER = 'brevo';
    require('./emails.cjs').install();
    const backend = require('../server/index');
    const app = process.env.STAGE_WEB === '1' ? serverRequire('express')() : backend;
    if (app !== backend) app.use((req,res,next) => req.path.startsWith("/api/") ? backend(req,res,next) : next());
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    if (process.env.STAGE_WEB === "1") {
      await require("./staging.cjs")({app,server,dir,express:serverRequire("express")});
      return;
    }
    const anon = await fetch(`http://127.0.0.1:${server.address().port}/api/ai/chat`,{method:'POST'});
    assert.equal(anon.status,401);
    assert.match(anon.headers.get('cache-control'),/no-store/);
    const users = await Promise.all(['Alex', 'Riya'].map(firstName => User.create({
      firstName, lastName:'Example', email:firstName+'@example.test', password:randomUUID(),
    })));
    const [a,b] = users;
    const api = user => async (method, route, body, status=200) => {
      const response = await fetch(`http://127.0.0.1:${server.address().port}/api/${route}`, {
        method, headers:{'Content-Type':'application/json',
          Authorization:'Bearer '+jwt.sign({id:user.id},process.env.JWT_SECRET)},
        body:JSON.stringify(body),
      });
      const result = await response.json();
      assert.ok([].concat(status).includes(response.status),route+' '+response.status+' '+JSON.stringify(result));
      return result;
    };
    const alex = api(a), riya = api(b);
    const base = 'v1/accounts', transfers = base+'/transfers';
    const category = await Category.create({userId:a.id,name:'Food',type:'Expense',group:'Needs'});
    const income = await Category.create({userId:a.id,name:'Pay',type:'Income',group:'Income'});
    const tx = {id:'meal',category:'Food',categoryId:category.id,amount:12.34,date:'2026-01-15'};
    await riya("DELETE","categories/"+category.id,undefined,404);
    await alex("POST","categories",{name:" food ",group:"Needs",type:"Expense"},409);
    await riya("POST","transactions",{...tx,accountId:null},400);
    await alex("POST","transactions",{...tx,amount:1.001,accountId:null},400);
    await alex("POST","transactions",{...tx,date:"2025-02-29"},400);
    await alex('POST','transactions',{...tx,id:'old'},201);
    await alex('DELETE','categories/'+category.id,undefined,409);
    const create = async (client,name,type,openingPaise) =>
      (await client('POST',base,{name,type,openingPaise},201)).account._id;
    const bank = await create(alex,'Bank','bank',10000);
    const wallet = await create(alex,'Wallet','wallet',0);
    const other = await create(riya,'Cash','cash',100);
    const edit = {name:"Pocket",type:"wallet",goal:{name:"Trip",targetPaise:50000},openingPaise:999};
    await riya("PUT",base+"/"+wallet,edit,404);
    await alex("PUT",base+"/"+wallet,{...edit,goal:{name:"Trip",targetPaise:0}},400);
    for (const dueMonth of ["2027-13","2027-00","2027-1",["2027-01"],null])
      await alex("PUT",base+"/"+wallet,{...edit,goal:{...edit.goal,dueMonth}},400);
    const dated = {...edit,goal:{...edit.goal,dueMonth:"2027-01"}};
    await alex("PUT",base+"/"+wallet,dated);
    assert.equal((await alex("GET",base)).accounts.find(a=>a._id===wallet).goal.dueMonth,"2027-01");
    const saved = (await alex("PUT",base+"/"+wallet,edit)).account;
    assert.equal(saved.goal.dueMonth,undefined);
    assert.equal(saved.goal.targetPaise,50000);
    assert.equal(saved.openingPaise,0);
    assert.equal((await alex("PUT",base+"/"+wallet,{...edit,name:"Wallet",goal:null})).account.goal,undefined);
    const totals = async expected => {
      const {accounts} = await alex('GET',base);
      assert.deepEqual(Object.fromEntries(accounts.map(r=>[r.name,r.balancePaise])),expected);
    };
    await require('./reconcile.cjs')({alex,riya,base,bank,totals});
    await alex('PUT','transactions/old',{notes:'legacy'});
    await totals({Bank:10000,Wallet:0});
    await alex('POST','transactions',tx,201);
    await totals({Bank:8766,Wallet:0});
    await alex('PUT','transactions/meal',{amount:20});
    await totals({Bank:8000,Wallet:0});
    await alex('PUT','transactions/meal',{accountId:wallet,categoryId:income.id,category:'Pay'});
    await totals({Bank:10000,Wallet:2000});
    await alex('PUT','transactions/meal',{accountId:other},400);
    await alex('DELETE','transactions/meal');
    await totals({Bank:10000,Wallet:0});
    await alex('PUT',base+'/'+wallet+'/default');
    await alex('POST','transactions',{...tx,id:'next'},201);
    await totals({Bank:10000,Wallet:-1234});
    console.log('PASS legacy, defaults, edits, ownership, deletion and category direction');

    const move = {from:bank,to:wallet,amountPaise:2500,requestId:randomUUID()};
    await alex('POST',transfers,{...move,to:other},404);
    await alex('POST',transfers,{...move,to:bank},400);
    await alex('POST',transfers,{...move,amountPaise:1.2},400);
    const results = await Promise.all(Array.from({length:6},()=>alex('POST',transfers,move,[200,201])));
    const {transfer} = results[0];
    assert.ok(results.every(r=>r.transfer._id === transfer._id));
    await alex('POST',transfers,{...move,amountPaise:1},409);
    assert.equal((await alex('GET',transfers)).transfers.length,1);
    assert.equal((await riya('GET',transfers)).transfers.length,0);
    await totals({Bank:7500,Wallet:1266});
    assert.equal((await alex('GET','transactions')).length,2);
    const reverse = transfers+'/'+transfer._id+'/reverse';
    await riya('PUT',reverse,undefined,404);
    await alex('PUT',reverse);
    await alex('PUT',reverse);
    await totals({Bank:10000,Wallet:-1234});
    console.log('PASS transfer retries, reversal, isolation and conservation');

    const group = await Group.create({name:'Trip',createdBy:a.id,
      members:users.map(u=>({userId:u.id,email:u.email,status:'accepted'}))});
    const shared = {...tx,id:'trip',groupId:group.id,paidBy:b.id,amount:10,
      splitDetails:users.map(u=>({userId:u.id,shareAmount:5}))};
    await alex('POST','transactions',{...shared,accountId:bank},400);
    await alex('POST','transactions',shared,201);
    const cash = async () => (await riya('GET',base)).accounts[0].balancePaise;
    assert.equal(await cash(),100);
    await riya('PUT','transactions/trip',{accountId:other});
    assert.equal(await cash(),-900);
    const personal = (await alex('GET','transactions')).find(r=>r.id==='trip');
    assert.equal(personal.amount,5);
    assert.equal(personal.accountId,undefined);
    assert.equal((await Transaction.findOne({id:'trip'})).posting,undefined);
    await riya('PUT','transactions/trip',{paidBy:a.id});
    assert.equal(await cash(),100);
    await totals({Bank:10000,Wallet:-1234});
    console.log('PASS group confirmation, full payment, private account and payer change');

    const invited = await Group.create({name:'Invite',createdBy:a.id,members:[
      {userId:a.id,email:a.email,status:'accepted'},{userId:b.id,email:b.email,status:'pending'}]});
    const respond = (client,body,status) => client('POST','groups/invites/accept',body,status);
    await respond(riya,{groupId:{groupId:invited.id}},400);
    await respond(alex,{groupId:invited.id,reject:true},404);
    await respond(riya,{groupId:invited.id,reject:true});
    assert.equal((await Group.findById(invited.id)).members.length,1);
    await respond(riya,{groupId:invited.id},404);
    await Group.updateOne({_id:invited.id},{$push:{members:{email:b.email,status:'pending'}}});
    await respond(riya,{groupId:invited.id});
    const joined = (await Group.findById(invited.id)).members[1];
    assert.deepEqual([joined.status,String(joined.userId)],['accepted',b.id]);
    await Group.deleteOne({_id:invited.id});
    console.log('PASS invite acceptance, decline and ownership');

    const {RecurringRule,RecurringInstance} = require('../server/models/Recurring');
    const rule = await RecurringRule.create({userId:a.id,title:'Lunch',type:'expense',
      category:'Food',categoryId:category.id,amount:1.01,frequency:'weekly',
      startDate:tx.date,nextRunAt:tx.date});
    const instance = await RecurringInstance.create({recurringRuleId:rule.id,userId:a.id,
      dueDate:tx.date,amount:1.01});
    const approve = 'recurring-instances/'+instance.id+'/approve';
    await Promise.all([alex('POST',approve,{},[200,400,409]),alex('POST',approve,{},[200,400,409])]);
    await totals({Bank:10000,Wallet:-1335});
    assert.equal(await Transaction.countDocuments({recurringInstanceId:instance.id}),1);
    assert.equal((await RecurringInstance.findById(instance.id)).status,'approved');
    await RecurringInstance.updateOne({_id:instance.id},{$set:{status:'pending',transactionId:null}});
    assert.equal((await alex('POST',approve,{})).recovered,true);
    await totals({Bank:10000,Wallet:-1335});
    const {runRecurringCron} = require('../server/jobs/recurringCron');
    await runRecurringCron(new Date(tx.date+'T08:00:00Z'));
    assert.equal((await RecurringRule.findById(rule.id)).nextRunAt,'2026-01-22');
    assert.equal((await RecurringInstance.findById(instance.id)).status,'approved');
    console.log('PASS recurring approval charged once and schedule advanced');
    await require("./month-report.cjs")({app, alex, riya, a, category, income});
    await require("./imports.cjs")({alex, riya, bank, wallet, group:group.id, users, category, income, totals});
    const jobs = require("../server/jobs/notificationJobs");
    const Notification = require("../server/models/Notification");
    await jobs.runDailyReminder(new Date("2024-03-14T10:00:00Z"));
    assert.equal(await Notification.countDocuments({recipient:a.id,type:"Reminder"}),0);
    // A run delayed past midnight in India still checks the day it was scheduled for.
    await jobs.runDailyReminder(new Date("2024-03-14T18:53:00Z"));
    assert.equal(await Notification.countDocuments({recipient:a.id,type:"Reminder"}),0);
    await jobs.runDailyReminder(new Date("2024-03-15T18:53:00Z"));
    const late = await Notification.findOne({jobKey:"daily:"+a.id+":2024-03-15"});
    assert.match(late.message,/yesterday/);
    await jobs.runDailyReminder(new Date("2024-03-15T14:17:00Z"));
    assert.equal(await Notification.countDocuments({recipient:a.id,type:"Reminder"}),1);
    const week = new Date("2024-03-14T10:00:00Z");
    assert.ok((await jobs.runWeeklyInsight(week)).insights>=1);
    assert.equal((await jobs.runWeeklyInsight(week)).insights,0);
    assert.match((await Notification.findOne({recipient:a.id,type:"Insight"})).message,/₹21\.00/);
    console.log("PASS real app export, private API headers and notification accounting");
    await require('./emails.cjs').check({server,alex,a,b});
    await require('./invites.cjs').check({server,alex,riya,a,b});
    await require('./bills.cjs')({server,alex,riya,a,category});
    await require('./notifications.cjs')({alex,riya,a,b});
    await require('./history.cjs')({alex,riya,a,b,category,income,bank,groupId:group.id});
    await require('./repayments.cjs')({api});
    await require('./settle-all.cjs')({api});
    await require('./join.cjs')({api});
    await require('./group-email.cjs')({api,server});
    await require('./goals.cjs')({api});
    await require('./cards.cjs')({api,riya});
    await require('./chat.cjs').check({server,alex,a,b});
    if (process.env.CHECK_BROWSER === '1') {
      const user = await User.create({firstName:'Sam',lastName:'Example',
        email:'sam@example.test',password:randomUUID(),isVerified:true});
      await require('./ledger-browser.cjs')({app,server,user,friends:users,
        token:jwt.sign({id:user.id},process.env.JWT_SECRET)});
    }
  } finally {
    if (server) server.close();
    await mongoose.disconnect();
    if (mongo.pid && mongo.exitCode === null && !mongo.signalCode) {
      const exited = once(mongo,'exit');
      mongo.kill();
      await exited;
    }
    fs.rmSync(dir,{recursive:true,force:true});
  }
}
run().catch(err=>{console.error(err); process.exitCode=1;});
