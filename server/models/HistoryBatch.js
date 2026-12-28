const { Schema, model } = require('mongoose');

// One reviewed selection of older entries linked to an account. The entries themselves
// carry historyBatchId, so the current state always comes from the transactions.
const schema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  accountId: { type: Schema.Types.ObjectId, ref: 'Account', required: true, immutable: true },
  requestId: { type: String, required: true, maxlength: 100, immutable: true },
  entries: [{
    _id: false,
    transactionId: { type: Schema.Types.ObjectId, ref: 'Transaction', required: true },
    version: { type: Number, required: true, min: 0, validate: Number.isSafeInteger },
  }],
  totalPaise: { type: Number, required: true, validate: Number.isSafeInteger },
  undoneAt: Date,
}, { timestamps: { updatedAt: false } });

schema.index({ userId: 1, requestId: 1 }, { unique: true });
schema.index({ userId: 1, accountId: 1, _id: -1 });
module.exports = model('HistoryBatch', schema);
