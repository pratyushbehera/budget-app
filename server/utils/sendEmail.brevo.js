const reportError = require('../utils/reportError');
const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
  host: process.env.BREVO_SMTP_HOST,
  port: Number(process.env.BREVO_SMTP_PORT),
  secure: false, // TLS via STARTTLS
  auth: {
    user: process.env.BREVO_SMTP_USER,
    pass: process.env.BREVO_SMTP_PASS,
  },
  // The defaults wait for minutes, longer than a request can.
  connectionTimeout: 10000,
  greetingTimeout: 10000,
  socketTimeout: 15000,
});

// Throws when the mail server refuses the message, so callers never report an email that was not sent.
const sendEmail = async ({ to, subject, html, text, list }) => {
  try {
    await transporter.sendMail({
      from: { name: process.env.BREVO_FROM_NAME || 'FinPal', address: process.env.BREVO_FROM_EMAIL },
      to,
      subject,
      html,
      text,
      list,
    });
  } catch (err) {
    reportError('Send email', err);
    throw err;
  }
};

module.exports = sendEmail;
