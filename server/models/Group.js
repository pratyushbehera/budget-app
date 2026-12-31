const mongoose = require('mongoose');

const GroupMemberSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null, // user may not exist yet (future invite)
  },
  email: {
    type: String,
    required: true, // either userId or email always present
  },
  role: {
    type: String,
    enum: ['admin', 'member'],
    default: 'member',
  },
  status: {
    type: String,
    enum: ['accepted', 'pending'],
    default: 'pending',
  },
});

const GroupSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      default: '',
      trim: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    members: [GroupMemberSchema], // initial empty; creator becomes admin
    // Anyone holding the token can join until it expires. Hidden by default so group lists never carry it.
    joinLink: {
      type: new mongoose.Schema({
        token: { type: String, required: true },
        expiresAt: { type: Date, required: true },
      }, { _id: false }),
      select: false,
      default: undefined,
    },
  },
  { timestamps: true },
);

GroupSchema.index({ 'joinLink.token': 1 }, { sparse: true });

module.exports = mongoose.model('Group', GroupSchema);
