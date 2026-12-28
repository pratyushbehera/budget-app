const mongoose = require('mongoose');

const NotificationSchema = new mongoose.Schema(
  {
    jobKey: { type: String, unique: true, sparse: true },
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    type: {
      type: String,
      enum: ['General', 'Reminder', 'Insight', 'Group'],
      default: 'General',
    },
    title: {
      type: String,
      required: true,
    },
    message: {
      type: String,
      required: true,
    },
    relatedId: {
      type: mongoose.Schema.Types.ObjectId, // Could be TransactionId or GroupId
    },
    // Set while a weekly insight email is being sent and kept once it is out. Cleared if sending fails.
    emailedAt: Date,
    isRead: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true },
);

module.exports = mongoose.model('Notification', NotificationSchema);
