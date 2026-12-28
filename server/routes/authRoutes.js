const express = require('express');
const router = express.Router();
const protect = require('../middleware/authMiddleware');
const { requireSession } = protect;
const {
  registerUser,
  loginUser,
  getProfile,
  updateProfile,
  forgotPassword,
  resetPassword,
  verifyEmail,
  resendEmailOtp,
  generateDeveloperKey,
  listDeveloperKeys,
  revokeDeveloperKey,
} = require('../controllers/authController');

const {
  loginLimiter,
  forgotPasswordLimiter,
  verifyEmailLimiter,
  resendOtpLimiter,
} = require('../middleware/authRateLimiters');

router.post('/signup', registerUser);
router.post('/login', loginLimiter, loginUser);
router.get('/me', protect, getProfile);
router.put('/profile', protect, requireSession, updateProfile);
router.post('/dev-key', protect, requireSession, generateDeveloperKey);
router.get('/dev-key', protect, requireSession, listDeveloperKeys);
router.delete('/dev-key/:id', protect, requireSession, revokeDeveloperKey);
router.post('/forgot-password', forgotPasswordLimiter, forgotPassword);
router.post('/reset-password', resetPassword);

// Email verification
router.post('/verify-email', verifyEmailLimiter, verifyEmail);
router.post('/resend-email-otp', resendOtpLimiter, resendEmailOtp);

module.exports = router;
