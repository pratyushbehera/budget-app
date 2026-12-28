const { layout, paragraph, note, escapeHtml } = require('./layout');

const verifyEmailOtp = ({ firstName, otp }) => {
  const name = firstName || 'there';
  return {
    subject: 'Verify your FinPal email',
    html: layout({
      title: 'Verify your email',
      preview: 'Your FinPal verification code is inside. It works for 10 minutes.',
      body: [
        paragraph(`Hi ${escapeHtml(name)},`),
        paragraph('Enter this code in FinPal to verify your email address.'),
        `<div class="fp-code fp-mint" style="margin:24px 0;padding:18px 8px;text-align:center;font-size:32px;font-weight:600;letter-spacing:8px;color:#076647;background:#f4f6f4;border:1px solid #dae3df;border-radius:16px;">${escapeHtml(otp)}</div>`,
        note('This code works for 10 minutes.'),
      ].join('\n'),
      footer: 'If you didn’t create a FinPal account, you can ignore this email.',
    }),
    text: [
      `Hi ${name},`,
      `Your FinPal verification code is ${otp}. It works for 10 minutes.`,
      'If you didn’t create a FinPal account, you can ignore this email.',
    ].join('\n\n'),
  };
};

module.exports = verifyEmailOtp;
