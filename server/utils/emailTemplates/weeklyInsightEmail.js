const { layout, paragraph, note, button, escapeHtml, appUrl } = require('./layout');

const SHOWN = 5;

const money = paise => `₹${(paise / 100).toLocaleString('en-IN', {
  minimumFractionDigits: paise % 100 ? 2 : 0, maximumFractionDigits: 2,
})}`;
const day = date => new Date(`${date}T00:00:00Z`)
  .toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

function comparison({ total, previous }) {
  if (!previous) return 'Nothing was recorded in the 7 days before.';
  if (total === previous) return 'The same as the 7 days before.';
  return `${money(Math.abs(total - previous))} ${total > previous ? 'more' : 'less'} than the 7 days before (${money(previous)}).`;
}

// Long tails are grouped, so the rows always add up to the total.
function topCategories(categories) {
  if (categories.length <= SHOWN) return categories;
  const rest = categories.slice(SHOWN - 1);
  return [...categories.slice(0, SHOWN - 1), {
    name: `${rest.length} other categories`, paise: rest.reduce((sum, category) => sum + category.paise, 0),
  }];
}

const categoryRow = (category, total, last) => {
  const share = Math.round(category.paise / total * 100);
  const width = Math.min(100, Math.max(2, share));
  return `
<tr>
  <td class="fp-line" style="padding:14px 0;${last ? '' : 'border-bottom:1px solid #dae3df;'}">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      <tr>
        <td class="fp-text" style="font-size:14px;font-weight:600;color:#111b18;word-break:break-word;">${escapeHtml(category.name)}</td>
        <td class="fp-text" align="right" style="padding-left:12px;font-size:14px;white-space:nowrap;color:#111b18;">${money(category.paise)}</td>
      </tr>
    </table>
    <div class="fp-track" style="margin:8px 0 6px;height:6px;border-radius:6px;background:#dae3df;font-size:0;line-height:0;">
      <div class="fp-bar" style="width:${width}%;height:6px;border-radius:6px;background:#076647;"></div>
    </div>
    <div class="fp-muted" style="font-size:12px;color:#55635e;">${share < 1 ? 'Under 1' : share}% of the week</div>
  </td>
</tr>`;
};

const weeklyInsightEmail = ({ firstName, start, end, spend }) => {
  const name = firstName || 'there';
  const period = `${day(start)} to ${day(end)}`;
  const categories = topCategories(spend.categories);
  const entries = `${spend.count} ${spend.count === 1 ? 'expense' : 'expenses'}`;
  const largest = `${spend.largest.name}, ${money(spend.largest.paise)} on ${day(spend.largest.date)}`;
  const url = `${appUrl()}/dashboard`;
  const settings = `${appUrl()}/profile`;
  return {
    subject: `Your week in FinPal: ${money(spend.total)} spent`,
    html: layout({
      title: 'Your weekly spending',
      preview: `${period}. ${comparison(spend)}`,
      body: [
        paragraph(`Hi ${escapeHtml(name)}, here is where your money went from ${period}.`),
        `<div style="margin:0 0 20px;padding:20px;border-radius:16px;background:#1c443c;background-image:linear-gradient(125deg,#12312e,#23564b 65%,#467766);">
  <div style="font-size:14px;color:#d1eadf;">Spent in 7 days</div>
  <div style="margin:4px 0 10px;font-size:34px;line-height:1.2;font-weight:600;letter-spacing:-1.4px;color:#f3fff7;">${money(spend.total)}</div>
  <div style="font-size:13px;line-height:1.5;color:#d7f4e8;">${comparison(spend)}</div>
</div>`,
        `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${categories
          .map((category, i) => categoryRow(category, spend.total, i === categories.length - 1)).join('')}</table>`,
        `<div style="height:12px;"></div>${note(`${entries} recorded. The largest was ${escapeHtml(largest)}.`)}`,
        button('Open dashboard', url),
      ].join('\n'),
      footer: `Group expenses count your share only. This is informational only, not financial advice.<br />Don’t want this email? <a class="fp-mint" href="${escapeHtml(settings)}" style="color:#076647;">Turn it off in Settings</a>.`,
    }),
    text: [
      `Hi ${name},`,
      `You spent ${money(spend.total)} from ${period}. ${comparison(spend)}`,
      categories.map(category => `${category.name}: ${money(category.paise)}`).join('\n'),
      `${entries} recorded. The largest was ${largest}.`,
      `Open your dashboard: ${url}`,
      'Group expenses count your share only. This is informational only, not financial advice.',
      `Don’t want this email? Turn it off in Settings: ${settings}`,
    ].join('\n\n'),
  };
};

module.exports = weeklyInsightEmail;
