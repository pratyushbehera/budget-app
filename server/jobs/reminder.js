const Notification = require('../models/Notification');
const RemovedReminder = require('../models/RemovedReminder');

// Saves the reminder once per job key. Returns it when new, or null when it was already sent.
module.exports = async function remind(jobKey, data) {
  await Notification.init();
  if (await RemovedReminder.exists({ jobKey })) return null;
  const note = { type:'Reminder', ...data };
  try {
    const result = await Notification.updateOne({ jobKey }, {
      $setOnInsert: { ...note, createdAt:new Date() },
    }, { upsert:true, timestamps:false });
    return result.upsertedCount ? { ...note, _id:result.upsertedId } : null;
  } catch (err) {
    if (err.code === 11000 && err.keyPattern?.jobKey) return null;
    throw err;
  }
};
