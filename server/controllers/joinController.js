const crypto = require('crypto');
const { isObjectIdOrHexString: validId } = require('mongoose');
const Group = require('../models/Group');
const GroupActivity = require('../models/GroupActivity');
const { active } = require('../utils/groupLedger');
const { notify } = require('../utils/notify');
const reportError = require('../utils/reportError');

const LINK_DAYS = 7;
const GONE = 'This link has expired or was turned off. Ask the group admin for a new one.';

const live = token => ({ 'joinLink.token': token, 'joinLink.expiresAt': { $gt: new Date() } });
const describe = link => ({ link: link && link.expiresAt > new Date() ? { token: link.token, expiresAt: link.expiresAt } : null });

async function memberGroup(req, res, adminOnly) {
  const { groupId } = req.params;
  const group = validId(groupId) && await Group.findById(groupId).select('+joinLink');
  if (!group || !active(group, req.user.id)) {
    res.status(404).json({ message: 'Group not found' });
    return null;
  }
  if (adminOnly && String(group.createdBy) !== String(req.user.id)) {
    res.status(403).json({ message: 'Only the group admin can change the link' });
    return null;
  }
  return group;
}

// Any member can show the code while it is on.
exports.getLink = async (req, res) => {
  const group = await memberGroup(req, res);
  if (group) res.json(describe(group.joinLink));
};

// A new link replaces the old one, which stops working at once.
exports.createLink = async (req, res) => {
  const group = await memberGroup(req, res, true);
  if (!group) return;
  const joinLink = { token: crypto.randomBytes(18).toString('base64url'), expiresAt: new Date(Date.now() + LINK_DAYS * 86400000) };
  await Group.updateOne({ _id: group._id }, { $set: { joinLink } });
  res.status(201).json(describe(joinLink));
};

exports.removeLink = async (req, res) => {
  const group = await memberGroup(req, res, true);
  if (!group) return;
  await Group.updateOne({ _id: group._id }, { $unset: { joinLink: 1 } });
  res.json({ link: null });
};

// Shown before joining, so nobody is added by only opening a link.
exports.previewGroup = async (req, res) => {
  const group = await Group.findOne(live(req.params.token)).populate('createdBy', 'firstName');
  if (!group) return res.status(404).json({ message: GONE });
  res.json({
    groupId: group._id, name: group.name, description: group.description, admin: group.createdBy?.firstName,
    members: group.members.filter(member => member.status === 'accepted').length,
    joined: !!active(group, req.user.id),
  });
};

exports.joinGroup = async (req, res) => {
  const { id, email, firstName } = req.user;
  const match = live(req.params.token);
  const own = { $or: [{ userId: id }, { email }] };
  const accepted = { userId: id, status: 'accepted' };
  // Accept a waiting invitation, or add a new member. The filters keep simultaneous requests to one entry.
  const group = await Group.findOneAndUpdate(
    { ...match, members: { $elemMatch: { ...own, status: 'pending' } } },
    { $set: { 'members.$.status': 'accepted', 'members.$.userId': id } },
  ) || await Group.findOneAndUpdate(
    { ...match, members: { $not: { $elemMatch: own } } },
    { $push: { members: { ...accepted, email, role: 'member' } } },
  );
  if (!group) {
    const already = await Group.findOne({ ...match, members: { $elemMatch: accepted } }).select('_id');
    return already ? res.json({ groupId: already._id }) : res.status(404).json({ message: GONE });
  }
  // They are in the group by now, so a failed record or notice must not fail the request.
  await Promise.all([
    GroupActivity.create({ groupId: group._id, type: 'joined', actorId: id }),
    notify([{ recipient: group.createdBy, type: 'Group', title: 'New group member',
      message: `${firstName} joined "${group.name}" with the group link`, relatedId: group._id }]),
  ]).catch(err => reportError('Join notice', err));
  res.json({ groupId: group._id });
};
