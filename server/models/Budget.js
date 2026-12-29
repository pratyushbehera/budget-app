const mongoose = require('mongoose');

// Private cash movement, separate from participants' spending shares.
const PostingSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  accountId: { type: mongoose.Schema.Types.ObjectId, ref: 'Account', required: true },
  categoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Category' },
  deltaPaise: { type: Number, required: true, validate: Number.isSafeInteger },
  // Set when the opening balance already includes this entry. Its deltaPaise is then zero.
  historyBatchId: { type: mongoose.Schema.Types.ObjectId, ref: 'HistoryBatch' },
}, { _id: false });

const TransactionSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }, // Added userId
  paidBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: false,
  },
  date: { type: String, required: true },
  category: { type: String, required: true },
  kind: { type: String, enum: ['expense', 'settlement'] },
  categoryId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Category',
    required() { return !this.groupId; },
  },
  amount: { type: Number, required: true },
  notes: { type: String },
  groupId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Group',
    default: null,
  },
  splitDetails: [
    {
      userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        default: null,
      },
      email: { type: String }, // if invited but not registered yet
      shareAmount: { type: Number, default: 0 }, // amount owed
    },
  ],
  posting: { type: PostingSchema, select: false },
  // Settlements only. A reversed one stays visible and stops counting towards group debt.
  reversedAt: Date,
  isRecurring: { type: Boolean, default: false },
  recurringInstanceId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'RecurringInstance',
    default: null,
  },
});

TransactionSchema.set('optimisticConcurrency', true);
TransactionSchema.index({ 'posting.userId': 1, 'posting.accountId': 1 }, { sparse: true });

const PlanSchema = new mongoose.Schema({
  rolloverBases: { type: Map, of: Number, default: undefined },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }, // Added userId
  // To store plans as year -> month -> category -> amount
  // Example: { '2024': { '01': { 'Salary': 50000, 'Rent': 15000 } } }
  data: { type: mongoose.Schema.Types.Mixed, default: {} },
});

const Transaction = mongoose.model('Transaction', TransactionSchema);
const Plan = mongoose.model('Plan', PlanSchema);

module.exports = { Transaction, Plan };
