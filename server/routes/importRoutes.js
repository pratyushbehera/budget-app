const router = require('express').Router();
router.post('/', require('../middleware/authMiddleware'), require('../controllers/importController').processStatement);
module.exports = router;
