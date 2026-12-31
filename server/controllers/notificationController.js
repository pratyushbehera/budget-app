const reportError = require('../utils/reportError');
const { isValidObjectId } = require('mongoose');
const Notification = require('../models/Notification');
const RemovedReminder = require('../models/RemovedReminder');
const runGroupSummary = require('../jobs/groupSummary');
const { runDailyReminder, runWeeklyInsight } = require('../jobs/notificationJobs');

// Get notifications for logged in user
exports.getNotifications = async (req, res) => {
  try {
    const notifications = await Notification.find({ recipient: req.user.id })
      .sort({ createdAt: -1 })
      .limit(50); // limit last 50
    res.json(notifications);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// Mark single notification as read
exports.markAsRead = async (req, res) => {
  try {
    const { id } = req.params;
    const notification = await Notification.findOneAndUpdate(
      { _id: id, recipient: req.user.id },
      { isRead: true },
      { returnDocument: 'after' },
    );

    if (!notification) {
      return res.status(404).json({ message: 'Notification not found' });
    }

    res.json(notification);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// Mark all as read
exports.markAllAsRead = async (req, res) => {
  try {
    await Notification.updateMany(
      { recipient: req.user.id, isRead: false },
      { isRead: true },
    );
    res.json({ message: 'All notifications marked as read' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

async function remove(notes, userId) {
  const keys = notes.filter(note => note.jobKey).map(({ jobKey }) => ({
    updateOne: { filter:{ jobKey }, update:{ $setOnInsert:{ jobKey, createdAt:new Date() } }, upsert:true },
  }));
  if (keys.length) await RemovedReminder.bulkWrite(keys, { ordered:false });
  await Notification.deleteMany({ _id:{ $in:notes.map(note => note._id) }, recipient:userId });
}

// Delete one notification for good
exports.removeNotification = async (req, res) => {
  const { id } = req.params;
  const note = isValidObjectId(id) &&
    await Notification.findOne({ _id:id, recipient:req.user._id }).select('jobKey').lean();
  if (!note) return res.status(404).json({ message: 'Notification not found' });
  await remove([note], req.user._id);
  res.json({ message: 'Notification removed' });
};

// Delete everything up to the newest one the person has seen. Later arrivals stay.
exports.removeNotifications = async (req, res) => {
  const { until } = req.query;
  const date = typeof until === 'string' ? new Date(until) : null;
  if (!date || Number.isNaN(date.getTime()))
    return res.status(400).json({ message: 'Choose which notifications to clear' });
  const notes = await Notification.find({ recipient:req.user._id, createdAt:{ $lte:date } }).select('jobKey').lean();
  await remove(notes, req.user._id);
  res.json({ message: 'Notifications cleared' });
};

// CRON JOB HANDLERS (Protected by cronAuth)
exports.triggerDailyReminder = async (req, res) => {
  try {
    const counts = await runDailyReminder();
    res.json({ ok:true, job:'daily', ...counts });
  } catch (err) {
    reportError('Daily reminder error:', err);
    res.status(500).json({ message: err.message });
  }
};

exports.triggerWeeklyInsight = async (req, res) => {
  try {
    const counts = await runWeeklyInsight();
    res.json({ ok:true, job:'weekly', ...counts });
  } catch (err) {
    reportError('Weekly insight error:', err);
    res.status(500).json({ message: err.message });
  }
};

exports.triggerGroupSummary = async (req, res) => {
  try {
    const counts = await runGroupSummary();
    res.json({ ok:true, job:'monthly', ...counts });
  } catch (err) {
    reportError('Group summary error:', err);
    res.status(500).json({ message: err.message });
  }
};
