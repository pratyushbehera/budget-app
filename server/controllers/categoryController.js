const reportError = require('../utils/reportError');
const { Transaction, Plan } = require('../models/Budget');
const { RecurringRule } = require('../models/Recurring');
const Category = require('../models/Category');
const { syncUserDefaultCategories } = require('../utils/syncDefaultCategories');

exports.getCategories = async (req, res) => {
  try {
    const categories = await Category.find({ userId: req.user.id });
    res.json(categories);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

async function inUse(userId, item) {
  const id = item._id;
  const [history, rule, plan] = await Promise.all([
    Transaction.exists({ userId, groupId:null, $or:[{ categoryId:id }, { categoryId:null, category:item.name }] }),
    RecurringRule.exists({ userId, categoryId:id }),
    Plan.findOne({ userId }).lean(),
  ]);
  return history || rule || Number(plan?.data?.[item.name]) > 0;
}

exports.saveCategory = async (req, res) => {
  try {
    const { type, group } = req.body;
    const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
    if (!['Income','Expense'].includes(type) || typeof group !== 'string' || !group.trim() ||
      !name || name.length > 80 || Object.hasOwn(Object.prototype, name) || /[.$]/.test(name))
      return res
        .status(400)
        .json({ message: 'Choose a type, group and valid category name' });

    const { id } = req.params;
    const userId = req.user.id;
    const item = id ? await Category.findOne({ _id:id, userId }) : new Category({ userId });
    if (!item) return res.status(404).json({ message:'Category unavailable' });
    if (id && (name !== item.name || type !== item.type) && await inUse(userId, item))
      return res.status(409).json({ message:'This category is in use. Only its group can change.' });
    const existing = await Category.findOne({ userId, name, _id:{ $ne:item._id } }).collation({ locale:'en', strength:2 });
    if (existing) return res.status(409).json({ message:'That category already exists' });
    item.set({ type, group:group.trim(), name });
    res.status(id ? 200 : 201).json(await item.save());
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.deleteCategory = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;
    const item = await Category.findOne({ _id:id, userId });
    if (!item) return res.status(404).json({ message:'Category unavailable' });
    if (await inUse(userId, item))
      return res.status(409).json({ message:'This category is used in your history, rules or budget.' });
    await Category.deleteOne({ _id:id, userId });
    res.json({ message: 'Category deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.syncDefaultsForUser = async (req, res) => {
  try {
    const userId = req.user.id;
    await syncUserDefaultCategories(userId);
    res.json({ message: 'Default categories synced successfully' });
  } catch (err) {
    reportError('categoryController', err);
    res.status(500).json({ message: err.message });
  }
};
