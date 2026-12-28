const assert = require('node:assert/strict');
const { createECDH, randomBytes } = require('node:crypto');
const { EventEmitter } = require('node:events');
const https = require('node:https');
const { createRequire } = require('node:module');
const { pathToFileURL } = require('node:url');
const serverRequire = createRequire(require.resolve('../server/package.json'));
const ece = serverRequire('http_ece');
const Notification = require('../server/models/Notification');
const PushSubscription = require('../server/models/PushSubscription');
const { runDailyReminder } = require('../server/jobs/notificationJobs');
const { notify } = require('../server/utils/notify');

// Stands in for the browsers' push service. The app encrypts and signs real requests, and nothing leaves this machine.
module.exports = async ({alex,riya,a,b}) => {
  const webpush = await import(pathToFileURL(serverRequire.resolve('web-push')));
  const realRequest = https.request;
  const sent = [];
  const secrets = {};
  let status = 201;
  https.request = (options,respond) => {
    assert.equal(options.hostname,'fcm.googleapis.com');
    assert.match(options.headers.Authorization,/^vapid t=/);
    const name = options.path.split('/').pop();
    return Object.assign(new EventEmitter(),{
      write: body => sent.push([name,JSON.parse(ece.decrypt(body,{version:'aes128gcm',...secrets[name]}))]),
      end: () => {
        const response = Object.assign(new EventEmitter(),{statusCode:status,headers:{}});
        respond(response);
        setImmediate(()=>response.emit('end'));
      },
    });
  };
  const device = name => {
    const privateKey = createECDH('prime256v1');
    const auth = randomBytes(16).toString('base64url');
    const p256dh = privateKey.generateKeys('base64url');
    secrets[name] = {privateKey,authSecret:auth};
    return {endpoint:'https://fcm.googleapis.com/fcm/send/'+name,keys:{p256dh,auth}};
  };
  try {
    assert.equal((await alex('GET','v1/push')).publicKey,null);
    const keys = webpush.generateVAPIDKeys();
    process.env.VAPID_PUBLIC_KEY = keys.publicKey;
    process.env.VAPID_PRIVATE_KEY = keys.privateKey;
    assert.equal((await alex('GET','v1/push')).publicKey,keys.publicKey);

    const phone = device('phone');
    for (const endpoint of ['http://fcm.googleapis.com/x','https://127.0.0.1/x','https://fcm.googleapis.com.evil.test/x',
      'https://evilfcm.googleapis.com/x','https://fcm.googleapis.com:8443/x','https://u@fcm.googleapis.com/x',{$ne:null},undefined])
      await alex('POST','v1/push',{...phone,endpoint},400);
    await alex('POST','v1/push',{...phone,keys:{...phone.keys,auth:'short'}},400);
    await alex('POST','v1/push',phone,201);
    await alex('POST','v1/push',phone,201);
    assert.equal(await PushSubscription.countDocuments(),1);

    // An invited person without an account must not stop the others from hearing about it.
    await notify([{recipient:undefined,title:'x',message:'x'},{recipient:a.id,type:'Group',title:'Trip',message:'Changed'},
      {recipient:b.id,type:'Group',title:'Trip',message:'Changed'}]);
    assert.equal(sent.length,1);
    assert.deepEqual([sent[0][0],sent[0][1].title,sent[0][1].path],['phone','Trip','/groups']);

    // The same browser signed in as someone else stops receiving the first person's notifications.
    await riya('POST','v1/push',phone,201);
    sent.length = 0;
    await notify([{recipient:a.id,title:'Private',message:'x'}]);
    assert.equal(sent.length,0);
    await alex('POST','v1/push',phone,201);

    const day = new Date('2024-05-01T14:17:00Z');
    await runDailyReminder(day);
    await runDailyReminder(day);
    assert.equal(sent.length,1);
    const jobKey = 'daily:'+a.id+':2024-05-01';
    const reminder = await Notification.findOne({jobKey});
    assert.equal(sent[0][1].id,reminder.id);
    await riya('DELETE','notifications/'+reminder.id,undefined,404);
    await alex('DELETE','notifications/nonsense',undefined,404);
    await alex('DELETE','notifications/'+reminder.id);
    await alex('DELETE','notifications/'+reminder.id,undefined,404);
    assert.equal(await Notification.countDocuments({jobKey}),0);
    await runDailyReminder(day);
    assert.equal(await Notification.countDocuments({jobKey}),0,'A retried job brought a removed reminder back');
    assert.equal(sent.length,1);

    await alex('DELETE','notifications',undefined,400);
    await alex('DELETE','notifications?until=nonsense',undefined,400);
    const newest = (await alex('GET','notifications'))[0];
    await new Promise(resolve=>setTimeout(resolve,5));
    await notify([{recipient:a.id,title:'Unseen',message:'x'}]);
    const others = await Notification.countDocuments({recipient:b.id});
    assert.ok(others>0);
    await alex('DELETE','notifications?until='+encodeURIComponent(newest.createdAt));
    assert.deepEqual((await alex('GET','notifications')).map(n=>n.title),['Unseen']);
    assert.equal(await Notification.countDocuments({recipient:b.id}),others);

    // A temporary failure keeps the device. A closed subscription is dropped.
    status = 503;
    await notify([{recipient:a.id,title:'x',message:'x'}]);
    assert.equal(await PushSubscription.countDocuments({userId:a.id}),1);
    status = 410;
    await notify([{recipient:a.id,title:'x',message:'x'}]);
    assert.equal(await PushSubscription.countDocuments({userId:a.id}),0);
    status = 201;

    for (let i=0;i<12;i++) await alex('POST','v1/push',device('d'+i),201);
    assert.equal(await PushSubscription.countDocuments({userId:a.id}),10);
    assert.equal(await PushSubscription.countDocuments({endpoint:/d0$/}),0);
    console.log('PASS device notifications, shared browsers, removal, clear all and reminder retries');
  } finally {
    https.request = realRequest;
    delete process.env.VAPID_PUBLIC_KEY;
    delete process.env.VAPID_PRIVATE_KEY;
  }
};
