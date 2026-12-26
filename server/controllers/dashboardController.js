const reportError = require('../utils/reportError');
const { validDate } = require('../utils/entryValidation');
const { baseBudget, monthReport } = require('../utils/monthReport');
const { personalTransactions } = require('../utils/personalTransactions');
const { Plan } = require('../models/Budget');
const Category = require('../models/Category');

// Accumulate currency at paise precision, including mixed personal and shared rows.
function addMoney(total, amount) {
  return (Math.round(total * 100) + Math.round(amount * 100)) / 100;
}

exports.getDashboard = async (req, res) => {
  try {
    const { month, startDate: qStartDate, endDate: qEndDate } = req.query;
    const userId = req.user.id;

    let startDate, endDate;

    if (qStartDate && qEndDate) {
      if (!validDate(qStartDate) || !validDate(qEndDate) || qEndDate < qStartDate)
        return res.status(400).json({ message:'Invalid date range' });
      startDate = new Date(qStartDate);
      endDate = new Date(qEndDate);
      endDate.setUTCDate(endDate.getUTCDate() + 1);
      // For rolling trend, we still might want to use the end of the range as the reference
    } else if (month) {
      if (typeof month !== 'string' || !validDate(`${month  }-01`)) return res.status(400).json({ message:'Invalid month' });
      startDate = new Date(`${month}-01`);
      endDate = new Date(startDate);
      endDate.setUTCMonth(endDate.getUTCMonth() + 1);
    } else {
      // Default to current month if nothing provided
      const now = new Date();
      startDate = new Date(now.getFullYear(), now.getMonth(), 1);
      endDate = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    }

    const startDateISO = startDate.toISOString().split('T')[0];
    const endDateISO = endDate.toISOString().split('T')[0];


    // Fetch transactions, categories, and plan in parallel
    const [transactions, categories, plan] = await Promise.all([
      personalTransactions(userId, {
        $gte: startDateISO,
        $lt: endDateISO,
      }),
      Category.find({ userId }),
      Plan.findOne({ userId }),
    ]);

    // Category mapping
    const catMap = {};
    categories.forEach(
      (cat) =>
        (catMap[cat._id] = {
          name: cat.name,
          group: cat.group,
          type: cat.type,
        }),
    );

    // Split into income and expense
    const incomeTxns = transactions.filter((t) => {
      let categoryId = t.categoryId;
      if (!categoryId && !t.groupId)
        categoryId = categories.find((c) => c.name === t.category)?._id;
      return catMap[categoryId]?.type === 'Income';
    });

    const expenseTxns = transactions.filter((t) => {
      let categoryId = t.categoryId;
      if (!categoryId && !t.groupId)
        categoryId = categories.find((c) => c.name === t.category)?._id;
      return !!t.groupId || catMap[categoryId]?.type === 'Expense';
    });

    const totalIncome = incomeTxns.reduce((sum, t) => addMoney(sum, t.amount), 0);
    const totalExpense = expenseTxns.reduce((sum, t) => addMoney(sum, t.amount), 0);
    const savings = addMoney(totalIncome, -totalExpense);

    // Group by category
    const categorySpend = Object.create(null);
    expenseTxns.forEach((t) => {
      const catName =
        catMap[t.categoryId]?.name || t.category || 'Uncategorized';
      categorySpend[catName] = addMoney(categorySpend[catName] || 0, t.amount);
    });

    const topCategory = Object.entries(categorySpend).sort(
      (a, b) => b[1] - a[1],
    )[0] || ['None', 0];

    // Category plan usage
    const categoryPlanUsage = Object.create(null);
    if (plan && plan.data) {
      const monthPlan = plan.data;

      Object.entries(monthPlan).forEach(([catName, plannedAmount]) => {
        if (catName === 'Salary' || catName === 'Other Income') return;
        const spent = categorySpend[catName] || 0;
        const percentUsed =
          plannedAmount > 0 ? ((spent / plannedAmount) * 100).toFixed(1) : 0;
        categoryPlanUsage[catName] = {
          plannedAmount,
          spentAmount: spent,
          percentUsed: Number(percentUsed),
        };
      });

      // Add categories that were spent but not in plan
      for (const [catName, spent] of Object.entries(categorySpend)) {
        if (!categoryPlanUsage[catName]) {
          categoryPlanUsage[catName] = {
            plannedAmount: 0,
            spentAmount: spent,
            percentUsed: null,
          };
        }
      }
    }

    // ---- LAST 12 MONTHS (rolling) ----
    const endRef = new Date(endDate);
    const startRolling = new Date(Date.UTC(endRef.getUTCFullYear(), endRef.getUTCMonth() + (endRef.getUTCDate() > 1 ? 1 : 0), 1));
    startRolling.setUTCMonth(startRolling.getUTCMonth() - 12); // go back 12 months from end of selection

    const rollingTxns = await personalTransactions(userId, {
      $gte: startRolling.toISOString().split('T')[0],
      $lt: endRef.toISOString().split('T')[0],
    });

    const previous = Object.create(null);
    const history = new Map();
    const monthlySpend = Array(12).fill(0);
    const monthlyIncome = Array(12).fill(0);

    // helper to compute month index in rolling window
    const getMonthIndex = (date) => {
      const diff =
        (date.getUTCFullYear() - startRolling.getUTCFullYear()) * 12 +
        (date.getUTCMonth() - startRolling.getUTCMonth());
      return diff; // 0 → 11
    };

    rollingTxns.forEach((t) => {
      let categoryId = t.categoryId;
      if (!categoryId && !t.groupId) {
        categoryId = categories.find((c) => c.name === t.category)?._id;
      }

      const type = t.groupId ? 'Expense' : catMap[categoryId]?.type;
      const txnDate = new Date(t.date);
      const idx = getMonthIndex(txnDate);

      if (idx < 0 || idx > 11) return; // safety guard

      if (type === 'Expense') {
        const name = catMap[categoryId]?.name || t.category || 'Uncategorized';
        if (month && !qStartDate && idx >= 6 && t.amount > 0) {
          if (!history.has(name)) history.set(name, Array(6).fill(0));
          history.get(name)[idx - 6] += Math.round(t.amount * 100);
        }
        if (idx === 10) {
          previous[name] = addMoney(previous[name] || 0, t.amount);
        }
        monthlySpend[idx] = addMoney(monthlySpend[idx], t.amount);
      }

      if (type === 'Income') {
        monthlyIncome[idx] = addMoney(monthlyIncome[idx], t.amount);
      }
    });

    const monthLabels = [];

    for (let i = 0; i < 12; i++) {
      const d = new Date(startRolling);
      d.setUTCMonth(d.getUTCMonth() + i);
      monthLabels.push(
        d.toLocaleString('en-US', { month: 'short', year: '2-digit', timeZone: 'UTC' }),
      );
    }

    const lastMonthSpend = monthlySpend[11];
    const lastMonthIncome = monthlyIncome[11];

    // Fetch same month last year
    const prevYearStart = new Date(startRolling);
    prevYearStart.setUTCMonth(prevYearStart.getUTCMonth() - 1);

    const prevYearEnd = new Date(prevYearStart);
    prevYearEnd.setUTCMonth(prevYearEnd.getUTCMonth() + 1);

    const prevYearTxns = await personalTransactions(userId, {
      $gte: prevYearStart.toISOString().split('T')[0],
      $lt: prevYearEnd.toISOString().split('T')[0],
    });

    let prevYearSpend = 0;
    let prevYearIncome = 0;

    prevYearTxns.forEach((t) => {
      let categoryId = t.categoryId;
      if (!categoryId && !t.groupId)
        categoryId = categories.find((c) => c.name === t.category)?._id;

      const type = t.groupId ? 'Expense' : catMap[categoryId]?.type;

      if (type === 'Expense') prevYearSpend = addMoney(prevYearSpend, t.amount);
      if (type === 'Income') prevYearIncome = addMoney(prevYearIncome, t.amount);
    });

    const calcYoY = (current, previous) => {
      if (!previous || previous === 0) return null;
      return Number((((current - previous) / previous) * 100).toFixed(1));
    };

    const yoySpendChange = calcYoY(lastMonthSpend, prevYearSpend);
    const yoyIncomeChange = calcYoY(lastMonthIncome, prevYearIncome);

    const avg = (arr) => arr.reduce((a, b) => a + b, 0) / arr.length;

    const spendTrend =
      avg(monthlySpend.slice(9, 12)) > avg(monthlySpend.slice(6, 9))
        ? 'up'
        : avg(monthlySpend.slice(9, 12)) < avg(monthlySpend.slice(6, 9))
          ? 'down'
          : 'flat';

    const incomeTrend =
      avg(monthlyIncome.slice(9, 12)) > avg(monthlyIncome.slice(6, 9))
        ? 'up'
        : avg(monthlyIncome.slice(9, 12)) < avg(monthlyIncome.slice(6, 9))
          ? 'down'
          : 'flat';

    // Final response
    res.json({
      month,
      report: month && !qStartDate ? {
        ...monthReport(baseBudget(categories, plan), plan?.rolloverBases?.get(month), previous, categorySpend),
        trends: Array.from(history, ([name, amounts]) => ({ name, amounts })),
      } : undefined,
      overview: {
        totalIncome,
        totalExpense,
        savings,
        topCategory: topCategory[0],
      },
      categorySpend,
      categoryPlanUsage,
      monthlyTrend: {
        labels: monthLabels,
        spend: monthlySpend,
        income: monthlyIncome,
        yoy: {
          spendChangePercent: yoySpendChange,
          incomeChangePercent: yoyIncomeChange,
        },
        trend: {
          spend: spendTrend,
          income: incomeTrend,
        },
      },
    });
  } catch (err) {
    reportError('dashboardController', err);
    res.status(500).json({
      message: 'Error generating dashboard',
      error: err.message,
    });
  }
};
