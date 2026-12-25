const { RecurringRule, RecurringInstance } = require('../models/Recurring');
const { addMonths, addWeeks } = require('../utils/recurringDate');

exports.runRecurringCron = async () => {
  const today = new Date().toISOString().split('T')[0];

  const rules = await RecurringRule.find({
    isActive: true,
    nextRunAt: { $lte: today },
  });

  for (const rule of rules) {
    const dueDate = rule.nextRunAt;
    const scope = { recurringRuleId:rule._id, dueDate };
    await RecurringInstance.updateOne(scope, {
      $setOnInsert: { userId:rule.userId, amount:rule.amount, status:'pending' },
    }, { upsert:true });
    const nextRunAt = rule.frequency === 'monthly'
      ? addMonths(dueDate, rule.interval || 1, Number(rule.startDate.slice(-2)))
      : addWeeks(dueDate, rule.interval || 1);
    await RecurringRule.updateOne({ _id:rule._id, nextRunAt:dueDate, isActive:true }, { $set:{ nextRunAt } });
  }
};
