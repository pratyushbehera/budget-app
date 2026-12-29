const assert = require('node:assert/strict');
const path = require('node:path');
const {randomUUID} = require('node:crypto');
const {chromium} = require('playwright');
const User = require('../server/models/User');
const Account = require('../server/models/Account');
const Category = require('../server/models/Category');
const {Plan} = require('../server/models/Budget');

module.exports = async ({app,server,dir,express}) => {
  const dist = path.resolve(__dirname,'../frontend/dist');
  app.use(express.static(dist));
  app.get('/{*route}', (req,res) => res.sendFile(path.join(dist,'index.html')));
  const origin = 'http://127.0.0.1:'+server.address().port;
  const password = randomUUID();
  const users = await Promise.all(['Mira','Dev'].map(firstName=>User.create({
    firstName,lastName:'Sample',email:firstName.toLowerCase()+'@example.test',
    password,isVerified:true,emailOtp:'internal-test-field',
  })));
  const userId=users[0].id;
  await Account.create({name:'Everyday',userId,type:'bank',openingPaise:1234500});
  await Category.create({name:'Food',userId,type:'Expense',group:'Needs'});
  await Plan.create({userId,data:{Food:8000}});
  const context = await chromium.launchPersistentContext(path.join(dir,'profile'), {
    executablePath:process.env.CHROMIUM||'/usr/bin/chromium',headless:true,
    args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'],
    viewport:{width:390,height:844},hasTouch:true,isMobile:true,
    env:{...process.env,HOME:dir,XDG_DATA_HOME:dir+'/data',XDG_CONFIG_HOME:dir+'/config',XDG_CACHE_HOME:dir+'/cache'},
  });
  const page=context.pages()[0];
  page.setDefaultTimeout(20000);
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const button = name=>page.getByRole('button',{name,exact:true});
  const text = name=>page.getByText(name,{exact:true}).first();
  async function capture(name) {
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.allSettled(document.getAnimations().filter(a=>a.effect.getTiming().iterations===1).map(a=>a.finished));
    });
    const sheet = page.locator('dialog.fp-sheet[open]');
    if (await sheet.count()) {
      assert.ok(await sheet.evaluate(el => el.scrollWidth <= el.clientWidth &&
        [...el.querySelectorAll('.fp-field input, .fp-field textarea')].every(input =>
          Math.abs(input.clientWidth - input.parentElement.clientWidth) <= 3)), name+' field alignment or overflow');
    }
    if (process.env.CAPTURE) await page.screenshot({path:path.join(process.env.CAPTURE,name+'.png')});
  }
  async function login(user,mobile) {
    if(mobile) await button('Login').click();
    await page.locator('input[name=email]:visible').fill(user.email);
    await page.locator('input[name=password]:visible').fill(password);
    await page.locator('button[type=submit]:visible').click();
    await text('Hi, '+user.firstName).waitFor();
    await page.waitForURL(origin+'/dashboard');
  }
  try {
    await page.goto(origin+'/');
    await button('Login').waitFor();
    await capture('Launch');
    await button('Switch theme').click();
    await page.locator('html.dark').waitFor();
    await capture('LaunchNight');
    await button('Switch theme').click();
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
    const cdp=await context.newCDPSession(page);
    const {installabilityErrors:issues}=await cdp.send('Page.getInstallabilityErrors');
    assert.deepEqual(issues,[]);
    console.log('PASS Chromium installability and service worker control');
    await login(users[0],true);
    await text('Everyday').waitFor();
    await capture('WelcomeToast');
    await page.goto(origin+'/');
    await text('₹12,345').waitFor();
    await text('Hi, Mira').waitFor();
    const profile=await page.evaluate(async()=> {
      const headers={Authorization:'Bearer '+localStorage.getItem('auth-token')};
      const res=await fetch('/api/auth/me',{headers});
      return {keys:Object.keys(await res.json()),cache:res.headers.get('cache-control')};
    });
    assert.match(profile.cache,/no-store/);
    assert.deepEqual(profile.keys.filter(k=>/password|otp|reset/i.test(k)),[]);
    await capture('StagedMobile');
    await button('Hide amounts').click();
    assert.equal(await text('₹12,345').count(),0);
    await button('Hide amounts').click();
    for(const [route,title] of [['transactions','Activity'],['groups','Money Groups'],['plan','Budget Plan'],['profile','Settings'],['chat','FinPal AI'],['categories','Categories']]) {
      await page.goto(origin+'/'+route);
      await text(title).waitFor();
      await page.evaluate(()=>document.fonts.ready);
      await capture('QA-'+route);
      if (route==='profile') {
        const weekly = state => page.getByRole('switch',{name:'Weekly spending email',checked:state,disabled:false});
        await weekly(true).click();
        await weekly(false).waitFor();
        await page.reload();
        await weekly(false).click();
        await weekly(true).waitFor();
        await button('Edit profile').click();
        await page.getByLabel('First name').fill('Mira');
        await capture('EditProfile');
        await button('Save changes').click();
        await button('Edit profile').waitFor();
        await page.getByRole('switch',{name:'Dark mode'}).click();
        await page.locator('html.dark').waitFor();
        await capture('ProfileNight');
        let release;
        const hold = new Promise(resolve => { release = resolve; });
        await page.route(origin+'/api/auth/me', async route => { await hold; await route.continue(); }, {times:1});
        await page.reload({waitUntil:'domcontentloaded'});
        await text('Loading your account…').waitFor();
        await capture('NightLoader');
        release();
        await page.getByRole('switch',{name:'Dark mode'}).click();
      }
      if (route==='chat') {
        assert.equal(await page.locator('nav[aria-label=Main]').isVisible(),false,'The chat box replaces the navigation');
        const input=await page.getByLabel('Your question').boundingBox();
        const height=await page.evaluate(()=>innerHeight);
        assert.ok(input.y+input.height<=height&&input.y>height*.8,'Chat box must sit at the bottom of the screen');
        await button('Back').click();
        await page.waitForURL(origin+'/dashboard');
      }
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,route+' overflow');
    }
    await page.setViewportSize({width:320,height:640});
    await button('Add category').click();
    await page.getByPlaceholder('Category Name (e.g., Groceries)').fill('Travel');
    await capture('NewCategory');
    await button('Add Category').click();
    await button('Edit Food').click();
    await page.getByPlaceholder('Category Name (e.g., Groceries)').fill('Rename blocked');
    await button('Save category').click();
    await text('This category is in use. Only its group can change.').waitFor();
    await button('Close').click();
    await button('Edit Travel').click();
    await page.getByPlaceholder('Category Name (e.g., Groceries)').fill('Flights');
    await button('Save category').click();
    await button('Delete Flights').click();
    await button('Delete').click();
    await button('Delete Flights').waitFor({state:'detached'});
    await page.reload();
    await button('Delete Food').waitFor();
    assert.equal(await button('Delete Flights').count(),0);
    await page.goto(origin+'/transactions');
    await page.locator('.fp-period').click();
    await capture('Period');
    await page.getByRole('button',{name:/^range$/i}).click();
    await page.getByLabel('From',{exact:true}).fill('2026-01-20');
    await page.getByLabel('To',{exact:true}).fill('2026-01-10');
    assert.ok(await button('Apply period').isDisabled());
    await page.getByLabel('To',{exact:true}).fill('2026-01-25');
    await capture('CustomPeriod');
    await button('Apply period').click();
    await text('20 Jan 26 – 25 Jan 26').waitFor();
    await page.setViewportSize({width:390,height:844});
    await page.goto(origin+'/plan');
    await button('Edit plan').click();
    await page.getByLabel('Food',{exact:true}).fill('7300');
    await capture('PlanEditor');
    await button('Save plan').click();
    await text('Budget Plan').waitFor();
    await page.reload();
    await text('₹7,300').waitFor();
    await page.goto(origin+'/groups');
    await button('New group').click();
    await page.locator('input[name=name]').fill('Coast');
    await button('Create group').click();
    await page.getByRole('button',{name:/Coast/}).click();
    await button('Edit group').click();
    await page.locator('input[name=name]').fill('Coastal trip');
    await capture('GroupEdit');
    await button('Save changes').click();
    await text('Coastal trip').waitFor();
    await button('Invite').click();
    await page.locator('input[name=email]').fill('friend@example.test');
    await button('Send invitation').click();
    await text('Members and invitations').click();
    const cancelInvite=button('Cancel invite · friend');
    await cancelInvite.waitFor();
    await capture('Members');
    await cancelInvite.click();
    await button('Cancel invite').click();
    await cancelInvite.waitFor({state:'detached'});
    await button('Delete group').click();
    await capture('DeleteGroup');
    await page.getByRole('dialog').getByRole('button',{name:'Delete group'}).click();
    await text('Money Groups').waitFor();
    await page.reload();
    await text('Money Groups').waitFor();
    assert.equal(await page.getByRole('button',{name:/Coastal trip/}).count(),0);
    console.log('PASS period validation, persisted plan, group lifecycle and invitation cancellation');
    await button('Home').click();
    await text('Everyday').waitFor();
    console.log('PASS mobile secondary routes and persisted category creation and deletion');
    await page.setViewportSize({width:1366,height:900});
    await capture('StagedDesktop');
    await button('Menu').click();
    await button('Log out').click();
    await page.waitForURL(origin+'/');
    assert.equal(await page.evaluate(()=>localStorage.getItem('auth-token')),null);
    await page.locator('input[name=email]:visible').waitFor();
    await capture('LandingDesktop');
    await login(users[1],false);
    await text('Set up a bank account, wallet or cash').waitFor();
    assert.equal(await text('Everyday').count(),0);
    assert.equal(await text('₹12,345').count(),0);
    assert.deepEqual(errors,[]);
    console.log('PASS real mobile login, launch URL, profile privacy, hiding amounts, logout and second desktop login');
    if (process.env.INSTALL_PWA==='1') {
      const manifestId=origin+'/';
      await cdp.send('PWA.install',{manifestId,installUrlOrBundleUrl:manifestId});
      try {
        await cdp.send("PWA.changeAppUserSettings",{manifestId,displayMode:"standalone"});
        const next=context.waitForEvent('page',{timeout:15000});
        await cdp.send('PWA.launch',{manifestId});
        const standalone=await next;
        await standalone.waitForURL(origin+'/dashboard');
        await standalone.getByText('Hi, Dev',{exact:true}).waitFor();
        if (process.env.CAPTURE) await standalone.screenshot({path:path.join(process.env.CAPTURE,"Installed.png")});
        assert.equal(await standalone.evaluate(()=>matchMedia('(display-mode: standalone)').matches),true);
        console.log('PASS installed Chromium PWA standalone launch');
        await standalone.waitForFunction(()=>!!navigator.serviceWorker.controller);
        await context.setOffline(true);
        await standalone.reload();
        await standalone.getByText('You’re offline').waitFor();
        await context.setOffline(false);
        await standalone.getByRole('link',{name:'Try again'}).click();
        await standalone.getByText('Hi, Dev',{exact:true}).waitFor();
        console.log('PASS installed PWA offline reload and reconnect');
        await standalone.close();
      } finally { await cdp.send('PWA.uninstall',{manifestId}); }
    }
    await capture('AccountSetup');
    await button('Add account').click();
    await page.getByLabel('Account name').fill('My wallet');
    await page.getByLabel('Opening balance').fill('502.25');
    await button('Create account').click();
    await text('My wallet').waitFor();
    await page.reload();
    await text('₹502.25').waitFor();
    const me = origin+'/api/auth/me';
    await page.route(me,route=>route.fulfill({status:503,json:{message:'Temporary outage'}}));
    await page.reload();
    await button('Try again').waitFor();
    assert.ok(await page.evaluate(()=>localStorage.getItem('auth-token')));
    await page.unroute(me);
    await button('Try again').click();
    await text('My wallet').waitFor();
    await page.route('**/api/groups',route=>route.fulfill({status:401,json:{message:'Session expired'}}));
    await page.goto(origin+'/groups');
    await text('Your session expired. Log in again to continue.').waitFor();
    assert.equal(await page.evaluate(()=>localStorage.getItem('auth-token')),null);
    await page.unroute('**/api/groups');
    await page.evaluate(()=>localStorage.setItem('auth-token','expired'));
    await page.goto(origin+'/transactions');
    await text('Your session expired. Log in again to continue.').waitFor();
    assert.equal(await page.evaluate(()=>localStorage.getItem('auth-token')),null);
    assert.equal(await text('My wallet').count(),0);
    assert.deepEqual(errors,[]);
    console.log('PASS existing-user account setup, outage retry, in-session and startup expiry');
  } catch(error) {
    await capture('StageError');
    console.log(errors);
    throw error;
  } finally {
    await context.close();
  }
};
