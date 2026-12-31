const express = require('express');
const router = express.Router();
const protect = require('../middleware/authMiddleware');
const cronAuth = require('../middleware/cronAuth');
const {
  getNotifications,
  markAsRead,
  markAllAsRead,
  removeNotification,
  removeNotifications,
  triggerDailyReminder,
  triggerWeeklyInsight,
  triggerGroupSummary,
} = require('../controllers/notificationController');

// User routes
router.get('/', protect, getNotifications);
router.put('/:id/read', protect, markAsRead);
router.put('/read-all', protect, markAllAsRead);
router.delete('/', protect, removeNotifications);
router.delete('/:id', protect, removeNotification);

// Cron routes (Protected by CRON_SECRET)
router.post('/cron/daily-reminder', cronAuth, triggerDailyReminder);
router.post('/cron/weekly-insight', cronAuth, triggerWeeklyInsight);
router.post('/cron/group-summary', cronAuth, triggerGroupSummary);

module.exports = router;
