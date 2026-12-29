const { layout, paragraph, note, button, escapeHtml, appUrl } = require('./layout');

const LONGEST = 60;
// Names are typed by people, so keep them to one short line.
const short = value => {
  const text = String(value ?? '').replace(/\s+/g, ' ').trim();
  return text.length > LONGEST ? `${text.slice(0, LONGEST - 1)}…` : text;
};

// People without an account get a link that opens sign-up with their address filled in.
// The address sits after the #, so it is never sent to a server or written to its logs.
const groupInviteEmail = ({ email, firstName, registered, inviter, groupName }) => {
  const from = short([inviter.firstName, inviter.lastName].filter(Boolean).join(' ')) || 'Someone';
  const group = short(groupName);
  const greeting = firstName ? `Hi ${firstName},` : 'Hi there,';
  const url = registered ? `${appUrl()}/groups` : `${appUrl()}/#join=${encodeURIComponent(email)}`;
  const action = registered ? 'View invitation' : 'Create your account';
  const about = 'FinPal groups keep track of shared expenses and who owes whom.';
  const next = registered
    ? 'Sign in to FinPal to accept or decline.'
    : `Create a free account with ${email} to see the invitation. It is linked to this address, so another one won’t show it.`;
  const footer = `${from} entered your address to send this invitation. If you don’t know them, you can ignore this email.`;
  return {
    subject: `${from} invited you to “${group}” on FinPal`,
    html: layout({
      title: 'You’re invited to a group',
      preview: `${from} wants to share expenses with you in “${group}”.`,
      body: [
        paragraph(escapeHtml(greeting)),
        paragraph(`<strong>${escapeHtml(from)}</strong> (${escapeHtml(inviter.email)}) invited you to join <strong>${escapeHtml(group)}</strong>. ${about}`),
        button(action, url),
        note(escapeHtml(next)),
      ].join('\n'),
      footer: escapeHtml(footer),
    }),
    text: [
      greeting,
      `${from} (${inviter.email}) invited you to join “${group}”. ${about}`,
      `${action}: ${url}`,
      next,
      footer,
    ].join('\n\n'),
  };
};

module.exports = groupInviteEmail;
