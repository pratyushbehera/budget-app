// Follows the profile page's Claude Desktop steps against disposable local services.
// Build the frontend with VITE_BACKEND_URL='' and VITE_MCP_URL=http://localhost:3001/api/mcp/sse first.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { randomUUID } = require('node:crypto');
const { createRequire } = require('node:module');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..');
const serverRequire = createRequire(path.join(root, 'server/package.json'));
const mcpRequire = createRequire(path.join(root, 'mcp-server/package.json'));
const { Client } = mcpRequire('@modelcontextprotocol/sdk/client/index.js');
const { StdioClientTransport } = mcpRequire('@modelcontextprotocol/sdk/client/stdio.js');
const MCP_PORT = 3001;

async function until(check, message) {
  for (let i = 0; i < 150; i++) {
    if (await check()) return;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error(message);
}

// Reports the status a client would see if the connector were served from this host name.
function statusFor(host, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = require('node:http').get({
      host: '127.0.0.1', port: MCP_PORT, path: '/api/mcp/sse', headers: { host, ...headers },
    }, res => { resolve(res.statusCode); req.destroy(); });
    req.on('error', reject);
  });
}

async function run() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'finpal-connector-'));
  const mongoPort = 30000 + Math.floor(Math.random() * 20000);
  const children = [];
  let browser, server, client;
  const mongoose = serverRequire('mongoose');
  try {
    children.push(spawn(process.env.MONGOD || 'mongod', ['--dbpath', dir, '--bind_ip', '127.0.0.1',
      '--port', String(mongoPort), '--nounixsocket', '--logpath', path.join(dir, 'mongo.log')]));
    await once(children[0], 'spawn');
    const log = path.join(dir, 'mongo.log');
    await until(() => fs.existsSync(log) && fs.readFileSync(log, 'utf8').includes('Waiting for connections'), 'mongod startup timeout');

    process.env.MONGODB_URI = `mongodb://127.0.0.1:${mongoPort}/finpal_test`;
    await require('../server/config/db')();
    process.env.JWT_SECRET = randomUUID();
    process.env.EMAIL_PROVIDER = 'brevo';
    const express = serverRequire('express');
    const backend = require('../server/index');
    const app = express();
    const dist = path.join(root, 'frontend/dist');
    app.use((req, res, next) => req.path.startsWith('/api/') ? backend(req, res, next) : next());
    app.use(express.static(dist));
    app.get('/{*route}', (req, res) => res.sendFile(path.join(dist, 'index.html')));
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const origin = `http://127.0.0.1:${server.address().port}`;

    const User = require('../server/models/User');
    const password = randomUUID();
    const [mira, dev] = await Promise.all(['Mira', 'Dev'].map(firstName => User.create({
      firstName, lastName: 'Sample', email: firstName.toLowerCase() + '@example.test', password, isVerified: true,
    })));

    // API_TOKEN belongs to another account. A remote caller must never be given it.
    const other = serverRequire('jsonwebtoken').sign({ id: dev.id }, process.env.JWT_SECRET, { expiresIn: '24h' });
    const mcp = spawn(process.execPath, ['api/index.js'], {
      cwd: path.join(root, 'mcp-server'), stdio: ['ignore', 'pipe', 'inherit'],
      env: { ...process.env, PORT: String(MCP_PORT), API_URL: origin + '/api', API_TOKEN: other },
    });
    children.push(mcp);
    let out = '';
    mcp.stdout.on('data', data => { out += data; });
    await until(() => {
      assert.equal(mcp.exitCode, null, 'Connector exited during startup');
      return out.includes('running on port');
    }, 'Connector startup timeout');

    const auth = { authorization: 'Bearer placeholder' };
    assert.equal(await statusFor('finpal-mcp-production.up.railway.app', auth), 200);
    assert.equal(await statusFor('unknown.example.test', auth), 403);
    assert.equal(await statusFor('localhost'), 401);
    console.log('PASS published address accepted, unknown address refused, missing key refused');

    browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] });
    const page = await browser.newPage({ deviceScaleFactor: 2 });
    page.setDefaultTimeout(15000);
    await page.goto(origin + '/');
    await page.locator('input[name=email]:visible').fill(mira.email);
    await page.locator('input[name=password]:visible').fill(password);
    await page.locator('button[type=submit]:visible').click();
    await page.waitForURL(origin + '/dashboard');
    await page.goto(origin + '/profile');
    await page.getByText('Developer access').click();
    await page.getByRole('button', { name: 'Generate developer key' }).click();
    await page.getByText('View configuration').click();
    const text = await page.locator('.fp-developer pre').innerText();
    const entry = JSON.parse(text).mcpServers.finpal;
    assert.equal(entry.args.some(arg => /\s/.test(arg)), false, 'Claude Desktop on Windows breaks arguments with spaces');
    console.log('PASS configuration read from the profile page:', JSON.stringify(entry).replace(/fpk_\w+/g, '<key>'));

    // Start it exactly as Claude Desktop does: command, args and env from the pasted entry.
    client = new Client({ name: 'connector-check', version: '1.0.0' });
    await client.connect(new StdioClientTransport({
      ...entry, env: { ...process.env, MCP_REMOTE_CONFIG_DIR: path.join(dir, 'mcp-remote'), ...entry.env }, cwd: dir, stderr: 'ignore',
    }), { timeout: 60000 });
    const { tools } = await client.listTools();
    assert.equal(tools.length, 10);
    const call = async (name, args = {}) => {
      const result = await client.callTool({ name, arguments: args });
      const body = result.content[0].text;
      assert.ok(!result.isError, name + ': ' + body);
      return body;
    };
    await call('add_transaction', { amount: 250, type: 'expense', category: 'Food', note: 'Connector check' });
    assert.match(await call('get_transactions'), /Connector check/);
    assert.match(await call('get_total_spent'), /: 250$/);
    await call('get_categories');
    const { Transaction } = require('../server/models/Budget');
    const rows = await Transaction.find().lean();
    assert.deepEqual(rows.map(row => String(row.userId)), [mira.id]);
    console.log(`PASS connected with ${tools.length} tools; ₹250 expense saved to and read from the signed-in account only`);

    const key = entry.env.AUTH_HEADER.slice(7);
    const api = async (method, route, token, status, body) => {
      const res = await fetch(`${origin}/api/${route}`, {
        method, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify(body),
      });
      const data = await res.json();
      assert.equal(res.status, status, `${method} ${route}: ${JSON.stringify(data)}`);
      return data;
    };
    const DeveloperKey = require('../server/models/DeveloperKey');
    const stored = await DeveloperKey.findOne({ userId: mira.id }).lean();
    assert.ok(stored.lastUsedAt);
    assert.equal(JSON.stringify(stored).includes(key), false);
    const sign = expiresIn => serverRequire('jsonwebtoken').sign({ id: mira.id }, process.env.JWT_SECRET, { expiresIn });
    await api('GET', 'categories', sign('365d'), 401);
    await api('PUT', 'auth/profile', key, 403, { password: 'taken-over' });
    await api('POST', 'auth/dev-key', key, 403);
    await api('GET', 'auth/dev-key', key, 403);
    await api('DELETE', 'auth/dev-key/' + stored._id, other, 404);
    await api('DELETE', 'auth/dev-key/not-an-id', other, 404);
    assert.deepEqual(await api('GET', 'auth/dev-key', other, 200), []);
    await call('get_categories');
    console.log('PASS only a hash is stored; old one-year keys refused; a key cannot manage the account; another user cannot revoke it');

    const shot = async (name, target) => {
      if (!process.env.CAPTURE) return;
      await page.waitForTimeout(600); // Let the panel and sheet finish animating.
      await page.locator(target).screenshot({ path: path.join(process.env.CAPTURE, name + '.png') });
    };
    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload();
    await page.getByText('Developer access').click();
    await page.getByText(/Last used/).waitFor();
    await shot('developer-keys', '.fp-developer');
    assert.equal(await page.getByLabel('New developer key').count(), 0);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.getByRole('button', { name: 'Revoke key ending ' + key.slice(-4) }).click();
    await shot('revoke-confirm', 'dialog[open]');
    await page.locator('dialog').getByRole('button', { name: 'Revoke', exact: true }).click();
    await page.locator('.fp-key').waitFor({ state: 'detached' });
    const refused = await client.callTool({ name: 'get_categories', arguments: {} });
    assert.ok(refused.isError);
    assert.match(refused.content[0].text, /no longer valid/);
    console.log('PASS revoked in Settings; the open Claude connection lost access:', refused.content[0].text);

    const session = sign('24h');
    const issue = async () => (await api('POST', 'auth/dev-key', session, 201)).token;
    const [first, second] = [await issue(), await issue()];
    const { key: single } = await api('POST', 'auth/dev-key', session, 201);
    await api('DELETE', 'auth/dev-key/' + single._id, session, 200);
    await api('GET', 'categories', first, 200);
    await api('PUT', 'auth/profile', session, 200, { firstName: 'Mira' });
    await api('GET', 'categories', first, 200);
    await api('PUT', 'auth/profile', session, 200, { password: randomUUID() });
    await api('GET', 'categories', first, 401);
    await api('GET', 'categories', second, 401);
    const third = await issue();
    const user = await User.findById(mira.id);
    const resetToken = user.getResetPasswordToken();
    await user.save();
    await api('POST', 'auth/reset-password', session, 200, { token: resetToken, password: randomUUID() });
    await api('GET', 'categories', third, 401);
    const expired = await issue();
    await DeveloperKey.collection.updateMany({}, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    await api('GET', 'categories', expired, 401);
    console.log('PASS revoking one key keeps the others; password change and reset revoke all; expired keys refused');
  } finally {
    await client?.close().catch(() => {});
    await browser?.close();
    server?.closeAllConnections();
    server?.close();
    await mongoose.disconnect();
    await Promise.all(children.reverse().map(async child => {
      if (child.exitCode !== null || !child.pid) return;
      child.kill();
      await once(child, 'exit');
    }));
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
