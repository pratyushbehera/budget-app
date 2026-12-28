const reportError = require('../utils/reportError');
const forecast = require('../utils/billForecast');
const { indiaDay } = require('../utils/recurringDate');
const { validDate, validEntry, ownCategory } = require('../utils/entryValidation');
const { postingFor } = require('../utils/accountLedger');
const { active, splitError } = require('../utils/groupLedger');
const { RecurringInstance, RecurringRule } = require('../models/Recurring');
const { Transaction } = require('../models/Budget');
const Group = require('../models/Group');

exports.getRecurringInstances = async (req, res) => {
  try {
    const { status } = req.query;
    const userId = req.user.id;

    const filter = { userId };

    if (status) {
      filter.status = status;
    }

    const instances = await RecurringInstance.find(filter)
      .populate('recurringRuleId')
      .sort({ dueDate: 1 })
      .lean();

    // Shape data for frontend
    const result = instances.map((i) => ({
      _id: i._id,
      amount: i.amount,
      dueDate: i.dueDate,
      status: i.status,
      title: i.recurringRuleId?.title,
      category: i.recurringRuleId?.category,
      frequency: i.recurringRuleId?.frequency,
      recurringRuleId: i.recurringRuleId?._id,
    }));

    res.json(result);
  } catch (err) {
    reportError('Get recurring instances error:', err);
    res.status(500).json({ message: err.message });
  }
};

// Home approvals and the bills sheet both record through here, so one occurrence posts once.
async function recordPayment(req, res, instance) {
  try {
    const { amount, date } = req.body;

    // A prior attempt may have committed the payment before the instance update failed.
    const recorded = await Transaction.findOne({
      id: `recurring-${instance.id}`, userId:req.user.id, recurringInstanceId:instance._id,
    });
    if (recorded) {
      instance.status = 'approved';
      instance.transactionId = recorded._id;
      await instance.save();
      return res.json({ transaction:recorded, recovered:true });
    }

    const rule = await RecurringRule.findById(instance.recurringRuleId);
    if (!rule || String(rule.userId) !== String(req.user.id)) {
      return res.status(400).json({ message: 'Rule not found' });
    }

    if (!validEntry(amount ?? instance.amount, date ?? instance.dueDate))
      return res.status(400).json({ message:'Invalid amount or date' });
    const personal = rule.groupId ? null : await ownCategory(req.user.id, rule.categoryId);
    if (!rule.groupId && !personal) return res.status(400).json({ message:'Review the recurring category' });
    if (rule.groupId) {
      const group = await Group.findById(rule.groupId);
      if (!group || !active(group, req.user.id)) return res.status(403).json({ message: 'Not an active member' });
      const message = splitError(group, rule.paidBy, amount ?? instance.amount, rule.splitDetails);
      if (message) return res.status(400).json({ message });
    } else if (rule.splitDetails?.length) {
      return res.status(400).json({ message: 'Review legacy rule with missing group before approval' });
    }
    const tx = new Transaction({
      // The existing unique transaction ID prevents duplicate cash movements on retry.
      id: `recurring-${instance.id}`,
      userId: req.user.id,
      paidBy: rule.groupId ? rule.paidBy : req.user.id,
      date: date || instance.dueDate,
      category: rule.groupId ? 'Group expense' : personal.name,
      categoryId: rule.groupId ? undefined : rule.categoryId,
      kind: rule.groupId ? 'expense' : undefined,
      amount: amount ?? instance.amount,
      notes: `Recurring: ${rule.title}`,
      groupId: rule.groupId || null,

      splitDetails: rule.splitDetails || [],

      isRecurring: true,
      recurringInstanceId: instance._id,
    });

    tx.posting = await postingFor(tx, req.user.id, req.body.accountId, true);
    // An upcoming bill gets its instance only once the payment is known to be valid.
    if (instance.isNew) await instance.save();
    await tx.save();
    instance.status = 'approved';
    instance.transactionId = tx._id;
    await instance.save();

    res.json({ transaction: tx });
  } catch (err) {
    if (err.status === 400) return res.status(400).json({ message: err.message });
    if (err.code === 11000) return res.status(409).json({ message: 'Recurring payment already recorded' });
    reportError('Approve recurring error:', err);
    res.status(500).json({ message: err.message });
  }
}

exports.approveRecurringInstance = async (req, res) => {
  try {
    const instance = await RecurringInstance.findById(req.params.id);
    if (!instance || instance.status !== 'pending') {
      return res.status(400).json({ message: 'Invalid instance' });
    }

    if (instance.userId.toString() !== req.user.id) {
      return res.status(403).json({ message: 'Unauthorized' });
    }

    await recordPayment(req, res, instance);
  } catch (err) {
    reportError('Approve recurring error:', err);
    res.status(500).json({ message: err.message });
  }
};

exports.skipRecurringInstance = async (req, res) => {
  try {
    const { id } = req.params;

    const instance = await RecurringInstance.findById(id);
    if (!instance || instance.status !== 'pending') {
      return res.status(400).json({ message: 'Invalid instance' });
    }

    if (instance.userId.toString() !== req.user.id) {
      return res.status(403).json({ message: 'Unauthorized' });
    }

    instance.status = 'skipped';
    await instance.save();

    res.json({ message: 'Recurring skipped' });
  } catch (err) {
    reportError('Skip recurring error:', err);
    res.status(500).json({ message: err.message });
  }
};

exports.getRecurringRules = async (req, res) => {
  try {
    const { RecurringRule } = require('../models/Recurring');

    const rules = await RecurringRule.find({
      userId: req.user.id,
    })
      .sort({ createdAt: -1 })
      .lean();

    res.json(rules);
  } catch (err) {
    reportError('Get recurring rules error:', err);
    res.status(500).json({ message: err.message });
  }
};

exports.createRecurringRule = async (req, res) => {
  try {
    const {
      title,
      amount,
      categoryId,
      frequency,
      startDate,
      groupId,
      paidBy,
      splitDetails = [],
    } = req.body;

    if (!title || !amount || (!groupId && !categoryId) || !frequency || !startDate) {
      return res.status(400).json({ message: 'Missing required fields' });
    }

    if (groupId) {
      const group = await Group.findById(groupId);

      if (!group) {
        return res.status(400).json({ message: 'Invalid groupId' });
      }

      if (!active(group, req.user.id)) return res.status(403).json({ message: 'Not an active member' });
      const message = splitError(group, paidBy, amount, splitDetails);
      if (message) return res.status(400).json({ message });
    }

    if (!validEntry(amount, startDate)) return res.status(400).json({ message:'Invalid amount or date' });
    const personal = groupId ? null : await ownCategory(req.user.id, categoryId);
    if (!groupId && !personal) return res.status(400).json({ message:'Choose a personal category' });
    const rule = await RecurringRule.create({
      userId: req.user.id,
      title,
      type: groupId ? 'expense' : personal.type.toLowerCase(),
      amount,
      category: groupId ? 'Group expense' : personal.name,
      categoryId: groupId ? undefined : categoryId,
      frequency,
      interval: 1,
      subscription: req.body.subscription === true && (!!groupId || personal.type === 'Expense'),
      startDate,
      nextRunAt: startDate,
      groupId: groupId || null,
      paidBy: groupId ? paidBy : null,
      splitDetails: groupId ? splitDetails : [],
      isActive: true,
    });

    // 🔁 Create first pending instance
    await RecurringInstance.create({
      recurringRuleId: rule._id,
      userId: req.user.id,
      dueDate: startDate,
      amount,
      status: 'pending',
    });

    res.status(201).json(rule);
  } catch (err) {
    reportError('Create recurring rule error:', err);
    res.status(500).json({ message: err.message });
  }
};

exports.stopRecurringRule = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    const rule = await RecurringRule.findOne({
      _id: id,
      userId,
    });

    if (!rule) {
      return res.status(404).json({ message: 'Recurring rule not found' });
    }

    // ⏸ Stop rule
    rule.isActive = false;
    await rule.save();

    // ⏭ Skip all pending future instances
    await RecurringInstance.updateMany(
      {
        recurringRuleId: rule._id,
        status: 'pending',
      },
      { status: 'skipped' },
    );

    res.json({ message: 'Recurring stopped successfully' });
  } catch (err) {
    reportError('Stop recurring error:', err);
    res.status(500).json({ message: err.message });
  }
};

exports.enableRecurringRule = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    const rule = await RecurringRule.findOne({ _id: id, userId });

    if (!rule) {
      return res.status(404).json({ message: 'Rule not found' });
    }

    if (rule.isActive) {
      return res.status(400).json({ message: 'Rule already active' });
    }

    const today = indiaDay();

    rule.isActive = true;
    rule.nextRunAt = today; // 🔑 reset schedule
    await rule.save();

    res.json({ message: 'Recurring rule enabled' });
  } catch (err) {
    reportError('Enable recurring rule error:', err);
    res.status(500).json({ message: err.message });
  }
};

exports.deleteRecurringRule = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    const rule = await RecurringRule.findOne({ _id: id, userId });

    if (!rule) {
      return res.status(404).json({ message: 'Rule not found' });
    }

    if (rule.isActive) {
      return res.status(400).json({
        message: 'Stop the recurring rule before deleting',
      });
    }

    // Safety: ensure no approved instances exist
    const approvedCount = await RecurringInstance.countDocuments({
      recurringRuleId: rule._id,
      status: 'approved',
    });

    if (approvedCount > 0) {
      return res.status(400).json({
        message: 'Cannot delete rule with approved transactions',
      });
    }

    // Delete instances
    await RecurringInstance.deleteMany({
      recurringRuleId: rule._id,
    });

    // Delete rule
    await rule.deleteOne();

    res.json({ message: 'Recurring rule removed' });
  } catch (err) {
    reportError('Delete recurring rule error:', err);
    res.status(500).json({ message: err.message });
  }
};

exports.bills = async (req, res) => {
  const { month } = req.query;
  if (typeof month !== 'string' || !validDate(`${month}-01`))
    return res.status(400).json({ message:'Choose a valid month' });
  const userId = req.user.id;
  const start = `${month}-01`, end = `${month}-31`;
  const [rules, instances] = await Promise.all([
    RecurringRule.find({ userId, type:'expense', isActive:true }).lean(),
    RecurringInstance.find({ userId, dueDate:{ $gte:start, $lte:end } }).lean(),
  ]);
  res.json({ today:indiaDay(), items:forecast(rules, instances, start, end) });
};

exports.classifyBill = async (req, res) => {
  if (typeof req.body?.subscription !== 'boolean' || !require('mongoose').isObjectIdOrHexString(req.params.id))
    return res.status(400).json({ message:'Invalid subscription choice' });
  const result = await RecurringRule.updateOne({ _id:req.params.id, userId:req.user.id, type:'expense' },
    { $set:{ subscription:req.body.subscription } });
  if (!result.matchedCount) return res.status(404).json({ message:'Bill unavailable' });
  res.json({ ok:true });
};

// Record one scheduled bill, including one the recurring job has not reached yet.
exports.recordBill = async (req, res) => {
  const { dueDate } = req.body || {};
  if (!validDate(dueDate) || !require('mongoose').isObjectIdOrHexString(req.params.id))
    return res.status(400).json({ message:'Invalid bill' });
  const userId = req.user.id;
  const rule = await RecurringRule.findOne({ _id:req.params.id, userId, type:'expense', isActive:true });
  if (!rule) return res.status(404).json({ message:'Bill unavailable' });
  const instance = await RecurringInstance.findOne({ recurringRuleId:rule._id, dueDate });
  if (instance && instance.status !== 'pending')
    return res.status(409).json({ message:`This bill was already ${instance.status === 'approved' ? 'recorded' : 'skipped'}` });
  // Only dates the forecast lists can be recorded.
  if (!forecast([rule], instance ? [instance] : [], dueDate, dueDate).length)
    return res.status(400).json({ message:'No bill is due on that date' });
  await recordPayment(req, res, instance || new RecurringInstance({
    recurringRuleId:rule._id, userId, dueDate, amount:rule.amount,
  }));
};
