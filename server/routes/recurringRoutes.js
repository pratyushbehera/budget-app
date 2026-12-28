const express = require('express');
const router = express.Router();
const protect = require('../middleware/authMiddleware');
const cronAuth = require('../middleware/cronAuth');
const {
  getRecurringInstances,
  enableRecurringRule,
  deleteRecurringRule,
  approveRecurringInstance,
  skipRecurringInstance,
  getRecurringRules,
  createRecurringRule,
  stopRecurringRule,
} = require('../controllers/recurringController');

router.get('/recurring-instances', protect, getRecurringInstances);

router.get('/recurring-rules', protect, getRecurringRules);

router.post(
  '/recurring-instances/:id/approve',
  protect,
  approveRecurringInstance,
);

router.post('/recurring-instances/:id/skip', protect, skipRecurringInstance);

router.post('/recurring-rules', protect, createRecurringRule);

router.post('/recurring-rules/:id/stop', protect, stopRecurringRule);

router.post('/recurring-rules/:id/enable', protect, enableRecurringRule);

router.delete('/recurring-rules/:id', protect, deleteRecurringRule);

router.get('/v1/bills', protect, require('../controllers/recurringController').bills);
router.put('/v1/bills/:id', protect, require('../controllers/recurringController').classifyBill);
router.post('/v1/bills/:id/record', protect, require('../controllers/recurringController').recordBill);

router.post('/recurring-cron-run', cronAuth, async (req, res) => {
  const { runRecurringCron } = require('../jobs/recurringCron');
  const counts = await runRecurringCron();
  res.json({ ok:true, job:'recurring', ...counts });
});

module.exports = router;
