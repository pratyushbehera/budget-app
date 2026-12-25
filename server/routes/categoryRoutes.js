const express = require('express');
const router = express.Router();
const protect = require('../middleware/authMiddleware');
const {
  getCategories,
  saveCategory,
  deleteCategory,
  syncDefaultsForUser,
} = require('../controllers/categoryController');

router.route('/').get(protect, getCategories).post(protect, saveCategory);

router.route('/:id').put(protect, saveCategory).delete(protect, deleteCategory);

router.post('/sync-defaults', protect, syncDefaultsForUser);

module.exports = router;
