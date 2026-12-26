const Notification = require('../models/Notification');

module.exports = async function remind(jobKey, data) {
  await Notification.init();
  try {
    const result = await Notification.updateOne({ jobKey }, {
      $setOnInsert: { ...data, type:'Reminder', createdAt:new Date() },
    }, { upsert:true, timestamps:false });
    return result.upsertedCount;
  } catch (err) {
    if (err.code === 11000 && err.keyPattern?.jobKey) return 0;
    throw err;
  }
};
