const PushSubscription = require('../models/PushSubscription');
const { publicKey } = require('../utils/notify');

const MAX_DEVICES = 10;
// The server posts to this address, so accept only the browsers' own push services.
const SERVICES = /(^|\.)(fcm\.googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)$/;

function allowed(endpoint) {
  if (typeof endpoint !== 'string' || endpoint.length > 2048) return false;
  try {
    const url = new URL(endpoint);
    return url.protocol === 'https:' && !url.port && !url.username && SERVICES.test(url.hostname);
  } catch {
    return false;
  }
}
const isKey = (value, bytes) => typeof value === 'string' && /^[\w-]+={0,2}$/.test(value) &&
  Buffer.from(value, 'base64url').length === bytes;

exports.getKey = (req, res) => res.json({ publicKey: publicKey() });

exports.subscribe = async (req, res) => {
  const { endpoint, keys } = req.body || {};
  if (!allowed(endpoint) || !isKey(keys?.p256dh, 65) || !isKey(keys?.auth, 16))
    return res.status(400).json({ message: 'This browser’s notification service is not supported' });
  const userId = req.user._id;
  // A shared browser keeps its endpoint, so the latest person to sign in takes it over.
  await PushSubscription.findOneAndUpdate({ endpoint },
    { $set: { userId, keys: { p256dh:keys.p256dh, auth:keys.auth } } }, { upsert:true });
  const extra = await PushSubscription.find({ userId }).sort({ updatedAt:-1 }).skip(MAX_DEVICES).select('_id').lean();
  if (extra.length) await PushSubscription.deleteMany({ _id:{ $in:extra.map(row => row._id) } });
  return res.status(201).json({ ok:true });
};
