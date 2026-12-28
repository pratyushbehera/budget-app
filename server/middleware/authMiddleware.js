const jwt = require('jsonwebtoken');
const User = require('../models/User');
const DeveloperKey = require('../models/DeveloperKey');

const SESSION_SECONDS = 24 * 60 * 60;
const KEY_REJECTED = 'This developer key is no longer valid. Create a new one in FinPal Settings.';

module.exports = async function protect(req, res, next) {
  const match = /^Bearer (\S+)$/i.exec(req.headers.authorization || '');
  if (!match) return res.status(401).json({ message: 'Sign in required' });
  if (DeveloperKey.isKey(match[1])) {
    const key = await DeveloperKey.verify(match[1]);
    if (!key) return res.status(401).json({ message: KEY_REJECTED });
    req.user = await User.findById(key.userId).select('-password');
    if (!req.user) return res.status(401).json({ message: 'Account unavailable' });
    req.usesDeveloperKey = true;
    return next();
  }
  let decoded;
  try {
    decoded = jwt.verify(match[1], process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ message: 'Session expired' });
  }
  // Developer keys used to be one-year tokens that nothing could revoke. Sessions last a day.
  if (decoded.exp - decoded.iat > SESSION_SECONDS)
    return res.status(401).json({ message: KEY_REJECTED });
  if (typeof decoded.id !== 'string' || !/^[a-f0-9]{24}$/i.test(decoded.id))
    return res.status(401).json({ message: 'Invalid session' });
  // A database failure is a server error. Keep the client session intact.
  req.user = await User.findById(decoded.id).select('-password');
  if (!req.user) return res.status(401).json({ message: 'Account unavailable' });
  return next();
};

// A leaked key must not be able to change the password or create more access for itself.
module.exports.requireSession = (req, res, next) => req.usesDeveloperKey ?
  res.status(403).json({ message: 'Sign in to FinPal to do this' }) : next();
