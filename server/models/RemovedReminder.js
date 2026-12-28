const mongoose = require('mongoose');

// Remembers the key of a deleted reminder for three days, so that retrying the same job does not
// bring it back. Holds no notification content.
const RemovedReminderSchema = new mongoose.Schema({
  jobKey: { type: String, required: true, unique: true },
  createdAt: { type: Date, default: Date.now, expires: 3 * 24 * 60 * 60 },
});

module.exports = mongoose.model('RemovedReminder', RemovedReminderSchema);
