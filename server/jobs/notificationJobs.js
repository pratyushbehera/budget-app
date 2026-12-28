const User = require('../models/User');
const { personalTransactions } = require('../utils/personalTransactions');
const Category = require('../models/Category');

const { indiaDay } = require('../utils/recurringDate');
const remind = require('./reminder');
const { deliver } = require('../utils/notify');

exports.runDailyReminder = async (today = new Date()) => {
  // GitHub can start the evening run hours late. Before 06:00 IST it still covers the previous day.
  const day = indiaDay(new Date(today.getTime() - 6 * 3600000));
  const when = day === indiaDay(today) ? 'today' : 'yesterday';
  const sent = [];
  for await (const user of User.find({}).select('_id').lean().cursor()) {
    const rows = await personalTransactions(user._id, day, 1);
    if (!rows.length) {
      const note = await remind(`daily:${user._id}:${day}`, {
        recipient:user._id, title:'Daily Reminder 📝',
        message: when === 'today'
          ? 'You haven\'t added any transactions today. Keep your budget on track!'
          : 'You didn\'t add any transactions yesterday. Keep your budget on track!',
      });
      if (note) sent.push(note);
    }
  }
  await deliver(sent);
  return { reminders:sent.length };
};

/**
 * Weekly Insight:
 * Calculate total spend for the last 7 days.
 */
exports.runWeeklyInsight = async (today = new Date()) => {
  const users = await User.find({});
  const lastWeek = new Date(today);
  lastWeek.setUTCDate(today.getUTCDate() - 6);
  const end = today.toISOString().slice(0, 10);
  const sent = [];

  for (const user of users) {
    const rows = await personalTransactions(user._id, {
      $gte: lastWeek.toISOString().slice(0, 10), $lte: end,
    });
    const categories = await Category.find({ userId:user._id, type:'Expense' }).lean();
    const ids = new Set(categories.map(c => String(c._id)));
    const names = new Set(categories.map(c => c.name));
    const totalSpend = rows.filter(row => row.groupId ||
      (row.categoryId ? ids.has(String(row.categoryId)) : names.has(row.category)))
      .reduce((sum, row) => sum + Math.round(row.amount * 100), 0) / 100;

    if (totalSpend > 0) {
      const note = await remind(`weekly:${user._id}:${end}`, {
        recipient: user._id,
        type: 'Insight',
        title: 'Weekly Insight 📊',
        message: `You spent ₹${totalSpend.toFixed(2)} in the last 7 days. Check your dashboard for details!`,
      });
      if (note) sent.push(note);
    }
  }
  await deliver(sent);
  return { insights:sent.length };
};
