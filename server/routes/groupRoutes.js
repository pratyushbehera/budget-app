const express = require('express');
const router = express.Router();
const {
  createGroup,
  getMyGroups,
  getGroupDetails,
  getGroupTransactions,
  getGroupSummary,
  settleUp,
  reverseSettlement,
  updateGroup,
  deleteGroup,
  leaveGroup,
  removeMember,
  inviteMember,
  acceptInvite,
  getGroupActivity,
} = require('../controllers/groupController');
const { getBalances, settleAll } = require('../controllers/settleAllController');
const { getLink, createLink, removeLink, previewGroup, joinGroup } = require('../controllers/joinController');
const { getGroupEmail, setGroupEmail } = require('../controllers/groupEmailController');
const protect = require('../middleware/authMiddleware');

// CREATE group
router.post('/', protect, createGroup);

// Get all groups for logged user
router.get('/', protect, getMyGroups);

// One balance per person across every shared group
router.get('/balances', protect, getBalances);
router.post('/balances/:memberId/settle', protect, settleAll);

// Joining with a link or QR code
router.get('/join/:token', protect, previewGroup);
router.post('/join/:token', protect, joinGroup);
router.get('/:groupId/join-link', protect, getLink);
router.post('/:groupId/join-link', protect, createLink);
router.delete('/:groupId/join-link', protect, removeLink);

// Monthly summary email. The first two take the signed link from an email instead of a session.
router.get('/email-link/:token', getGroupEmail);
router.put('/email-link/:token', setGroupEmail);
router.get('/:groupId/email', protect, getGroupEmail);
router.put('/:groupId/email', protect, setGroupEmail);

// Get specific group details
router.get('/:groupId', protect, getGroupDetails);

router.put('/:groupId', protect, updateGroup);
router.delete('/:groupId', protect, deleteGroup);

router.post('/:groupId/leave', protect, leaveGroup);

router.post('/:groupId/remove', protect, removeMember);

router.get('/:groupId/transactions', protect, getGroupTransactions);

router.get('/:groupId/summary', protect, getGroupSummary);

router.post('/:groupId/settle', protect, settleUp);
router.put('/:groupId/settlements/:id/reverse', protect, reverseSettlement);

router.post('/:groupId/invite', protect, inviteMember);

router.post('/invites/accept', protect, acceptInvite);

router.get('/:groupId/activity', protect, getGroupActivity);

module.exports = router;
