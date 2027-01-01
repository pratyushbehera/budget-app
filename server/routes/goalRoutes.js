const router = require('express').Router();
const goals = require('../controllers/goalController');

router.use(require('../middleware/authMiddleware'));
router.get('/', goals.list);
router.post('/', goals.create);
router.put('/:id', goals.update);
router.delete('/:id', goals.remove);
router.get('/:id/contributions', goals.contributions);
router.post('/:id/contributions', goals.contribute);
router.put('/:id/contributions/:entryId', goals.correct);
router.delete('/:id/contributions/:entryId', goals.withdraw);
router.use((err, req, res, next) => {
  if (err.code === 11000) return res.status(409).json({ message: 'You already have a goal with this name' });
  if (err.status) return res.status(err.status).json({ message: err.message });
  return next(err);
});
module.exports = router;
