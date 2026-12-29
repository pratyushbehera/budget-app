const router = require('express').Router();
const controller = require('../controllers/accountController');
const history = require('../controllers/historyController');
const repayments = require('../controllers/repaymentController');
router.use(require('../middleware/authMiddleware'));
router.get('/', controller.list);
router.post('/', controller.create);
router.put('/:id', controller.update);
router.put('/:id/default', controller.choose);
router.get('/:id/adjustments', controller.adjustments);
router.post('/:id/adjustments', controller.reconcile);
router.get('/:id/history', history.list);
router.post('/:id/history', history.link);
router.get('/:id/history/batches', history.batches);
router.put('/:id/history/batches/:batchId/undo', history.undo);
router.get('/repayments', repayments.list);
router.put('/repayments/:id', repayments.confirm);
router.get('/transfers', controller.history);
router.post('/transfers', controller.transfer);
router.put('/transfers/:id/reverse', controller.reverse);
router.use((err, req, res, next) => {
  if (err.code === 11000) return res.status(409).json({ message: 'Duplicate record' });
  if (['CastError', 'ValidationError'].includes(err.name))
    return res.status(400).json({ message: 'Invalid account or transfer' });
  return next(err);
});
module.exports = router;
