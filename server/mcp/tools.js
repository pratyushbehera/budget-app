const crypto = require('crypto');

// Helper to get current month in YYYY-MM
const getCurrentMonth = () => new Date().toISOString().substring(0, 7);

// Marks tools that only look things up. The in-app chat offers no others.
const readOnly = { readOnlyHint: true };

// Query string for a whole month or an inclusive date range.
function period({ month, startDate, endDate }) {
  if (!startDate && !endDate) return `month=${encodeURIComponent(month || getCurrentMonth())}`;
  if (!startDate || !endDate) throw new Error('Give both startDate and endDate');
  return `startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}`;
}

const sameName = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
const rupees = paise => paise / 100;

// z and request come from the caller, so the backend and the local stdio entry share these tools.
// request(method, path, body) calls the FinPal API as one user and returns the data or throws.
module.exports = function registerTools(server, z, request) {
  const month = z.string().optional().describe('Month (YYYY-MM). Defaults to current.');
  const range = {
    month,
    startDate: z.string().optional().describe('First day (YYYY-MM-DD). Use with endDate instead of month.'),
    endDate: z.string().optional().describe('Last day (YYYY-MM-DD)'),
  };
  // Returns data as JSON text, or the failure in a form the model can correct.
  const lookup = read => async (args) => {
    try {
      return { content: [{ type: 'text', text: JSON.stringify(await read(args)) }] };
    } catch (error) {
      return { content: [{ type: 'text', text: `Error: ${error.message}` }], isError: true };
    }
  };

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
    'Find transactions in a month or date range. Totals cover every match, and transactions lists at most limit of them. ' +
      'Shared expenses have the category "Group expense" and amount is the user\'s own share.',
    {
      ...range,
      category: z.string().optional().describe('Only this category'),
      search: z.string().optional().describe('Only entries whose note contains this text'),
      sort: z.enum(['newest', 'largest']).optional().describe('Defaults to newest'),
      limit: z.number().optional().describe('Entries to list, 1 to 100. Defaults to 20.'),
    },
    readOnly,
    lookup(async ({ category, search, sort, limit = 20, ...dates }) => {
      const [rows, categories] = await Promise.all([
        request('GET', `/transactions?${period(dates)}`), request('GET', '/categories'),
      ]);
      const totals = { income: 0, expense: 0 };
      const matches = rows.flatMap((row) => {
        const own = categories.find(c => c._id === row.categoryId) || categories.find(c => c.name === row.category);
        const name = row.groupId ? row.category : own?.name || row.category;
        if (category && !sameName(name, category)) return [];
        if (search && !(row.notes || '').toLowerCase().includes(search.toLowerCase())) return [];
        const type = !row.groupId && own?.type === 'Income' ? 'income' : 'expense';
        totals[type] += Math.round(row.amount * 100);
        return [{ id: row.id, date: row.date, type, category: name, amount: row.amount, notes: row.notes,
          groupAmount: row.groupAmount }];
      });
      if (sort === 'largest') matches.sort((a, b) => b.amount - a.amount);
      return {
        count: matches.length, totalIncome: rupees(totals.income), totalExpense: rupees(totals.expense),
        transactions: matches.slice(0, Math.min(100, Math.max(1, Math.floor(limit)))),
      };
    }),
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
    'Compare spending with the monthly budget, for one category or for all of them.',
    {
      category: z.string().optional().describe('Budget category to check. Leave out for all.'),
      month,
    },
    readOnly,
    async ({ category, month: m = getCurrentMonth() }) => {
      try {
        const { categoryPlanUsage: usage = {} } = await request('GET', `/dashboard?${period({ month: m })}`);
        const name = category && Object.keys(usage).find(key => sameName(key, category));
        const status = category ? usage[name] : usage;
        if (!status || !Object.keys(status).length)
          return { content: [{ type: 'text', text: `No budget/data for ${category || 'any category'} in ${m}` }] };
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
    { month },
    readOnly,
    async ({ month: m = getCurrentMonth() }) => {
      try {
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
    'Return spending grouped by category for a month or date range.',
    range,
    readOnly,
    lookup(async dates => (await request('GET', `/dashboard?${period(dates)}`)).categorySpend || {}),
  );

  // 9. Tool: get_spending_trend
  server.tool(
    'get_spending_trend',
    'Return total income and spending for each of the 12 months ending with the given month.',
    { month },
    readOnly,
    lookup(async dates => (await request('GET', `/dashboard?${period(dates)}`)).monthlyTrend || {}),
  );

  // 10. Tool: get_categories
  server.tool(
    'get_categories',
    'List all available transaction categories.',
    {},
    readOnly,
    lookup(async () => (await request('GET', '/categories')).map(({ name, type, group }) => ({ name, type, group }))),
  );

  // 11. Tool: get_accounts
  server.tool(
    'get_accounts',
    'List accounts in rupees. Banks, wallets and cash have a balance and any savings goal. ' +
      'Credit cards have amountOwed (negative when in credit) and what is still unpaid on the latest bill. ' +
      'Paying a card bill is a transfer, not spending.',
    {},
    readOnly,
    lookup(async () => (await request('GET', '/v1/accounts')).accounts.map(({ name, type, balancePaise, goal, card, bill }) => (
      type === 'card' ? {
        name, type, amountOwed: rupees(0 - balancePaise),
        limit: card?.limitPaise ? rupees(card.limitPaise) : undefined,
        unpaidBill: bill && { amount: rupees(bill.billPaise), dueDate: bill.dueDate, overdue: bill.overdue },
      } : {
        name, type, balance: rupees(balancePaise),
        goal: goal && { name: goal.name, target: rupees(goal.targetPaise), dueMonth: goal.dueMonth },
      }
    ))),
  );

  // 12. Tool: get_bills
  server.tool(
    'get_bills',
    'List recurring bills due in a month that are not yet recorded.',
    { month },
    readOnly,
    lookup(async (dates) => {
      const { today, items } = await request('GET', `/v1/bills?${period(dates)}`);
      return { today, bills: items.map(({ title, dueDate, paise, frequency }) => ({ title, dueDate, amount: rupees(paise), frequency })) };
    }),
  );

};
