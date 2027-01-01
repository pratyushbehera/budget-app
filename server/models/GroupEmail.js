const { Schema, model } = require('mongoose');

const ids = {
  groupId: { type: Schema.Types.ObjectId, ref: 'Group', required: true },
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
};

// One monthly summary to one member. Saved before sending, so a repeated run never sends it twice.
const sent = new Schema({ ...ids, month: { type: String, required: true, match: /^\d{4}-\d{2}$/ } }, { timestamps: true });
sent.index({ groupId: 1, userId: 1, month: 1 }, { unique: true });

// Someone who turned a group's summary off. Kept apart from the group, so other members can't see it
// and it survives leaving and joining again.
const off = new Schema(ids, { timestamps: true });
off.index({ groupId: 1, userId: 1 }, { unique: true });

module.exports = { GroupEmail: model('GroupEmail', sent), GroupEmailOff: model('GroupEmailOff', off) };
