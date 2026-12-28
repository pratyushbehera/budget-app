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
    const other = serverRequire('jsonwebtoken').sign({ id: dev.id }, process.env.JWT_SECRET);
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
    const page = await browser.newPage();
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
    console.log('PASS configuration read from the profile page:', JSON.stringify(entry).replace(/eyJ[\w.-]+/g, '<key>'));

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
