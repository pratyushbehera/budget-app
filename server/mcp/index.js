const { z } = require('zod');
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { InMemoryTransport } = require('@modelcontextprotocol/sdk/inMemory.js');
const { McpServer } = require('@modelcontextprotocol/sdk/server/mcp.js');
const { StreamableHTTPServerTransport } = require('@modelcontextprotocol/sdk/server/streamableHttp.js');
const transactions = require('../controllers/transactionController');
const categories = require('../controllers/categoryController');
const { getPlans, savePlans } = require('../controllers/planController');
const { getDashboard } = require('../controllers/dashboardController');
const accounts = require('../controllers/accountController');
const { bills } = require('../controllers/recurringController');
const registerTools = require('./tools');

// The API calls the tools make. Outside /v1, a second path part is the entry ID.
const handlers = {
  'GET /categories': categories.getCategories,
  'POST /categories': categories.saveCategory,
  'GET /transactions': transactions.getTransactions,
  'POST /transactions': transactions.addTransaction,
  'PUT /transactions/:id': transactions.editTransaction,
  'DELETE /transactions/:id': transactions.deleteTransaction,
  'GET /plans': getPlans,
  'POST /plans': savePlans,
  'GET /dashboard': getDashboard,
  'GET /v1/accounts': accounts.list,
  'GET /v1/bills': bills,
};

// Runs the same controller as the REST route, which checks ownership and input for this user.
function callAs(user) {
  return (method, path, body = {}) => new Promise((resolve, reject) => {
    const url = new URL(path, 'http://localhost');
    const direct = handlers[`${method} ${url.pathname}`];
    const [, name, id] = direct ? [] : url.pathname.split('/');
    const handler = direct || handlers[`${method} /${name}/:id`];
    let code = 200;
    const res = {
      status(value) { code = value; return res; },
      json(data) {
        // Convert documents to plain data, as a real response would.
        if (code < 400) resolve(JSON.parse(JSON.stringify(data)));
        else reject(new Error(data.message || 'Request failed'));
      },
    };
    const params = id === undefined ? {} : { id: decodeURIComponent(id) };
    handler({ user, body, params, query: Object.fromEntries(url.searchParams) }, res).catch(reject);
  });
}

function serverFor(user) {
  const server = new McpServer({ name: 'FinPal MCP', version: '1.1.0' });
  registerTools(server, z, callAs(user));
  return server;
}

// Serves the FinPal tools to Claude Desktop at /api/mcp. Everything is created per request,
// because serverless instances share no memory.
module.exports = async function mcp(req, res) {
  if (req.method !== 'POST') return res.set('Allow', 'POST').status(405).json({ message: 'Use POST' });

  const server = serverFor(req.user);
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  res.on('close', () => server.close());
  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
};

// Connects the in-app chat to the same tools without a network hop. Close it when the reply ends.
module.exports.connect = async function connect(user) {
  const client = new Client({ name: 'FinPal chat', version: '1.0.0' });
  const [near, far] = InMemoryTransport.createLinkedPair();
  await serverFor(user).connect(far);
  await client.connect(near);
  return client;
};
