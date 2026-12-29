const { Schema, model } = require('mongoose');

// One participant's private choice of account for a group settlement. The settlement itself only
// moves group debt, so neither side can see or change the other side's posting.
const schema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  transactionId: { type: Schema.Types.ObjectId, ref: 'Transaction', required: true, immutable: true },
  accountId: { type: Schema.Types.ObjectId, ref: 'Account', required: true },
  deltaPaise: { type: Number, required: true, immutable: true, validate: Number.isSafeInteger },
}, { timestamps: true });

// A settlement can reach each person's balance once.
schema.index({ userId: 1, transactionId: 1 }, { unique: true });
module.exports = model('RepaymentPosting', schema);
