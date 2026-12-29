const express = require('express');
const rateLimit = require('express-rate-limit');
const router = express.Router();
const { chatStream } = require('../controllers/chatController');

// One question can make several paid model calls. Count per user, after sign-in is checked.
const perUser = rateLimit({
  windowMs: 60 * 1000,
  limit: 15,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: req => req.user.id,
  message: { message: 'That’s a lot of questions. Wait a minute and try again.' },
});

router.post('/chat', require('../middleware/authMiddleware'), perUser, chatStream);

module.exports = router;
