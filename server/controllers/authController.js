const reportError = require('../utils/reportError');
const mongoose = require('mongoose');
const User = require('../models/User');
const DeveloperKey = require('../models/DeveloperKey');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { DEFAULT_CATEGORIES } = require('../utils/defaultCategories');
const Category = require('../models/Category');
const Group = require('../models/Group');
const JWT_SECRET = process.env.JWT_SECRET;
const sendEmail = require('../utils/sendEmail');
const resetPasswordEmail = require('../utils/emailTemplates/resetPasswordEmail');
const verifyEmailOtp = require('../utils/emailTemplates/verifyEmailOtp');

const EMAIL_FAILED = 'We could not send the email. Please try again later.';

const generateToken = (id) =>
  jwt.sign({ id }, JWT_SECRET, { expiresIn: '24h' });

exports.registerUser = async (req, res) => {
  const { firstName, lastName, email, password } = req.body;

  try {
    const userExists = await User.findOne({ email });
    if (userExists)
      return res.status(400).json({ message: 'User already exists' });

    const user = await User.create({
      firstName,
      lastName,
      email,
      password,
      isVerified: false,
    });

    if (user) {
      // Seed default categories
      const bulkCategories = [];

      for (const [group, names] of Object.entries(DEFAULT_CATEGORIES)) {
        const type = group === 'Income' ? 'Income' : 'Expense';
        names.forEach((name) => {
          bulkCategories.push({
            userId: user._id,
            type,
            group,
            name,
          });
        });
      }

      const otp = user.generateEmailOtp();
      await user.save({ validateBeforeSave: false });

      Category.insertMany(bulkCategories).catch(err => reportError('Create default categories', err));

      // The account exists either way. A failed email is logged, and the code can be requested again.
      const emailSent = await sendEmail({ to: user.email, ...verifyEmailOtp({ firstName, otp }) })
        .then(() => true, () => false);

      res.status(201).json({
        emailSent,
        message: emailSent
          ? 'Account created. Please verify your email.'
          : 'Account created, but we could not send the verification email. Request a new code in a few minutes.',
      });
    }
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.loginUser = async (req, res) => {
  const { email, password } = req.body;

  try {
    const user = await User.findOne({ email });
    if (user && (await user.matchPassword(password))) {
      if (!user.isVerified) {
        return res.status(403).json({
          message: 'Please verify your email to continue',
          requiresVerification: true,
        });
      }

      res.json({
        _id: user._id,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        token: generateToken(user._id),
      });
    } else {
      res.status(401).json({ message: 'Invalid email or password' });
    }
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.getProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('firstName lastName email isVerified weeklyEmail createdAt updatedAt');
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json(user);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.updateProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    user.firstName = req.body.firstName || user.firstName;
    if (typeof req.body.lastName === 'string') user.lastName = req.body.lastName;
    user.email = req.body.email || user.email;
    if (req.body.password) user.password = req.body.password;
    if (typeof req.body.weeklyEmail === 'boolean') user.weeklyEmail = req.body.weeklyEmail;

    // Revoke first, so a new password never takes effect while an old key still works.
    if (req.body.password) await DeveloperKey.deleteMany({ userId: user._id });
    const updated = await user.save();
    res.json({
      _id: updated._id,
      firstName: updated.firstName,
      lastName: updated.lastName,
      email: updated.email,
      token: generateToken(updated._id),
    });
  } catch (error) {
    if (error.code === 11000)
      res.status(400).json({ message: 'Email already exists' });
    else res.status(500).json({ message: error.message });
  }
};

exports.forgotPassword = async (req, res) => {
  const { email } = req.body;

  try {
    const user = await User.findOne({ email });

    // Always return success (prevents email enumeration)
    if (!user) {
      return res.json({
        message:
          'If an account with that email exists, a password reset link has been sent.',
      });
    }

    // Generate token via model method
    const resetToken = user.getResetPasswordToken();
    await user.save({ validateBeforeSave: false });

    const resetUrl = `${process.env.FRONTEND_URL}/reset-password/${resetToken}`;

    const template = resetPasswordEmail({ firstName: user.firstName, resetUrl });
    try {
      await sendEmail({ to: user.email, ...template });
    } catch {
      return res.status(502).json({ message: EMAIL_FAILED });
    }

    res.json({
      message: 'Password reset link sent',
      ...(process.env.NODE_ENV === 'development' && {
        resetToken,
        resetUrl,
      }),
    });
  } catch (error) {
    reportError('authController', error);
    res.status(500).json({ message: 'Password reset could not be started' });
  }
};

exports.resetPassword = async (req, res) => {
  const { token, password } = req.body;

  try {
    const hashedToken = crypto.createHash('sha256').update(token).digest('hex');

    const user = await User.findOne({
      resetPasswordToken: hashedToken,
      resetPasswordExpire: { $gt: Date.now() },
    });

    if (!user) {
      return res.status(400).json({
        message: 'Token is invalid or has expired',
      });
    }

    user.password = password;
    user.resetPasswordToken = undefined;
    user.resetPasswordExpire = undefined;

    await DeveloperKey.deleteMany({ userId: user._id });
    await user.save();

    res.json({ message: 'Password reset successful' });
  } catch (error) {
    reportError('authController', error);
    res.status(500).json({ message: error.message });
  }
};

exports.verifyEmail = async (req, res) => {
  const { email, otp } = req.body;

  const user = await User.findOne({ email });

  if (!user) {
    return res.status(400).json({
      message: 'Invalid or expired OTP',
    });
  }

  // Check OTP expiry
  if (!user.emailOtpExpire || user.emailOtpExpire < Date.now()) {
    return res.status(400).json({
      message: 'OTP has expired. Please request a new one.',
    });
  }

  const hashedOtp = crypto.createHash('sha256').update(otp).digest('hex');

  // ❌ Wrong OTP
  if (user.emailOtp !== hashedOtp) {
    user.emailOtpAttempts += 1;

    // Invalidate OTP after 5 failed attempts
    if (user.emailOtpAttempts >= 5) {
      user.emailOtpExpire = Date.now();
    }

    await user.save({ validateBeforeSave: false });

    return res.status(400).json({
      message: 'Invalid OTP',
    });
  }

  // The code proves they own the address, so show them invitations sent to it before they had an account.
  // Done before the account is marked verified, so a failure here can be retried with the same code.
  await Group.updateMany(
    { members: { $elemMatch: { email: user.email, userId: null, status: 'pending' } } },
    { $set: { 'members.$.userId': user._id } },
  );

  // ✅ Success
  user.isVerified = true;
  user.emailOtp = undefined;
  user.emailOtpExpire = undefined;
  user.emailOtpAttempts = 0;

  await user.save();

  res.json({
    message: 'Email verified successfully',
    token: generateToken(user._id),
  });
};

exports.resendEmailOtp = async (req, res) => {
  const { email } = req.body;

  const user = await User.findOne({ email });
  if (!user || user.isVerified) return res.json({ message: 'Done' });

  const otp = user.generateEmailOtp();
  await user.save({ validateBeforeSave: false });

  try {
    await sendEmail({ to: user.email, ...verifyEmailOtp({ firstName: user.firstName, otp }) });
  } catch {
    return res.status(502).json({ message: EMAIL_FAILED });
  }

  res.json({ message: 'OTP sent' });
};

const describeKey = ({ _id, ending, createdAt, lastUsedAt, expiresAt }) =>
  ({ _id, ending, createdAt, lastUsedAt, expiresAt });

exports.generateDeveloperKey = async (req, res) => {
  const { key, record } = await DeveloperKey.issue(req.user.id);
  res.status(201).json({ token: key, key: describeKey(record) });
};

exports.listDeveloperKeys = async (req, res) => {
  const keys = await DeveloperKey.find({ userId: req.user.id, expiresAt: { $gt: new Date() } }).sort({ _id: -1 });
  res.json(keys.map(describeKey));
};

exports.revokeDeveloperKey = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: 'Key not found' });
  const { deletedCount } = await DeveloperKey.deleteOne({ _id: req.params.id, userId: req.user.id });
  if (!deletedCount) return res.status(404).json({ message: 'Key not found' });
  res.json({ message: 'Key revoked' });
};
