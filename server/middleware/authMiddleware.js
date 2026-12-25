const jwt = require('jsonwebtoken');
const User = require('../models/User');

module.exports = async function protect(req, res, next) {
  const match = /^Bearer (\S+)$/i.exec(req.headers.authorization || '');
  if (!match) return res.status(401).json({ message: 'Sign in required' });
  let decoded;
  try {
    decoded = jwt.verify(match[1], process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ message: 'Session expired' });
  }
  if (typeof decoded.id !== 'string' || !/^[a-f0-9]{24}$/i.test(decoded.id))
    return res.status(401).json({ message: 'Invalid session' });
  // A database failure is a server error. Keep the client session intact.
  req.user = await User.findById(decoded.id).select('-password');
  if (!req.user) return res.status(401).json({ message: 'Account unavailable' });
  return next();
};
