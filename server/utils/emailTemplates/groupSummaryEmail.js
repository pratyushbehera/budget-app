const { layout, paragraph, note, button, escapeHtml, appUrl } = require('./layout');

const SHOWN = 5;
const LONGEST = 60;
const short = value => {
  const text = String(value ?? '').replace(/\s+/g, ' ').trim();
  return text.length > LONGEST ? `${text.slice(0, LONGEST - 1)}…` : text;
};
const money = paise => `₹${(paise / 100).toLocaleString('en-IN', {
  minimumFractionDigits: paise % 100 ? 2 : 0, maximumFractionDigits: 2,
})}`;
const date = (value, options) => new Date(`${value}T00:00:00Z`).toLocaleDateString('en-GB', { ...options, timeZone: 'UTC' });

const row = ({ title, detail, paise, strong }, last) => `
<tr>
  <td class="fp-line" style="padding:12px 0;${last ? '' : 'border-bottom:1px solid #dae3df;'}">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      <tr>
        <td class="fp-text" style="font-size:14px;font-weight:${strong ? 600 : 400};color:#111b18;word-break:break-word;">${escapeHtml(title)}</td>
        <td class="fp-text" align="right" valign="top" style="padding-left:12px;font-size:14px;font-weight:600;white-space:nowrap;color:#111b18;">${money(paise)}</td>
      </tr>
    </table>
    ${detail ? `<div class="fp-muted" style="margin-top:3px;font-size:12px;color:#55635e;word-break:break-word;">${escapeHtml(detail)}</div>` : ''}
  </td>
</tr>`;
const section = (title, rows, more) => !rows.length ? '' : `
<h2 class="fp-text" style="margin:20px 0 2px;font-size:16px;font-weight:600;color:#111b18;">${title}</h2>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows.map((item, i) => row(item, i === rows.length - 1)).join('')}</table>
${more ? note(escapeHtml(more)) : ''}`;
const more = (items, what) => items.length > SHOWN ? `And ${items.length - SHOWN} more ${what} in the group.` : '';

const groupSummaryEmail = ({ firstName, groupId, groupName, month, summary, token }) => {
  const { balance, total, share, paid, count, expenses, payments, onHold } = summary;
  const name = firstName || 'there';
  const group = short(groupName);
  const period = date(`${month}-01`, { month: 'long', year: 'numeric' });
  const url = `${appUrl()}/groups/${groupId}`;
  const stop = `${appUrl()}/unsubscribe/${token}`;
  const label = onHold ? 'Balance on hold' : balance < 0 ? 'You owe' : balance > 0 ? 'You get' : 'You’re settled';
  const amount = onHold || !balance ? '' : money(Math.abs(balance));
  const spent = count ?
    `The group shared ${count} ${count === 1 ? 'expense' : 'expenses'} worth ${money(total)} in ${period}. Your share was ${money(share)} and you paid ${money(paid)}.` :
    `No expenses were added for ${period}.`;
  const hold = onHold ? 'The shares of some expenses don’t add up to the amount paid. Open the group to see which ones. The balance returns once they are fixed.' : '';
  const owed = payments.slice(0, SHOWN).map(item => ({ title: `${short(item.from)} ${item.from === 'You' ? 'pay' : 'pays'} ${short(item.to === 'You' ? 'you' : item.to)}`, paise: item.paise, strong: item.own }));
  const largest = expenses.slice(0, SHOWN).map(item => ({ title: short(item.name), paise: item.paise, strong: true,
    detail: `${short(item.payer)} paid on ${date(item.date, { day: 'numeric', month: 'short' })}` }));
  const footer = 'Balances are as of today and the month covers expenses dated in it. FinPal sends this once a month while the group has something to settle.';
  return {
    subject: `“${group}” in ${date(`${month}-01`, { month: 'long' })}: ${amount ? `${label.toLowerCase()} ${amount}` : onHold ? 'balance on hold' : 'monthly summary'}`,
    // Mail apps show their own unsubscribe button for this address.
    list: { unsubscribe: { url: stop, comment: 'Stop this group’s summary' } },
    html: layout({
      title: group,
      preview: `${label}${amount ? ` ${amount}` : ''}. ${spent}`,
      body: [
        paragraph(`Hi ${escapeHtml(name)}, here is your group summary for ${period}.`),
        `<div style="margin:0 0 20px;padding:20px;border-radius:16px;background:#1c443c;background-image:linear-gradient(125deg,#12312e,#23564b 65%,#467766);">
  <div style="font-size:${amount ? 14 : 24}px;color:#d1eadf;">${label}</div>
  ${amount ? `<div style="margin:4px 0 0;font-size:34px;line-height:1.2;font-weight:600;letter-spacing:-1.4px;color:#f3fff7;">${amount}</div>` : ''}
</div>`,
        paragraph(hold || spent),
        hold ? note(spent) : '',
        section('Who pays whom', owed, more(payments, payments.length - SHOWN === 1 ? 'payment' : 'payments')),
        section(`Largest expenses in ${date(`${month}-01`, { month: 'long' })}`, largest, more(expenses, expenses.length - SHOWN === 1 ? 'expense' : 'expenses')),
        button('Open group', url),
      ].join('\n'),
      footer: `${footer}<br />Don’t want this? <a class="fp-mint" href="${escapeHtml(stop)}" style="color:#076647;">Unsubscribe from this group’s summary</a>.`,
    }),
    text: [
      `Hi ${name},`,
      `${group}, ${period}. ${label}${amount ? ` ${amount}` : ''}.`,
      hold, spent,
      owed.length && ['Who pays whom', ...owed.map(item => `${item.title}: ${money(item.paise)}`)].join('\n'),
      largest.length && ['Largest expenses', ...largest.map(item => `${item.title}: ${money(item.paise)} (${item.detail})`)].join('\n'),
      `Open the group: ${url}`,
      footer,
      `Unsubscribe from this group’s summary: ${stop}`,
    ].filter(Boolean).join('\n\n'),
  };
};

module.exports = groupSummaryEmail;
