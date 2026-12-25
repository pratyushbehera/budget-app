const express = require('express');
const router = express.Router();
const { chatStream } = require('../controllers/chatController');

router.post('/chat', require('../middleware/authMiddleware'), chatStream);

module.exports = router;
