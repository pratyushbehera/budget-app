const { Schema, model } = require('mongoose');

const paise = { type: Number, required: true, validate: Number.isSafeInteger };
const schema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  accountId: { type: Schema.Types.ObjectId, ref: 'Account', required: true },
  sequence: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
  requestId: { type: String, required: true, maxlength: 100 },
  recordedPaise: paise,
  actualPaise: paise,
  deltaPaise: paise,
  reason: { type: String, required: true, trim: true, maxlength: 160 },
}, { timestamps: { updatedAt: false } });

// Only one correction can follow a given version of an account's history.
schema.index({ userId: 1, accountId: 1, sequence: -1 }, { unique: true });
schema.index({ userId: 1, requestId: 1 }, { unique: true });
module.exports = model('BalanceAdjustment', schema);
