const crypto = require('crypto');

// Helper to get current month in YYYY-MM
const getCurrentMonth = () => new Date().toISOString().substring(0, 7);

// z and request come from the caller, so the backend and the local stdio entry share these tools.
// request(method, path, body) calls the FinPal API as one user and returns the data or throws.
module.exports = function registerTools(server, z, request) {
  // Helper to get categoryId by name
  const getCategoryIdByName = async (name, type) => {
    const categories = await request('GET', '/categories');
    let cat = categories.find(c => c.name.toLowerCase() === name.toLowerCase());

    if (!cat) {
      // Auto-create category if it doesn't exist
      cat = await request('POST', '/categories', {
        type: type === 'income' ? 'Income' : 'Expense',
        group: type === 'income' ? 'Income' : 'Others',
        name,
      });
    }
    return cat._id;
  };

  // 1. Tool: add_transaction
  server.tool(
    'add_transaction',
    'Create a new income or expense transaction',
    {
      amount: z.number().describe('Transaction amount (must be positive)'),
      type: z.enum(['income', 'expense']).describe('Transaction type'),
      category: z.string().describe('Transaction category'),
      note: z.string().optional().describe('Optional note for transaction'),
      date: z.string().optional().describe('ISO date string for transaction'),
    },
    async ({ amount, type, category, note, date }) => {
      try {
        const categoryId = await getCategoryIdByName(category, type);
        const id = crypto.randomUUID();
        const response = await request('POST', '/transactions', {
          id, amount, type, category, categoryId,
          notes: note, date: date || new Date().toISOString().split('T')[0],
        });
        return { content: [{ type: 'text', text: `Transaction created: ${JSON.stringify(response)}` }] };
      } catch (error) {
        return { content: [{ type: 'text', text: `Error: ${error.message}` }], isError: true };
      }
    },
  );

  // 2. Tool: update_transaction
  server.tool(
    'update_transaction',
    'Update an existing transaction.',
    {
      transactionId: z.string().describe('The id field (not _id) of the transaction to update'),
      amount: z.number().optional().describe('New amount'),
      category: z.string().optional().describe('New category'),
      type: z.enum(['income', 'expense']).optional().describe('Transaction type'),
      note: z.string().optional().describe('New note'),
      date: z.string().optional().describe('New date'),
    },
    async ({ transactionId, amount, category, type, note, date }) => {
      try {
        const payload = {};
        if (amount !== undefined) payload.amount = amount;
        if (category !== undefined) {
          payload.category = category;
          payload.categoryId = await getCategoryIdByName(category, type || 'expense');
        }
        if (note !== undefined) payload.notes = note;
        if (date !== undefined) payload.date = date;

        const response = await request('PUT', `/transactions/${encodeURIComponent(transactionId)}`, payload);
        return { content: [{ type: 'text', text: `Transaction updated: ${JSON.stringify(response)}` }] };
      } catch (error) {
        return { content: [{ type: 'text', text: `Error: ${error.message}` }], isError: true };
      }
    },
  );

  // 3. Tool: delete_transaction
  server.tool(
    'delete_transaction',
    'Remove a transaction.',
    { transactionId: z.string().describe('The id field (not _id) of the transaction to delete') },
    async ({ transactionId }) => {
      try {
        await request('DELETE', `/transactions/${encodeURIComponent(transactionId)}`);
        return { content: [{ type: 'text', text: 'Transaction deleted.' }] };
      } catch (error) {
        return { content: [{ type: 'text', text: `Error: ${error.message}` }], isError: true };
      }
    },
  );

  // 4. Tool: get_transactions
  server.tool(
    'get_transactions',
    'Retrieve transactions for a specific month.',
    {
      month: z.string().optional().describe('Month (YYYY-MM). Defaults to current.'),
      limit: z.number().optional().describe('Results per page'),
    },
    async ({ month, limit }) => {
      try {
        const m = month || getCurrentMonth();
        const response = await request('GET', `/transactions?month=${encodeURIComponent(m)}&limit=${limit || 50}`);
        return { content: [{ type: 'text', text: JSON.stringify(response) }] };
      } catch (error) {
        return { content: [{ type: 'text', text: `Error: ${error.message}` }], isError: true };
      }
    },
  );

  // 5. Tool: set_budget
  server.tool(
    'set_budget',
    'Create or update category budget.',
    {
      category: z.string().describe('Budget category'),
      amount: z.number().describe('Budget amount'),
    },
    async ({ category, amount }) => {
      try {
        const getResponse = await request('GET', '/plans');
        const currentData = getResponse || {};
        currentData[category] = amount;
        await request('POST', '/plans', currentData);
        return { content: [{ type: 'text', text: `Budget updated for ${category}: ${amount}` }] };
      } catch (error) {
        return { content: [{ type: 'text', text: `Error: ${error.message}` }], isError: true };
      }
    },
  );

  // 6. Tool: get_budget_status
  server.tool(
    'get_budget_status',
    'Check budget usage for a category.',
    {
      category: z.string().describe('Budget category to check'),
      month: z.string().optional().describe('Month (YYYY-MM).'),
    },
    async ({ category, month }) => {
      try {
        const m = month || getCurrentMonth();
        const response = await request('GET', `/dashboard?month=${encodeURIComponent(m)}`);
        const status = response.categoryPlanUsage?.[category];
        if (!status) return { content: [{ type: 'text', text: `No budget/data for ${category} in ${m}` }] };
        return { content: [{ type: 'text', text: JSON.stringify(status) }] };
      } catch (error) {
        return { content: [{ type: 'text', text: `Error: ${error.message}` }], isError: true };
      }
    },
  );

  // 7. Tool: get_total_spent
  server.tool(
    'get_total_spent',
    'Calculate total spending for a month.',
    { month: z.string().optional().describe('Month (YYYY-MM)') },
    async ({ month }) => {
      try {
        const m = month || getCurrentMonth();
        const response = await request('GET', `/dashboard?month=${encodeURIComponent(m)}`);
        return { content: [{ type: 'text', text: `Total spending for ${m}: ${response.overview?.totalExpense || 0}` }] };
      } catch (error) {
        return { content: [{ type: 'text', text: `Error: ${error.message}` }], isError: true };
      }
    },
  );

  // 8. Tool: get_category_breakdown
  server.tool(
    'get_category_breakdown',
    'Return spending grouped by category.',
    { month: z.string().optional().describe('Month (YYYY-MM)') },
    async ({ month }) => {
      try {
        const m = month || getCurrentMonth();
        const response = await request('GET', `/dashboard?month=${encodeURIComponent(m)}`);
        return { content: [{ type: 'text', text: JSON.stringify(response.categorySpend || {}) }] };
      } catch (error) {
        return { content: [{ type: 'text', text: `Error: ${error.message}` }], isError: true };
      }
    },
  );

  // 9. Tool: get_spending_trend
  server.tool(
    'get_spending_trend',
    'Return spending trend data.',
    { month: z.string().optional().describe('Month (YYYY-MM)') },
    async ({ month }) => {
      try {
        const m = month || getCurrentMonth();
        const response = await request('GET', `/dashboard?month=${encodeURIComponent(m)}`);
        return { content: [{ type: 'text', text: JSON.stringify(response.monthlyTrend || {}) }] };
      } catch (error) {
        return { content: [{ type: 'text', text: `Error: ${error.message}` }], isError: true };
      }
    },
  );

  // 10. Tool: get_categories
  server.tool(
    'get_categories',
    'List all available transaction categories.',
    {},
    async () => {
      try {
        const response = await request('GET', '/categories');
        return { content: [{ type: 'text', text: JSON.stringify(response) }] };
      } catch (error) {
        return { content: [{ type: 'text', text: `Error: ${error.message}` }], isError: true };
      }
    },
  );
};
