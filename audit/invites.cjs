const assert = require('node:assert/strict');
const {mail} = require('./emails.cjs');

exports.check = async ({server,alex,riya,a,b}) => {
  const User = require('../server/models/User');
  const Group = require('../server/models/Group');
  const GroupActivity = require('../server/models/GroupActivity');
  const Notification = require('../server/models/Notification');
  const send = async (route,body,token) => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/${route}`,{
      method:body?'POST':'GET',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
      body:body&&JSON.stringify(body)});
    return [response.status,await response.json()];
  };
  const group = await alex('POST','groups',{name:'Goa <b>\r\ntrip</b>'},201);
  const invite = 'groups/'+group._id+'/invite';
  const write = process.stderr.write;
  try {
    mail.sent.length = 0;
    for (const email of [undefined,{$ne:null},'nobody','a@b.test,c@d.test','a b@example.test']) await alex('POST',invite,{email},400);
    await riya('POST',invite,{email:'x@example.test'},403);
    assert.equal(mail.sent.length,0);

    // Someone with an account hears about it in the app and by email, whatever case the address was typed in.
    const added = await alex('POST',invite,{email:' RIYA@example.test '});
    assert.equal(added.emailSent,true);
    assert.equal(await Notification.countDocuments({recipient:b.id,relatedId:group._id,type:'Group'}),1);
    assert.equal(mail.sent.length,1);
    const [known] = mail.sent;
    assert.equal(known.to,b.email);
    assert.match(known.text,/\/groups\n/);
    assert.ok(!known.text.includes('#join='));
    assert.ok(!/[\r\n]/.test(known.subject));
    assert.ok(known.html.includes('Goa &#60;b&#62; trip') && !known.html.includes('Goa <b>'));
    assert.ok((await riya('GET','groups')).some(g=>g._id===group._id));

    // Someone without an account gets one email with a sign-up link, even if the request arrives twice.
    mail.sent.length = 0;
    const email = 'new+trip@example.test';
    await Promise.all([alex('POST',invite,{email},[200,400]),alex('POST',invite,{email},[200,400])]);
    assert.deepEqual(mail.sent.map(m=>m.to),[email]);
    assert.match(mail.sent[0].text,/\/#join=new%2Btrip%40example\.test\n/);
    assert.equal((await Group.findById(group._id)).members.filter(m=>m.email===email).length,1);

    // The invitation appears once they prove they own the address, not before.
    const [created] = await send('auth/signup',{firstName:'Nia',lastName:'',email,password:'synthetic-pass'});
    assert.equal(created,201);
    const linked = async () => (await Group.findById(group._id)).members.find(m=>m.email===email).userId;
    const otp = mail.sent.at(-1).text.match(/\d{6}/)[0];
    assert.equal((await send('auth/verify-email',{email,otp:otp==='000000'?'000001':'000000'}))[0],400);
    assert.equal(await linked(),null);
    const [verified,{token}] = await send('auth/verify-email',{email,otp});
    assert.equal(verified,200);
    const nia = await User.findOne({email});
    assert.equal(nia.lastName,'');
    assert.equal(String(await linked()),nia.id);
    assert.deepEqual((await send('groups',undefined,token))[1].map(g=>g._id),[group._id]);
    assert.equal((await send('groups/invites/accept',{groupId:group._id},token))[0],200);
    assert.equal((await Group.findById(group._id)).members.find(m=>m.email===email).status,'accepted');

    // A refused email keeps the invitation and says so.
    process.stderr.write = () => true;
    mail.refuse = true;
    const failed = await alex('POST',invite,{email:'later@example.test'});
    assert.equal(failed.emailSent,false);
    assert.match(failed.message,/could not send/);
    assert.ok(failed.group.members.some(m=>m.email==='later@example.test'));
    mail.refuse = false;

    await GroupActivity.insertMany(Array.from({length:20},()=>({groupId:group._id,type:'invite',actorId:a.id})));
    mail.sent.length = 0;
    await alex('POST',invite,{email:'many@example.test'},429);
    assert.equal(mail.sent.length,0);
    await User.deleteOne({email});
  } finally {
    process.stderr.write = write;
    mail.refuse = false;
    await GroupActivity.deleteMany({groupId:group._id});
    await Notification.deleteMany({relatedId:group._id});
    await Group.deleteOne({_id:group._id});
  }
  console.log('PASS group invitations notify and email members, and reach people who sign up later');
};
