const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { once } = require('node:events');
const path = require('node:path');
const express = require('node:module').createRequire(require.resolve('../server/package.json'))('express');

async function run() {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium'});
  // Older Chromium versions may keep a worker online when only the tab is offline.
  // Drop connections at the origin as well, without affecting the shared preview.
  const dist = path.resolve(__dirname, '../frontend/dist');
  const app = express();
  let disconnected = false;
  app.use((req, res, next) => disconnected ? req.socket.destroy() : next());
  app.use(express.static(dist));
  app.get('/dashboard', (req, res) => res.sendFile(path.join(dist, 'index.html')));
  const server = app.listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const origin = 'http://127.0.0.1:' + server.address().port;
    const context = await browser.newContext({viewport:{width:360,height:740}});
    const page = await context.newPage();
    await page.goto(origin, {waitUntil:'domcontentloaded'});
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    disconnected = true;
    await context.setOffline(true);
    const fallback = await page.goto(origin+'/dashboard');
    assert.ok(fallback.fromServiceWorker());
    await page.getByRole('heading',{name:'You’re offline'}).waitFor();
    assert.deepEqual(await page.evaluate(()=>caches.keys()),[]);
    assert.equal(await page.evaluate(()=>fetch('/api/dashboard').then(()=>true,()=>false)),false);
    if (process.env.CAPTURE) await page.screenshot({path:process.env.CAPTURE+'/Offline.png'});
    disconnected = false;
    await context.setOffline(false);
    await page.getByRole('link',{name:'Try again'}).click();
    await page.locator('#root').waitFor({state:'attached'});
    console.log('PASS offline fallback, API isolation and reconnect');
  } finally { server.close(); await browser.close(); }
}
run().catch(err=>{console.error(err);process.exitCode=1;});
