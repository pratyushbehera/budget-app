const router = require('express').Router();
const protect = require('../middleware/authMiddleware');
const { getKey, subscribe } = require('../controllers/pushController');

router.get('/', protect, getKey);
router.post('/', protect, protect.requireSession, subscribe);

module.exports = router;
