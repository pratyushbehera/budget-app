const User = require('../models/User');
const Notification = require('../models/Notification');
const { personalTransactions } = require('../utils/personalTransactions');
const Category = require('../models/Category');

/**
 * Daily Reminder:
 * Check if user added any transaction today.
 * If not, create a reminder notification.
 */
exports.runDailyReminder = async (today = new Date()) => {
  const startOfDay = new Date(today);
  startOfDay.setUTCHours(0, 0, 0, 0);

  const endOfDay = new Date(today);
  endOfDay.setUTCHours(23, 59, 59, 999);

  // Find all users
  const users = await User.find({});

  for (const user of users) {
    // Check for transactions today
    const rows = await personalTransactions(user._id, startOfDay.toISOString().slice(0, 10), 1);

    if (!rows.length) {
      // Check if we already sent a reminder today to avoid duplicates if cron runs twice
      const alreadyNotified = await Notification.findOne({
        recipient: user._id,
        type: 'Reminder',
        createdAt: { $gte: startOfDay, $lte: endOfDay },
      });

      if (!alreadyNotified) {
        await Notification.create({
          recipient: user._id,
          type: 'Reminder',
          title: 'Daily Reminder 📝',
          message: 'You haven\'t added any transactions today. Keep your budget on track!',
        });
      }
    }
  }
};

/**
 * Weekly Insight:
 * Calculate total spend for the last 7 days.
 */
exports.runWeeklyInsight = async (today = new Date()) => {
  const users = await User.find({});
  const lastWeek = new Date(today);
  lastWeek.setUTCDate(today.getUTCDate() - 6);

  for (const user of users) {
    const rows = await personalTransactions(user._id, {
      $gte: lastWeek.toISOString().slice(0, 10), $lte: today.toISOString().slice(0, 10),
    });
    const categories = await Category.find({ userId:user._id, type:'Expense' }).lean();
    const ids = new Set(categories.map(c => String(c._id)));
    const names = new Set(categories.map(c => c.name));
    const totalSpend = rows.filter(row => row.groupId ||
      (row.categoryId ? ids.has(String(row.categoryId)) : names.has(row.category)))
      .reduce((sum, row) => sum + Math.round(row.amount * 100), 0) / 100;

    if (totalSpend > 0) {
      await Notification.create({
        recipient: user._id,
        type: 'Insight',
        title: 'Weekly Insight 📊',
        message: `You spent ₹${totalSpend.toFixed(2)} in the last 7 days. Check your dashboard for details!`,
      });
    }
  }
};
