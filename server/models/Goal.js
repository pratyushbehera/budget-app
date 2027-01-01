const { Schema, model } = require('mongoose');

const MOST_PAISE = 1e12;
const paise = { type: Number, required: true, min: 1, max: MOST_PAISE, validate: Number.isSafeInteger };
const owner = { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true };

const GoalSchema = new Schema({
  userId: owner,
  name: { type: String, required: true, trim: true, maxlength: 80 },
  targetPaise: paise,
  dueMonth: { type: String, match: /^[1-9]\d{3}-(0[1-9]|1[0-2])$/ },
}, { timestamps: true });
GoalSchema.index({ userId: 1, name: 1 }, { unique: true });

// Money set aside for a goal. It is not a transaction, so it never counts as spending or income.
const ContributionSchema = new Schema({
  userId: owner,
  goalId: { type: Schema.Types.ObjectId, ref: 'Goal', required: true, immutable: true },
  amountPaise: paise,
  date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
  requestId: { type: String, required: true, maxlength: 100, immutable: true },
  // Set when the money also moved between two accounts. The transfer then decides if this one counts.
  move: { type: new Schema({
    from: { type: Schema.Types.ObjectId, ref: 'Account', required: true },
    to: { type: Schema.Types.ObjectId, ref: 'Account', required: true },
  }, { _id: false }), default: undefined, immutable: true },
}, { timestamps: true });
ContributionSchema.index({ userId: 1, requestId: 1 }, { unique: true });
ContributionSchema.index({ userId: 1, goalId: 1, date: -1, _id: -1 });

module.exports = { MOST_PAISE, Goal: model('Goal', GoalSchema), Contribution: model('GoalContribution', ContributionSchema) };
