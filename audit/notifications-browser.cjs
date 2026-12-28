// Real service worker and notification checks against the local production preview. Only the push service is simulated.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const origin = 'http://127.0.0.1:4173';

async function run() {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium'});
  try {
    const context = await browser.newContext({viewport:{width:360,height:740},reducedMotion:'reduce'});
    await context.grantPermissions(['notifications'],{origin});
    const page = await context.newPage();
    page.setDefaultTimeout(7000);
    await page.addInitScript(() => {
      if (!sessionStorage.seeded) { sessionStorage.seeded = 1; localStorage.setItem('auth-token','test'); }
      const make = () => ({endpoint:'https://fcm.googleapis.com/fcm/send/test',
        unsubscribe:async () => { delete localStorage.device; return true; },
        toJSON:() => ({endpoint:'https://fcm.googleapis.com/fcm/send/test',keys:{}})});
      PushManager.prototype.getSubscription = async () => localStorage.device ? make() : null;
      PushManager.prototype.subscribe = async options => {
        if (!options.userVisibleOnly || options.applicationServerKey.length !== 65) throw Error('Bad subscribe options');
        localStorage.device = '1';
        return make();
      };
    });
    const saved = [];
    let fail = false;
    let notes = [];
    const user = {_id:'000000000000000000000001',firstName:'Alex',lastName:'Example',email:'alex@example.test',isVerified:true};
    await context.route('**/api/**',route => {
      const request = route.request(), path = new URL(request.url()).pathname;
      if (path === '/api/v1/push') {
        if (request.method() === 'GET') return route.fulfill({json:{publicKey:Buffer.alloc(65,4).toString('base64url')}});
        if (fail) return route.fulfill({status:500,json:{message:'Request failed'}});
        saved.push(request.postDataJSON().endpoint);
        return route.fulfill({status:201,json:{ok:true}});
      }
      if (path.startsWith('/api/notifications/')) { notes = []; return route.fulfill({json:{}}); }
      if (path === '/api/notifications') return route.fulfill({json:notes});
      return route.fulfill({json:path === '/api/auth/me' ? user : path === '/api/v1/accounts' ? {accounts:[]} : []});
    });
    const cdp = await context.newCDPSession(page);
    const registered = new Promise(resolve => cdp.on('ServiceWorker.workerRegistrationUpdated',
      ({registrations}) => registrations[0] && resolve(registrations[0].registrationId)));
    await cdp.send('ServiceWorker.enable');
    await page.goto(origin+'/dashboard');
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    const click = name => page.getByRole('button',{name,exact:true}).click();
    const toggle = page.getByRole('switch',{name:'Notify me on this device'});
    const is = state => page.locator(`[role=switch][aria-checked=${state}]`).waitFor();

    await click('Notifications');
    await is(false);
    fail = true;
    await toggle.click();
    await page.getByText(/Couldn’t change device notifications/).waitFor();
    await is(false);
    assert.equal(await page.evaluate(() => localStorage.device),undefined,'A failed save left the device subscribed');
    fail = false;
    await toggle.click();
    await is(true);
    assert.equal(saved.length,1);
    if (process.env.CAPTURE) await page.screenshot({path:process.env.CAPTURE+'/DeviceNotifications.png'});

    const id = '0000000000000000000000aa';
    notes = [{_id:id,type:'Group',title:'Trip changed',message:'Riya updated a transaction',isRead:false,createdAt:new Date().toISOString()}];
    await cdp.send('ServiceWorker.deliverPushMessage',{origin,registrationId:await registered,
      data:JSON.stringify({id,title:'Trip changed',body:'Riya updated a transaction',path:'/groups'})});
    await page.getByRole('dialog').getByText('Trip changed').waitFor();
    const shown = () => page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications())
      .map(n => [n.title,n.body,n.tag,n.data.path]));
    assert.deepEqual(await shown(),[['Trip changed','Riya updated a transaction',id,'/groups']]);

    const [worker] = context.serviceWorkers();
    await worker.evaluate(async () => {
      const [notification] = await self.registration.getNotifications();
      const event = new ExtendableEvent('notificationclick');
      Object.defineProperty(event,'notification',{value:{data:notification.data,close() {}}});
      self.dispatchEvent(event);
    });
    await page.waitForURL(origin+'/groups');

    await click('Notifications');
    await click('Remove: Trip changed');
    await page.getByText('You’re all caught up.').waitFor();
    await page.waitForFunction(async () => !(await (await navigator.serviceWorker.ready).getNotifications()).length);

    // A reload hands the device to the signed-in account. Logging out stops it.
    const before = saved.length;
    await page.reload();
    await page.getByRole('button',{name:'Menu',exact:true}).waitFor();
    for (let i = 0; saved.length === before && i < 50; i++) await page.waitForTimeout(50);
    assert.ok(saved.length > before);
    await click('Menu');
    await click('Log out');
    await page.waitForFunction(() => !localStorage.device);
    console.log('PASS device switch, push display, tap to open, removal from the device and sign-out');
  } finally { await browser.close(); }
}
run().catch(err => { console.error(err); process.exitCode = 1; });
