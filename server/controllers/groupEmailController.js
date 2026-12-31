const { isObjectIdOrHexString: validId } = require('mongoose');
const Group = require('../models/Group');
const { GroupEmailOff } = require('../models/GroupEmail');
const { readEmailToken } = require('../utils/emailToken');
const { active } = require('../utils/groupLedger');

// Signed-in members use the group page. Links in the emails carry their own proof.
async function find(req, res) {
  const { token, groupId } = req.params;
  const key = token === undefined ? { userId: req.user.id, groupId } : readEmailToken(token);
  const group = key && validId(key.groupId) && await Group.findById(key.groupId).select('name members');
  if (group && (token !== undefined || active(group, key.userId))) return { key, name: group.name };
  res.status(404).json({ message: token === undefined ? 'Group not found' : 'This link no longer works, or the group was deleted.' });
  return null;
}

exports.getGroupEmail = async (req, res) => {
  const found = await find(req, res);
  if (found) res.json({ name: found.name, on: !await GroupEmailOff.exists(found.key) });
};

exports.setGroupEmail = async (req, res) => {
  const on = req.body?.on;
  if (typeof on !== 'boolean') return res.status(400).json({ message: 'Choose on or off' });
  const found = await find(req, res);
  if (!found) return undefined;
  if (on) await GroupEmailOff.deleteOne(found.key);
  else await GroupEmailOff.updateOne(found.key, { $setOnInsert: found.key }, { upsert: true }).catch(err => {
    // Two taps at once: the other one already turned it off.
    if (err.code !== 11000) throw err;
  });
  return res.json({ name: found.name, on });
};
