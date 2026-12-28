const { layout, paragraph, note, button, escapeHtml } = require('./layout');

const resetPasswordEmail = ({ firstName, resetUrl }) => {
  const name = firstName || 'there';
  return {
    subject: 'Reset your FinPal password',
    html: layout({
      title: 'Reset your password',
      preview: 'Choose a new FinPal password. The link works for 10 minutes.',
      body: [
        paragraph(`Hi ${escapeHtml(name)},`),
        paragraph('We received a request to reset your FinPal password. Choose a new one with the button below.'),
        button('Reset password', resetUrl),
        note('This link works for 10 minutes. If you didn’t ask for it, you can ignore this email and your password stays the same.'),
      ].join('\n'),
      footer: `If the button doesn’t work, copy this link into your browser:<br /><span style="word-break:break-all;">${escapeHtml(resetUrl)}</span>`,
    }),
    text: [
      `Hi ${name},`,
      'We received a request to reset your FinPal password. Choose a new one here:',
      resetUrl,
      'This link works for 10 minutes. If you didn’t ask for it, you can ignore this email.',
    ].join('\n\n'),
  };
};

module.exports = resetPasswordEmail;
