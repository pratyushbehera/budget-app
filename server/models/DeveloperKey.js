const crypto = require('crypto');
const { Schema, model } = require('mongoose');

const PREFIX = 'fpk_';
const LIFETIME = 365 * 24 * 60 * 60 * 1000;

// Only a hash is stored, so the key itself is shown once and cannot be read back.
// Revoking a key deletes it, and expired keys are removed by the TTL index.
const schema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true, index: true },
  hash: { type: String, required: true, unique: true, immutable: true },
  ending: { type: String, required: true, immutable: true },
  expiresAt: { type: Date, required: true, immutable: true, expires: 0 },
  lastUsedAt: Date,
}, { timestamps: { updatedAt: false } });

const hash = key => crypto.createHash('sha256').update(key).digest('hex');

schema.statics.isKey = token => token.startsWith(PREFIX);

schema.statics.issue = async function (userId) {
  const key = PREFIX + crypto.randomBytes(32).toString('hex');
  const record = await this.create({
    userId, hash: hash(key), ending: key.slice(-4), expiresAt: new Date(Date.now() + LIFETIME),
  });
  return { key, record };
};

schema.statics.verify = async function (key) {
  const now = new Date();
  const record = await this.findOne({ hash: hash(key), expiresAt: { $gt: now } });
  // Minute precision is enough for the list and avoids a write on every request.
  if (record && (!record.lastUsedAt || now - record.lastUsedAt > 60000))
    await this.updateOne({ _id: record._id }, { lastUsedAt: now });
  return record;
};

module.exports = model('DeveloperKey', schema);
