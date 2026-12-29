const { Schema, model } = require('mongoose');

const AccountSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  name: { type: String, required: true, trim: true, maxlength: 80 },
  type: { type: String, enum: ['bank', 'wallet', 'cash', 'card'], required: true },
  currency: { type: String, enum: ['INR'], default: 'INR', immutable: true },
  openingPaise: { type: Number, required: true, immutable: true, validate: Number.isSafeInteger },
  // Cards only. The part of the opening amount owed that was already on a bill.
  openingBilledPaise: { type: Number, immutable: true, min: 0, validate: Number.isSafeInteger },
  card: { type: new Schema({
    statementDay: { type: Number, required: true, min: 1, max: 31, validate: Number.isInteger },
    dueDay: { type: Number, required: true, min: 1, max: 31, validate: Number.isInteger },
    limitPaise: { type: Number, min: 1, validate: Number.isSafeInteger },
  }, { _id: false }), default: undefined },
  selectedAt: Date,
  goal: { type: new Schema({
    name: { type: String, required: true, trim: true, maxlength: 80 },
    dueMonth: { type: String, match: /^[1-9]\d{3}-(0[1-9]|1[0-2])$/ },
    targetPaise: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
  }, { _id: false }), default: undefined },
}, { timestamps: true });

AccountSchema.index({ userId: 1, selectedAt: -1, _id: 1 });
AccountSchema.index({ userId: 1, name: 1 }, { unique: true });

module.exports = model('Account', AccountSchema);
