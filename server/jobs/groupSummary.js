const Group = require('../models/Group');
const User = require('../models/User');
const { Transaction } = require('../models/Budget');
const { GroupEmail, GroupEmailOff } = require('../models/GroupEmail');
const { active } = require('../utils/groupLedger');
const { addMonths, indiaDay } = require('../utils/recurringDate');
const { emailToken } = require('../utils/emailToken');
const groupMonth = require('../utils/groupMonth');
const groupSummaryEmail = require('../utils/emailTemplates/groupSummaryEmail');
const sendEmail = require('../utils/sendEmail');

const BATCH = 5;

// Claims the email first. If sending fails the claim is dropped, so the next run tries again.
async function send({ user, group, month, summary }) {
  const key = { groupId: group._id, userId: user._id, month };
  try {
    await GroupEmail.create(key);
  } catch (err) {
    if (err.code === 11000) return false;
    throw err;
  }
  try {
    await sendEmail({ to: user.email, ...groupSummaryEmail({
      firstName: user.firstName, groupId: group._id, groupName: group.name, month, summary,
      token: emailToken(user._id, group._id),
    }) });
    return true;
  } catch (err) {
    await GroupEmail.deleteOne(key);
    throw err;
  }
}

/**
 * Emails every member last month's summary of each group that still has something to settle.
 * The month comes from the date in India, so a late or repeated run covers the same month.
 */
module.exports = async function runGroupSummary(now = new Date()) {
  await Promise.all([GroupEmail.init(), GroupEmailOff.init()]);
  const month = addMonths(`${indiaDay(now).slice(0, 7)}-01`, -1).slice(0, 7);
  const counts = { groups: 0, emails: 0, emailFailures: 0 };
  for await (const group of Group.find({}).select('name members').lean().cursor()) {
    const rows = await Transaction.find({ groupId: group._id }).lean();
    if (!rows.length) continue;
    const people = await User.find({ _id: { $in: group.members.map(member => member.userId).filter(Boolean) } })
      .select('firstName lastName email isVerified').lean();
    const users = new Map(people.map(user => [String(user._id), user]));
    const result = groupMonth(group, rows, users, month);
    if (!result) continue;
    counts.groups++;
    const off = new Set((await GroupEmailOff.find({ groupId: group._id }).select('userId').lean()).map(row => String(row.userId)));
    const ready = people.filter(user => user.isVerified && active(group, user._id) && !off.has(String(user._id)));
    for (let i = 0; i < ready.length; i += BATCH) {
      const results = await Promise.allSettled(ready.slice(i, i + BATCH).map(user =>
        send({ user, group, month, summary: result.forMember(String(user._id)) })));
      for (const { status, value } of results) {
        if (status === 'rejected') counts.emailFailures++;
        else if (value) counts.emails++;
      }
    }
  }
  return counts;
};
