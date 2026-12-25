const reportError = require('../utils/reportError');
const { validDate, validEntry, ownCategory } = require('../utils/entryValidation');
const { postingFor } = require('../utils/accountLedger');
const { personalTransactions } = require('../utils/personalTransactions');
const { active, splitError, isSettlement } = require('../utils/groupLedger');
const { Transaction } = require('../models/Budget');
const Group = require('../models/Group');
const GroupActivity = require('../models/GroupActivity');

exports.getTransactions = async (req, res) => {
  try {
    const { month, limit, startDate, endDate } = req.query;
    const userId = req.user.id;

    const filter = {};
    if (startDate && endDate) {
      if (!validDate(startDate) || !validDate(endDate) || endDate < startDate)
        return res.status(400).json({ message: 'Invalid date range' });
      filter.date = {
        $gte: startDate,
        $lte: endDate,
      };
    } else if (month) {
      if (typeof month !== 'string' || !validDate(`${month}-01`)) return res.status(400).json({ message:'Invalid month' });
      const start = new Date(`${month}-01`);
      const end = new Date(start);
      end.setUTCMonth(end.getUTCMonth() + 1);

      filter.date = {
        $gte: start.toISOString().split('T')[0],
        $lt: end.toISOString().split('T')[0],
      };
    }

    const transactions = await personalTransactions(userId, filter.date, limit);
    res.json(transactions);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.addTransaction = async (req, res) => {
  try {
    const {
      id,
      date,
      categoryId,
      amount,
      notes,
      groupId,
      splitDetails = [],
      paidBy,
    } = req.body;

    // ---------- GROUP VALIDATION (optional) ----------
    if (groupId) {
      const group = await Group.findById(groupId);

      if (!group) {
        return res.status(400).json({ message: 'Invalid groupId' });
      }

      if (!active(group, req.user.id)) return res.status(403).json({ message: 'Not an active member' });
      const message = splitError(group, paidBy ?? req.user.id, amount, splitDetails);
      if (message) return res.status(400).json({ message });
    }

    if (!validEntry(amount, date) || typeof id !== 'string' || !id.trim() || /^(import|recurring)-/.test(id))
      return res.status(400).json({ message:'Invalid date, amount or entry ID' });
    const personal = groupId ? null : await ownCategory(req.user.id, categoryId);
    if (!groupId && !personal) return res.status(400).json({ message:'Choose a personal category' });
    const payer = groupId ? paidBy ?? req.user.id : req.user.id;
    const transaction = new Transaction({
      id,
      userId: req.user.id,
      paidBy: payer,
      date,
      category: groupId ? 'Group expense' : personal.name,
      categoryId: groupId ? undefined : categoryId,
      kind: groupId ? 'expense' : undefined,
      amount,
      notes,
      groupId: groupId || null,
      splitDetails: groupId ? splitDetails : [],
    });

    transaction.posting = await postingFor(transaction, req.user.id, req.body.accountId, true);
    const saved = await transaction.save();

    if (groupId) {
      await GroupActivity.create({
        groupId,
        type: 'transaction',
        actorId: req.user.id,
        data: {
          amount,
          notes,
          paidBy: payer,
          transactionId: saved._id,
        },
      });
    }

    return res.status(201).json(saved);
  } catch (err) {
    if (err.status === 400) return res.status(400).json({ message: err.message });
    reportError('Add transaction error:', err);
    res.status(400).json({ message: err.message });
  }
};

exports.deleteTransaction = async (req, res) => {
  try {
    const { id } = req.params;

    // Fetch transaction first
    const transaction = await Transaction.findOne({ id });

    if (!transaction) {
      return res.status(404).json({ message: 'Transaction not found' });
    }

    if (isSettlement(transaction)) return res.status(400).json({ message: 'Settlement is not an expense' });

    // Permission check
    const canDelete =
      transaction.paidBy?.toString() === req.user.id ||
      (!transaction.paidBy && transaction.userId.toString() === req.user.id);

    if (!canDelete) {
      return res.status(403).json({ message: 'Not allowed to delete' });
    }

    if (transaction.groupId) {
      const group = await Group.findById(transaction.groupId);
      if (!group || !active(group, req.user.id)) return res.status(403).json({ message: 'Not an active member' });
    }
    // Perform deletion
    await Transaction.deleteOne({ id });

    // Add group activity
    if (transaction.groupId) {
      await GroupActivity.create({
        groupId: transaction.groupId,
        type: 'transaction_deleted',
        actorId: req.user.id,
        data: {
          transactionId: transaction._id,
          amount: transaction.amount,
          notes: transaction.notes,
        },
      });

      // 🔔 Notify group members about deletion
      try {
        const group = await Group.findById(transaction.groupId);
        if (group) {
          const Notification = require('../models/Notification');
          const notifications = group.members
            .filter((m) => m.userId?.toString() !== req.user.id)
            .map((m) => ({
              recipient: m.userId,
              type: 'Group',
              title: 'Transaction Deleted 🗑️',
              message: `${req.user.firstName} deleted a transaction of ₹${transaction.amount}`,
              relatedId: transaction.groupId,
            }));

          if (notifications.length > 0) {
            await Notification.insertMany(notifications);
          }
        }
      } catch (notifyErr) {
        reportError('Delete notification error:', notifyErr);
      }
    }

    res.json({ message: 'Transaction deleted' });
  } catch (err) {
    reportError('Delete transaction error:', err);
    res.status(500).json({ message: err.message });
  }
};

exports.editTransaction = async (req, res) => {
  try {
    const { id } = req.params;

    const transaction = await Transaction.findOne({ id }, '+posting');

    if (!transaction) {
      return res.status(404).json({ message: 'Transaction not found' });
    }

    if (isSettlement(transaction)) return res.status(400).json({ message: 'Settlement is not an expense' });

    // Permission check (same logic as delete)
    const canEdit =
      transaction.paidBy?.toString() === req.user.id ||
      (!transaction.paidBy && transaction.userId.toString() === req.user.id);

    if (!canEdit) {
      return res.status(403).json({ message: 'Not allowed to edit' });
    }

    const {
      date,
      category,
      categoryId,
      amount,
      notes,
      groupId,
      paidBy,
      splitDetails,
    } = req.body;

    if (!validEntry(amount === undefined ? transaction.amount : amount, date === undefined ? transaction.date : date))
      return res.status(400).json({ message:'Invalid amount or date' });
    const oldGroupId = transaction.groupId?.toString();
    const newGroupId = groupId !== undefined ? groupId : oldGroupId;

    // ---------- GROUP VALIDATION ----------
    if (newGroupId) {
      const group = await Group.findById(newGroupId);
      if (!group) return res.status(400).json({ message: 'Invalid groupId' });

      if (!active(group, req.user.id)) return res.status(403).json({ message: 'Not an active member' });
      const message = splitError(group,
        paidBy === undefined ? transaction.paidBy || transaction.userId : paidBy,
        amount === undefined ? transaction.amount : amount,
        splitDetails === undefined ? transaction.splitDetails : splitDetails);
      if (message) return res.status(400).json({ message });
    }
    if (oldGroupId && newGroupId !== oldGroupId)
      return res.status(400).json({ message: 'Cannot move a shared expense' });

    // ---------- Track changed fields for activity ----------
    const changes = {};

    if (amount !== undefined && amount !== transaction.amount)
      changes.amount = { from: transaction.amount, to: amount };

    if (notes !== undefined && notes !== transaction.notes)
      changes.notes = { from: transaction.notes, to: notes };

    if (paidBy !== undefined && paidBy !== transaction.paidBy?.toString())
      changes.paidBy = { from: transaction.paidBy, to: paidBy };

    if (splitDetails !== undefined) changes.splitDetails = 'updated';

    if (groupId !== undefined && groupId !== oldGroupId)
      changes.groupChange = { from: oldGroupId, to: groupId };

    // ---------- APPLY UPDATES ----------
    if (date !== undefined) transaction.date = date;
    if (category !== undefined) transaction.category = category;
    if (categoryId !== undefined) transaction.categoryId = categoryId;
    if (amount !== undefined) transaction.amount = amount;
    if (notes !== undefined) transaction.notes = notes;
    if (groupId !== undefined) transaction.groupId = groupId;
    if (paidBy !== undefined) transaction.paidBy = paidBy;
    if (splitDetails !== undefined) transaction.splitDetails = splitDetails;

    if (newGroupId) {
      transaction.kind = 'expense';
      transaction.category = 'Group expense';
      transaction.categoryId = undefined;
    } else {
      if (categoryId !== undefined || category !== undefined) {
        const personal = await ownCategory(req.user.id, categoryId === undefined ? transaction.categoryId : categoryId);
        if (!personal) return res.status(400).json({ message:'Choose a personal category' });
        transaction.category = personal.name;
      }
      transaction.paidBy = req.user.id;
      transaction.splitDetails = [];
    }
    transaction.posting = await postingFor(transaction, req.user.id, req.body.accountId, false);
    const updated = await transaction.save();

    // ---------- LOG ACTIVITY (only if group exists now or before) ----------
    const activityGroupId = newGroupId || oldGroupId;

    if (activityGroupId && Object.keys(changes).length > 0) {
      await GroupActivity.create({
        groupId: activityGroupId,
        type: 'transaction_edited',
        actorId: req.user.id,
        data: {
          transactionId: updated._id,
          changes,
        },
      });

      // 🔔 Notify group members about edit
      try {
        // We need to fetch the group to get members list if we don't have it
        // Reuse 'group' if we fetched it for validation, or fetch again if needed
        let membersToNotify = [];
        if (newGroupId) {
          const grp = await Group.findById(newGroupId);
          if (grp) membersToNotify = grp.members;
        } else if (oldGroupId) {
          const grp = await Group.findById(oldGroupId);
          if (grp) membersToNotify = grp.members;
        }

        if (membersToNotify.length > 0) {
          const Notification = require('../models/Notification');
          const notifications = membersToNotify
            .filter((m) => m.userId?.toString() !== req.user.id)
            .map((m) => ({
              recipient: m.userId,
              type: 'Group',
              title: 'Transaction Updated ✏️',
              message: `${req.user.firstName} updated a transaction in the group.`,
              relatedId: activityGroupId,
            }));

          if (notifications.length > 0) {
            await Notification.insertMany(notifications);
          }
        }
      } catch (notifyErr) {
        reportError('Edit notification error:', notifyErr);
      }
    }

    res.json(updated);
  } catch (err) {
    if (err.status === 400) return res.status(400).json({ message: err.message });
    if (err.name === 'VersionError') return res.status(409).json({ message: 'Transaction changed. Refresh before editing.' });
    reportError('Edit transaction error:', err);
    res.status(500).json({ message: err.message });
  }
};
