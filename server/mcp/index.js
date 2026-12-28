const { z } = require('zod');
const { McpServer } = require('@modelcontextprotocol/sdk/server/mcp.js');
const { StreamableHTTPServerTransport } = require('@modelcontextprotocol/sdk/server/streamableHttp.js');
const transactions = require('../controllers/transactionController');
const categories = require('../controllers/categoryController');
const { getPlans, savePlans } = require('../controllers/planController');
const { getDashboard } = require('../controllers/dashboardController');
const registerTools = require('./tools');

// The API calls the tools make. Path parts after the first are the entry ID.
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
};

// Runs the same controller as the REST route, which checks ownership and input for this user.
function callAs(user) {
  return (method, path, body = {}) => new Promise((resolve, reject) => {
    const url = new URL(path, 'http://localhost');
    const [, name, id] = url.pathname.split('/');
    const handler = handlers[`${method} /${name}${id === undefined ? '' : '/:id'}`];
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

// Serves the FinPal tools to Claude Desktop at /api/mcp. Everything is created per request,
// because serverless instances share no memory.
module.exports = async function mcp(req, res) {
  if (req.method !== 'POST') return res.set('Allow', 'POST').status(405).json({ message: 'Use POST' });

  const server = new McpServer({ name: 'FinPal MCP', version: '1.0.0' });
  registerTools(server, z, callAs(req.user));
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  res.on('close', () => server.close());
  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
};
