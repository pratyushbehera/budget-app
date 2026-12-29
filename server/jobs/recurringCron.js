const { RecurringRule, RecurringInstance } = require('../models/Recurring');
const { indiaDay, advance } = require('../utils/recurringDate');
const forecast = require('../utils/billForecast');
const remind = require('./reminder');
const { deliver } = require('../utils/notify');
const Account = require('../models/Account');
const currentAccounts = require('../utils/currentAccounts');
const reportError = require('../utils/reportError');

// Card bills are paid by hand, so the first reminder leaves time for the payment to arrive.
async function remindCards(now) {
  const today = indiaDay(now);
  const soon = indiaDay(new Date(now.getTime() + 3 * 86400000));
  const sent = [];
  for (const userId of await Account.distinct('userId', { type:'card' })) {
    try {
      for (const { _id, name, bill } of await currentAccounts(userId, today)) {
        if (!bill?.billPaise || ![today, soon].includes(bill.dueDate)) continue;
        const when = bill.dueDate === today ? 'today' : 'in 3 days';
        const note = await remind(`card:${_id}:${bill.dueDate}:${when}`, {
          recipient:userId, relatedId:_id, title:`Card bill due ${when}`,
          message:`${name} · ₹${(bill.billPaise / 100).toFixed(2)} still to pay. Record the payment from Accounts on Home.`,
        });
        if (note) sent.push(note);
      }
    } catch (err) {
      reportError('Card reminder error:', err);
    }
  }
  return sent;
}

exports.runRecurringCron = async (now = new Date()) => {
  const today = indiaDay(now);
  const tomorrow = indiaDay(new Date(now.getTime() + 86400000));
  const stats = { created:0, advanced:0, backlog:0, reminders:0 };
  await RecurringInstance.init();
  const rules = await RecurringRule.find({ isActive:true, nextRunAt:{ $lte:today } }).lean();
  for (const rule of rules) {
    let dueDate = rule.nextRunAt;
    // Bound recovery after downtime. Only approvals create financial postings.
    for (let i = 0; i < 12 && dueDate <= today; i++) {
      const nextRunAt = advance(rule,dueDate);
      const scope = { recurringRuleId:rule._id, dueDate };
      const result = await RecurringInstance.updateOne(scope, {
        $setOnInsert: { userId:rule.userId, amount:rule.amount, status:'pending' },
      }, { upsert:true });
      stats.created += result.upsertedCount;
      const moved = await RecurringRule.updateOne({ _id:rule._id, nextRunAt:dueDate, isActive:true }, { $set:{ nextRunAt } });
      if (!moved.modifiedCount) break;
      stats.advanced++;
      dueDate = nextRunAt;
    }
    if (dueDate <= today) stats.backlog++;
  }

  const instances = await RecurringInstance.find({ dueDate:{ $gte:today, $lte:tomorrow } }).lean();
  const expenses = await RecurringRule.find({ isActive:true, type:'expense', $or:[
    { nextRunAt:{ $lte:tomorrow } }, { _id:{ $in:instances.map(item => item.recurringRuleId) } },
  ] }).lean();
  const owners = new Map(expenses.map(rule => [String(rule._id),rule.userId]));
  const sent = [];
  for (const bill of forecast(expenses,instances,today,tomorrow)) {
    const when = bill.dueDate === today ? 'today' : 'tomorrow';
    const note = await remind(`bill:${bill.ruleId}:${bill.dueDate}:${when}`, {
      recipient: owners.get(String(bill.ruleId)), relatedId: bill.ruleId,
      title: `Payment due ${when}`,
      message: `${bill.title} · ₹${(bill.paise / 100).toFixed(2)}${bill.shared ? ' (your share)' : ''}. Review on Home.`,
    });
    if (note) sent.push(note);
  }
  sent.push(...await remindCards(now));
  stats.reminders = sent.length;
  await deliver(sent);
  return stats;
};
