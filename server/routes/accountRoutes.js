const router = require('express').Router();
const controller = require('../controllers/accountController');
router.use(require('../middleware/authMiddleware'));
router.get('/', controller.list);
router.post('/', controller.create);
router.put('/:id', controller.update);
router.put('/:id/default', controller.choose);
router.get('/:id/adjustments', controller.adjustments);
router.post('/:id/adjustments', controller.reconcile);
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
