const Notification = require('../models/Notification');
const PushSubscription = require('../models/PushSubscription');
const reportError = require('./reportError');

const BATCH = 20;

function vapid() {
  const { VAPID_PUBLIC_KEY:publicKey, VAPID_PRIVATE_KEY:privateKey, FRONTEND_URL } = process.env;
  if (!publicKey || !privateKey) return null;
  // Push services need a contact. Apple rejects localhost addresses.
  const subject = /^https:/.test(FRONTEND_URL || '') ? FRONTEND_URL : 'mailto:push@example.com';
  return { subject, publicKey, privateKey };
}
exports.publicKey = () => vapid()?.publicKey || null;

async function send(webpush, vapidDetails, device, note) {
  const payload = JSON.stringify({
    id: String(note._id), title: note.title, body: note.message,
    path: note.type === 'Group' ? '/groups' : '/dashboard',
  });
  try {
    await webpush.sendNotification({ endpoint:device.endpoint, keys:device.keys }, payload,
      { vapidDetails, TTL:24 * 60 * 60, timeout:5000 });
  } catch (err) {
    // The browser dropped this subscription: signed out, turned off or uninstalled.
    if ([404, 410].includes(err.statusCode)) await PushSubscription.deleteOne({ _id:device._id });
    else throw err;
  }
}

// Sends saved notifications to their owners' devices. Never throws: the in-app copy is already stored.
async function deliver(notes) {
  const vapidDetails = vapid();
  if (!vapidDetails || !notes.length) return;
  try {
    const webpush = await import('web-push');
    const devices = await PushSubscription.find({ userId:{ $in:notes.map(note => note.recipient) } }).lean();
    const jobs = notes.flatMap(note => devices
      .filter(device => String(device.userId) === String(note.recipient)).map(device => [device, note]));
    for (let i = 0; i < jobs.length; i += BATCH) {
      const results = await Promise.allSettled(jobs.slice(i, i + BATCH)
        .map(([device, note]) => send(webpush, vapidDetails, device, note)));
      for (const result of results) if (result.status === 'rejected') reportError('Push delivery', result.reason);
    }
  } catch (err) {
    reportError('Push delivery', err);
  }
}
exports.deliver = deliver;

// Saves in-app notifications, then sends them to devices. Invited people without an account are skipped.
exports.notify = async items => {
  const known = items.filter(item => item.recipient);
  if (!known.length) return;
  await deliver(await Notification.insertMany(known));
};
