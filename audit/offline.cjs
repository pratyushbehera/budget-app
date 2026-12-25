const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const origin = 'http://127.0.0.1:4173';

async function run() {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium'});
  try {
    const context = await browser.newContext({viewport:{width:360,height:740}});
    const page = await context.newPage();
    await page.goto(origin, {waitUntil:'domcontentloaded'});
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    await context.setOffline(true);
    await page.goto(origin+'/dashboard');
    await page.getByRole('heading',{name:'You’re offline'}).waitFor();
    assert.deepEqual(await page.evaluate(()=>caches.keys()),[]);
    assert.equal(await page.evaluate(()=>fetch('/api/dashboard').then(()=>true,()=>false)),false);
    if (process.env.CAPTURE) await page.screenshot({path:process.env.CAPTURE+'/Offline.png'});
    await context.setOffline(false);
    await page.getByRole('link',{name:'Try again'}).click();
    await page.locator('#root').waitFor({state:'attached'});
    console.log('PASS offline fallback, API isolation and reconnect');
  } finally { await browser.close(); }
}
run().catch(err=>{console.error(err);process.exitCode=1;});
