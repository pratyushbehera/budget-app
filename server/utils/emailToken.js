const crypto = require('crypto');

const sign = body => crypto.createHmac('sha256', process.env.JWT_SECRET).update(`group-email:${body}`).digest('base64url');

// Lets an email link change one person's summary for one group without signing in. It opens nothing else.
exports.emailToken = (userId, groupId) => {
  const body = `${userId}.${groupId}`;
  return `${body}.${sign(body)}`;
};

exports.readEmailToken = token => {
  const match = /^([a-f0-9]{24})\.([a-f0-9]{24})\.([\w-]{43})$/.exec(token);
  if (!match) return null;
  const [, userId, groupId, signature] = match;
  return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(sign(`${userId}.${groupId}`))) ? { userId, groupId } : null;
};
