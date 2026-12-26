const { Schema, model } = require('mongoose');

const AccountSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  name: { type: String, required: true, trim: true, maxlength: 80 },
  type: { type: String, enum: ['bank', 'wallet', 'cash'], required: true },
  currency: { type: String, enum: ['INR'], default: 'INR', immutable: true },
  openingPaise: { type: Number, required: true, immutable: true, validate: Number.isSafeInteger },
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
