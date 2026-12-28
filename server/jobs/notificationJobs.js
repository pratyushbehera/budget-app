const User = require('../models/User');
const { personalTransactions } = require('../utils/personalTransactions');
const Category = require('../models/Category');

const { indiaDay } = require('../utils/recurringDate');
const remind = require('./reminder');
const { deliver } = require('../utils/notify');
const Notification = require('../models/Notification');
const sendEmail = require('../utils/sendEmail');
const weeklySpend = require('../utils/weeklySpend');
const weeklyInsightEmail = require('../utils/emailTemplates/weeklyInsightEmail');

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

const EMAIL_BATCH = 5;

// Emails one summary. The claim on emailedAt means a repeated run sends only what failed before.
async function emailInsight({ user, jobKey, ...summary }) {
  const claimed = await Notification.updateOne({ jobKey, emailedAt: null }, { $set: { emailedAt: new Date() } });
  if (!claimed.modifiedCount) return false;
  try {
    await sendEmail({ to: user.email, ...weeklyInsightEmail({ firstName: user.firstName, ...summary }) });
    return true;
  } catch (err) {
    await Notification.updateOne({ jobKey }, { $unset: { emailedAt: 1 } });
    throw err;
  }
}

/**
 * Weekly Insight:
 * Total spend for the last 7 days, saved in the app and emailed with a category breakdown.
 */
exports.runWeeklyInsight = async (today = new Date()) => {
  const users = await User.find({}).select('firstName email isVerified weeklyEmail').lean();
  const daysBefore = days => new Date(today.getTime() - days * 86400000).toISOString().slice(0, 10);
  const start = daysBefore(6);
  const end = daysBefore(0);
  const sent = [];
  const summaries = [];

  for (const user of users) {
    const rows = await personalTransactions(user._id, { $gte: daysBefore(13), $lte: end });
    const categories = await Category.find({ userId:user._id, type:'Expense' }).lean();
    const ids = new Set(categories.map(c => String(c._id)));
    const names = new Set(categories.map(c => c.name));
    const spend = weeklySpend(rows.filter(row => row.groupId ||
      (row.categoryId ? ids.has(String(row.categoryId)) : names.has(row.category))), start);

    if (spend.total > 0) {
      const jobKey = `weekly:${user._id}:${end}`;
      const note = await remind(jobKey, {
        recipient: user._id,
        type: 'Insight',
        title: 'Weekly Insight 📊',
        message: `You spent ₹${(spend.total / 100).toFixed(2)} in the last 7 days. Check your dashboard for details!`,
      });
      if (note) sent.push(note);
      if (user.isVerified && user.weeklyEmail !== false) summaries.push({ user, jobKey, start, end, spend });
    }
  }
  await deliver(sent);

  let emails = 0;
  let emailFailures = 0;
  for (let i = 0; i < summaries.length; i += EMAIL_BATCH) {
    const results = await Promise.allSettled(summaries.slice(i, i + EMAIL_BATCH).map(emailInsight));
    for (const result of results) {
      if (result.status === 'rejected') emailFailures++;
      else if (result.value) emails++;
    }
  }
  return { insights:sent.length, emails, emailFailures };
};
