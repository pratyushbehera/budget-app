const { Schema, model } = require('mongoose');

// Both legs share one document. No partial debit if insertion fails.
const TransferSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  from: { type: Schema.Types.ObjectId, ref: 'Account', required: true },
  to: { type: Schema.Types.ObjectId, ref: 'Account', required: true },
  amountPaise: { type: Number, min: 1, required: true, validate: Number.isSafeInteger },
  requestId: { type: String, required: true, maxlength: 100 },
  reversedAt: Date,
}, { timestamps: true });

TransferSchema.index({ userId: 1, requestId: 1 }, { unique: true });
TransferSchema.index({ userId: 1, _id: -1 });
module.exports = model('Transfer', TransferSchema);
