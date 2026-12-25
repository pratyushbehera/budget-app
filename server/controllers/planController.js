const { Plan } = require('../models/Budget');

exports.getPlans = async (req, res) => {
  try {
    const plan = await Plan.findOne({ userId: req.user.id });
    res.json(plan ? plan.data : {});
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.savePlans = async (req, res) => {
  try {
    const data = req.body;
    const plan = await Plan.findOne({ userId: req.user.id });

    if (plan) {
      plan.data = data;
      await plan.save();
      res.json(plan.data);
    } else {
      const newPlan = new Plan({ userId: req.user.id, data });
      await newPlan.save();
      res.status(201).json(newPlan.data);
    }
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
};

exports.rollover = async (req, res) => {
  const { baseBudget } = require('../utils/monthReport');
  const Category = require('../models/Category');
  const { month } = req.params;
  const { enabled, base } = req.body || {};
  if (!/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(month) || typeof enabled !== 'boolean')
    return res.status(400).json({ message: 'Invalid rollover month or selection' });
  const userId = req.user.id;
  const plan = await Plan.findOne({ userId });
  if (!plan) return res.status(404).json({ message: 'Create a plan first' });
  const key = `rolloverBases.${  month}`;
  if (enabled) {
    if (!Number.isSafeInteger(base) || base <= 0 || base !== baseBudget(await Category.find({ userId }), plan))
      return res.status(409).json({ message: 'Budget changed. Refresh the report.' });
    await Plan.updateOne({ userId, _id: plan._id, [key]: { $exists: false } }, { $set: { [key]: base } });
  } else {
    await Plan.updateOne({ userId, _id: plan._id }, { $unset: { [key]: 1 } });
  }
  res.json({ month, enabled });
};
