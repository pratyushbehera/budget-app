const assert = require('node:assert/strict');
const { createRequire } = require('node:module');
const serverRequire = createRequire(require.resolve('../server/package.json'));
const nodemailer = serverRequire('nodemailer');

// Stands in for the mail server. Install before the backend loads, because it creates its transport once.
const mail = { sent: [], refuse: false };
exports.mail = mail;
exports.install = () => {
  nodemailer.createTransport = () => ({
    sendMail: async message => {
      if (mail.refuse) throw Object.assign(new Error('refused for '+message.to),{code:'EAUTH',responseCode:535});
      mail.sent.push(message);
    },
  });
};

exports.check = async ({server,alex,a,b}) => {
  const User = require('../server/models/User');
  const Notification = require('../server/models/Notification');
  const { runWeeklyInsight } = require('../server/jobs/notificationJobs');
  const post = async (route,body) => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/auth/${route}`,{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    return [response.status,await response.json()];
  };
  const logged = [];
  const write = process.stderr.write;
  process.stderr.write = line => { logged.push(line); return true; };
  try {
    mail.sent.length = 0;
    const person = {firstName:'<b>Zed</b>',lastName:'Example',email:'zed@example.test',password:'synthetic-pass'};
    mail.refuse = true;
    const [created,signup] = await post('signup',person);
    assert.equal(created,201);
    assert.equal(signup.emailSent,false);
    assert.equal((await post('resend-email-otp',{email:person.email}))[0],502);
    assert.equal((await post('forgot-password',{email:person.email}))[0],502);
    assert.deepEqual(JSON.parse(logged.find(line=>line.includes('Send email'))),
      {operation:'Send email',kind:'Error',code:'EAUTH',status:535});
    assert.ok(!logged.join('').includes(person.email));

    mail.refuse = false;
    assert.equal((await post('resend-email-otp',{email:person.email}))[0],200);
    const code = mail.sent.at(-1);
    assert.match(code.text,/\d{6}/);
    assert.ok(code.html.includes('&#60;b&#62;Zed') && !code.html.includes('<b>Zed'));
    assert.equal((await post('verify-email',{email:person.email,otp:code.text.match(/\d{6}/)[0]}))[0],200);
    assert.equal((await post('forgot-password',{email:person.email}))[0],200);
    assert.match(mail.sent.at(-1).text,/\/reset-password\/[0-9a-f]{40}/);
    await User.deleteOne({email:person.email});

    // Only a verified address gets the weekly email, once, and a failed one is sent by the next run.
    const week = new Date('2024-03-14T10:00:00Z');
    mail.sent.length = 0;
    assert.equal((await runWeeklyInsight(week)).emails,0);
    await User.updateOne({_id:a.id},{isVerified:true});
    mail.refuse = true;
    let run = await runWeeklyInsight(week);
    assert.deepEqual([run.emails,run.emailFailures],[0,1]);
    mail.refuse = false;
    run = await runWeeklyInsight(week);
    assert.deepEqual([run.insights,run.emails,run.emailFailures],[0,1,0]);
    assert.equal((await runWeeklyInsight(week)).emails,0);
    assert.deepEqual(mail.sent.map(m=>m.to),[a.email]);
    assert.match(mail.sent[0].subject,/₹21 spent/);
    assert.ok(!mail.sent[0].text.includes(b.email));
    assert.ok((await Notification.findOne({jobKey:`weekly:${a.id}:2024-03-14`})).emailedAt);
    // Turning it off in Settings stops the email and keeps the in-app insight. Accounts from before the switch are on.
    await User.collection.updateOne({_id:a._id},{$unset:{weeklyEmail:1}});
    assert.equal((await alex('GET','auth/me')).weeklyEmail,true);
    await alex('PUT','auth/profile',{weeklyEmail:false});
    assert.equal((await alex('GET','auth/me')).weeklyEmail,false);
    await alex('PUT','auth/profile',{firstName:'Alex'});
    assert.equal((await alex('GET','auth/me')).lastName,'Example');
    assert.equal((await alex('PUT','auth/profile',{lastName:''})).lastName,'');
    await alex('PUT','auth/profile',{lastName:'Example'});
    const next = new Date('2024-03-15T10:00:00Z');
    run = await runWeeklyInsight(next);
    assert.ok(run.insights>=1);
    assert.equal(run.emails,0);
    await alex('PUT','auth/profile',{weeklyEmail:true});
    assert.equal((await runWeeklyInsight(next)).emails,1);
    await User.updateOne({_id:a.id},{isVerified:false});
  } finally {
    process.stderr.write = write;
    mail.refuse = false;
  }
  console.log('PASS emails report failures, escape names and weekly insights are emailed once');
};
