const { isObjectIdOrHexString } = require('mongoose');
const reportError = require('../utils/reportError');
const { notify } = require('../utils/notify');
const { Transaction } = require('../models/Budget');
const Group = require('../models/Group');
const GroupActivity = require('../models/GroupActivity');
const User = require('../models/User');
const sendEmail = require('../utils/sendEmail');
const groupInviteEmail = require('../utils/emailTemplates/groupInviteEmail');
const { active, isSettlement, ledger, paise, settlementSides, storedPaise } = require('../utils/groupLedger');

const EMAIL = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/;
const INVITES_PER_HOUR = 20;

// POST /api/groups
exports.createGroup = async (req, res) => {
  try {
    const { name, description, members = [] } = req.body;

    // creator added as admin
    const creatorMember = {
      userId: req.user._id,
      email: req.user.email,
      role: 'admin',
      status: 'accepted',
    };

    const group = await Group.create({
      name,
      description,
      createdBy: req.user._id,
      members: [creatorMember, ...members],
    });

    res.status(201).json(group);
  } catch (err) {
    reportError('Create group error:', err);
    res.status(500).json({ message: 'Failed to create group' });
  }
};

// GET /api/groups
exports.getMyGroups = async (req, res) => {
  try {
    const groups = await Group.find({
      'members.userId': req.user._id,
    }).select('_id name createdBy description members');

    res.json(groups);
  } catch (err) {
    res.status(500).json({ message: 'Failed to fetch groups' });
  }
};

// GET /api/groups/:groupId
exports.getGroupDetails = async (req, res) => {
  try {
    const group = await Group.findById(req.params.groupId).populate(
      'members.userId',
      'firstName email',
    );

    if (!group) return res.status(404).json({ message: 'Group not found' });

    // check membership
    const isMember = group.members.some(
      (m) => m.userId?._id?.toString() === req.user._id.toString(),
    );
    if (!isMember) {
      return res.status(403).json({ message: 'Not authorized' });
    }

    res.json(group);
  } catch (err) {
    res.status(500).json({ message: 'Failed to fetch group details' });
  }
};

exports.getGroupTransactions = async (req, res) => {
  try {
    const { groupId } = req.params;

    // Validate group exists
    const group = await Group.findById(groupId);
    if (!group) return res.status(404).json({ message: 'Group not found' });

    // Validate user belongs to group
    const isMember = group.members.some(
      (m) => m.userId?.toString() === req.user.id,
    );
    if (!isMember)
      return res.status(403).json({ message: 'Not in this group' });

    const transactions = await Transaction.find({ groupId }).sort({
      date: -1,
    });

    res.json(transactions);
  } catch (err) {
    reportError('Group transactions error:', err);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.getGroupSummary = async (req, res) => {
  try {
    const { groupId } = req.params;
    const userId = req.user.id;

    // 1. Load group with populated members
    const group = await Group.findById(groupId).populate('members.userId', 'firstName email');
    if (!group) return res.status(404).json({ message: 'Group not found' });

    // Ensure requester is group member
    const isMember = group.members.some(
      (m) => m.userId?._id?.toString() === userId.toString(),
    );
    if (!isMember) return res.status(403).json({ message: 'Not authorized' });

    // 2. Load all group transactions
    const transactions = await Transaction.find({ groupId });

    const { balances, totalPaid, review } = ledger(group, transactions);
    if (review.length) return res.status(409).json({ message: 'Review group expenses with mismatched shares before settling', review });
    const creditors = [];
    const debtors = [];

    Object.entries(balances).forEach(([user, amt]) => {
      if (amt > 0) creditors.push({ user, amt });
      else if (amt < 0) debtors.push({ user, amt: Math.abs(amt) });
    });

    // sort for greedy settlement
    creditors.sort((a, b) => b.amt - a.amt);
    debtors.sort((a, b) => b.amt - a.amt);

    // 6. Compute settlements
    const settlements = [];

    let cPointer = 0;
    let dPointer = 0;

    while (dPointer < debtors.length && cPointer < creditors.length) {
      const debtor = debtors[dPointer];
      const creditor = creditors[cPointer];

      const settledAmt = Math.min(debtor.amt, creditor.amt);

      const findMember = (idOrEmail) =>
        group.members.find(
          (m) => m.userId?._id?.toString() === idOrEmail || m.email === idOrEmail,
        );

      settlements.push({
        from: {
          id: debtor.user,
          name:
            findMember(debtor.user)?.userId?.firstName ||
            findMember(debtor.user)?.email || 'Unknown',
        },
        to: {
          id: creditor.user,
          name:
            findMember(creditor.user)?.userId?.firstName ||
            findMember(creditor.user)?.email || 'Unknown',
        },
        amount: settledAmt / 100,
      });

      debtor.amt -= settledAmt;
      creditor.amt -= settledAmt;

      // move pointer if settled
      if (debtor.amt === 0) dPointer++;
      if (creditor.amt === 0) cPointer++;
    }

    res.json({
      rawBalances: Object.fromEntries(Object.entries(balances).map(([id, n]) => [id, n / 100])),
      totalPaid,
      settlements,
    });
  } catch (err) {
    reportError('Error computing summary:', err);
    res.status(500).json({ message: 'Server error' });
  }
};

// Tells the other side. The payment is already saved, so a failed notice must not fail the request.
async function tell(recipient, group, title, message) {
  try {
    await notify([{ recipient, type: 'Group', title, message, relatedId: group._id }]);
  } catch (err) {
    reportError('Settlement notification error:', err);
  }
}

// Moves group debt only. Each side records its own account separately and privately.
exports.settleUp = async (req, res) => {
  try {
    const { groupId } = req.params;
    const { id, from, to, amount } = req.body;

    const group = await Group.findById(groupId);
    if (!group || from !== String(req.user.id) || !active(group, from))
      return res.status(403).json({ message: 'Only the paying member can settle' });
    if (!active(group, to) || from === to || !paise(amount) ||
        typeof id !== 'string' || !id.trim() || id.length > 100 || /^(import|recurring)-/.test(id))
      return res.status(400).json({ message: 'Invalid settlement' });

    // A retry returns the payment it already recorded, even one reversed since.
    const replay = tx => {
      const sides = settlementSides(tx);
      if (!isSettlement(tx) || String(tx.groupId) !== groupId || sides.from !== from ||
          sides.to !== to || storedPaise(tx.amount) !== paise(amount))
        return res.status(409).json({ message: 'This payment was already recorded with other details. Refresh and check the group activity.' });
      return res.json(tx);
    };
    // The retry check and the balance come from one read, so a retry never looks like an overpayment.
    const rows = await Transaction.find({ groupId });
    const recorded = rows.find(tx => tx.id === id);
    if (recorded) return replay(recorded);
    const { balances, review } = ledger(group, rows);
    if (review.length) return res.status(409).json({ message: 'Review mismatched shares first' });
    if (paise(amount) > Math.min(-balances[from], balances[to]))
      return res.status(400).json({ message: 'Settlement exceeds outstanding balance' });

    let tx;
    try {
      tx = await Transaction.create({
        id,
        userId: req.user.id, // creator
        paidBy: from, // payer
        groupId,
        amount,
        category: 'Settlement',
        kind: 'settlement',
        date: new Date().toISOString().split('T')[0],
        notes: 'Settlement between members',
        splitDetails: [{ userId: to, shareAmount: amount }],
      });
    } catch (err) {
      if (err.code !== 11000) throw err;
      return replay(await Transaction.findOne({ id }));
    }

    await GroupActivity.create({
      groupId,
      type: 'settle',
      actorId: from,
      data: { to, amount },
    });
    await tell(to, group, 'Repayment recorded',
      `${req.user.firstName} recorded paying you ₹${amount} in "${group.name}". Open the group to add it to your account.`);
    res.json(tx);
  } catch (err) {
    reportError('groupController', err);
    res.status(500).json({ message: err.message });
  }
};

// Restores the debt once and keeps the record. Account postings stay as each person left them.
exports.reverseSettlement = async (req, res) => {
  try {
    const { groupId, id } = req.params;
    const group = isObjectIdOrHexString(groupId) && await Group.findById(groupId);
    if (!group || !active(group, req.user.id))
      return res.status(404).json({ message: 'Repayment unavailable' });
    const tx = await Transaction.findOne({ id, groupId });
    if (!tx || !isSettlement(tx)) return res.status(404).json({ message: 'Repayment unavailable' });
    const { from, to } = settlementSides(tx);
    const amount = storedPaise(tx.amount) / 100;
    if (from !== String(req.user.id))
      return res.status(403).json({ message: 'Only the member who paid can reverse this' });
    const reversed = await Transaction.findOneAndUpdate({ _id: tx._id, reversedAt: null },
      { $currentDate: { reversedAt: true }, $inc: { __v: 1 } }, { returnDocument: 'after' });
    if (!reversed) return res.json(await Transaction.findById(tx._id));

    await GroupActivity.create({
      groupId,
      type: 'settle_reversed',
      actorId: from,
      data: { to, amount },
    });
    await tell(to, group, 'Repayment reversed',
      `${req.user.firstName} reversed a repayment of ₹${amount} in "${group.name}". If you added it to your account, open the group to remove it.`);
    res.json(reversed);
  } catch (err) {
    reportError('Reverse settlement error:', err);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.updateGroup = async (req, res) => {
  try {
    const { groupId } = req.params;
    const { name, description } = req.body;

    const group = await Group.findById(groupId);
    if (!group) return res.status(404).json({ message: 'Group not found' });

    // Only admin can rename group
    if (group.createdBy.toString() !== req.user.id)
      return res.status(403).json({ message: 'Only admin can rename group' });

    if (name) group.name = name;
    if (description !== undefined) group.description = description;

    await group.save();
    res.json(group);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.deleteGroup = async (req, res) => {
  try {
    const group = await Group.findById(req.params.groupId);
    if (!group) return res.status(404).json({ message: 'Group not found' });

    // Only creator/admin can delete
    if (group.createdBy.toString() !== req.user.id)
      return res.status(403).json({ message: 'Only admin can delete group' });

    await group.deleteOne();

    res.json({ message: 'Group deleted successfully' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.leaveGroup = async (req, res) => {
  try {
    const { groupId } = req.params;
    const userId = req.user.id;

    const group = await Group.findById(groupId);
    if (!group) return res.status(404).json({ message: 'Group not found' });

    const isAdmin = group.createdBy.toString() === userId;

    // Admin cannot leave unless there is a replacement admin
    if (isAdmin) {
      if (group.members.length === 1) {
        // only member
        await group.deleteOne();
        return res.json({
          message: 'Group deleted as you were the only member',
        });
      }

      const remaining = group.members.filter(
        (m) => m.userId?.toString() !== userId,
      );

      // Assign new admin (first non-admin)
      group.createdBy = remaining[0].userId;
    }

    // Remove current user
    group.members = group.members.filter(
      (m) => m.userId?.toString() !== userId,
    );

    await group.save();

    await GroupActivity.create({
      groupId,
      type: 'left',
      actorId: userId,
    });

    res.json({ message: 'Left group successfully' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.removeMember = async (req, res) => {
  try {
    const { groupId } = req.params;
    const { memberId } = req.body;

    const group = await Group.findById(groupId);
    if (!group) return res.status(404).json({ message: 'Group not found' });

    // Only admin
    if (group.createdBy.toString() !== req.user.id)
      return res.status(403).json({ message: 'Not authorized' });

    const target = group.members.find(m => memberId
      ? m.userId?.toString() === memberId
      : !m.userId && m.status === 'pending' && m.email === req.body.email);
    if (!target || target.userId?.toString() === req.user.id)
      return res.status(400).json({ message: 'Choose a non-admin member or pending invitation' });
    group.members.pull(target._id);

    await group.save();

    await GroupActivity.create({
      groupId,
      type: 'removed',
      actorId: req.user.id,
      data: { removedUserId: memberId },
    });

    if (!memberId) return res.json({ message: 'Invitation cancelled' });
    // 🔔 Notification for Removed User
    await notify([{
      recipient: memberId,
      type: 'Group',
      title: 'Removed from Group 🚫',
      message: `You were removed from "${group.name}"`,
      relatedId: group._id, // Keep ID reference even if removed, or null
    }]);

    res.json({ message: 'Member removed' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.inviteMember = async (req, res) => {
  try {
    const { groupId } = req.params;
    const inviterId = req.user.id;
    // Accounts store lower-case addresses, and invitations are matched to them.
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';

    if (!email) return res.status(400).json({ message: 'Email is required' });
    if (email.length > 254 || !EMAIL.test(email))
      return res.status(400).json({ message: 'Enter a valid email address' });

    const group = await Group.findById(groupId);
    if (!group) return res.status(404).json({ message: 'Group not found' });

    // Only admin (creator) can invite
    if (group.createdBy.toString() !== inviterId)
      return res.status(403).json({ message: 'Not authorized' });

    // Prevent duplicate invites
    const existing = group.members.find((m) => m.email.toLowerCase() === email);
    if (existing)
      return res.status(400).json({ message: 'User already invited' });

    // Each invitation emails an address the inviter typed. Counted in the database, because serverless
    // instances do not share memory.
    const recent = await GroupActivity.countDocuments({
      actorId: inviterId, type: 'invite', createdAt: { $gt: new Date(Date.now() - 3600000) },
    });
    if (recent >= INVITES_PER_HOUR)
      return res.status(429).json({ message: 'Too many invitations. Try again in an hour.' });

    // Check if email belongs to existing user
    const user = await User.findOne({ email });

    // Two requests at once must not add or email the same person twice.
    const updated = await Group.findOneAndUpdate(
      { _id: groupId, 'members.email': { $ne: email } },
      { $push: { members: { email, userId: user?._id || null, status: 'pending', role: 'member' } } },
      { returnDocument: 'after' },
    );
    if (!updated) return res.status(400).json({ message: 'User already invited' });

    await GroupActivity.create({
      groupId,
      type: 'invite',
      actorId: inviterId,
      data: { email },
    });

    // 🔔 Notification for Invited User
    if (user) {
      await notify([{
        recipient: user._id,
        type: 'Group',
        title: 'Group Invite ✉️',
        message: `${req.user.firstName} invited you to join "${group.name}"`,
        relatedId: group._id,
      }]).catch(err => reportError('Invite notification', err));
    }

    // The invitation is saved either way. A failed email is logged by sendEmail.
    const emailSent = await sendEmail({
      to: email,
      ...groupInviteEmail({
        email, firstName: user?.firstName, registered: !!user, inviter: req.user, groupName: group.name,
      }),
    }).then(() => true, () => false);

    res.json({
      emailSent,
      message: emailSent
        ? 'Invitation sent'
        : 'The invitation was added, but we could not send the email. Cancel it and invite them again later.',
      group: updated,
    });
  } catch (err) {
    reportError('Invite error:', err);
    res.status(500).json({ message: err.message });
  }
};

exports.acceptInvite = async (req, res) => {
  try {
    const userId = req.user.id;
    const email = req.user.email;
    const { groupId, reject } = req.body;
    if (!isObjectIdOrHexString(groupId)) return res.status(400).json({ message: 'Invalid groupId' });

    const invite = { email, status: 'pending' };
    const result = await Group.updateOne(
      { _id: groupId, members: { $elemMatch: invite } },
      reject === true ? { $pull: { members: invite } } :
        { $set: { 'members.$.status': 'accepted', 'members.$.userId': userId } },
    );
    if (!result.matchedCount) return res.status(404).json({ message: 'Invite no longer available' });

    res.json({ message: reject === true ? 'Invite declined' : 'Invite accepted successfully' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getGroupActivity = async (req, res) => {
  try {
    const { groupId } = req.params;

    const group = await Group.findById(groupId);
    if (!group) return res.status(404).json({ message: 'Group not found' });
    if (!group.members.some((m) => m.userId?.toString() === req.user.id))
      return res.status(403).json({ message: 'Not in this group' });

    const activities = await GroupActivity.find({ groupId })
      .sort({ createdAt: -1 })
      .limit(50)
      .populate('actorId', 'firstName email');

    res.json(activities);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
