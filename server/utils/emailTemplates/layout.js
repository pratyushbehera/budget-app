// Shared frame for every FinPal email. Colours match the app's light and dark themes in finance.css.
const FONT = 'Geom,Inter,-apple-system,BlinkMacSystemFont,\'Segoe UI\',Roboto,Helvetica,Arial,sans-serif';
const LIVE_APP = 'https://budget-app-sigma-taupe.vercel.app';

const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => `&#${char.charCodeAt(0)};`);

// Mail apps can only load images from a public HTTPS address.
const appUrl = () => (/^https:/.test(process.env.FRONTEND_URL || '') ? process.env.FRONTEND_URL : LIVE_APP).replace(/\/+$/, '');

const paragraph = html => `<p class="fp-text" style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#111b18;">${html}</p>`;
const note = html => `<p class="fp-muted" style="margin:0 0 12px;font-size:13px;line-height:1.6;color:#55635e;">${html}</p>`;
const button = (label, url) => `
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0;">
  <tr>
    <td bgcolor="#92e8bb" style="border-radius:14px;background:#92e8bb;">
      <a href="${escapeHtml(url)}" style="display:inline-block;padding:14px 26px;font-size:15px;font-weight:600;color:#0e2b20;text-decoration:none;">${escapeHtml(label)}</a>
    </td>
  </tr>
</table>`;

const layout = ({ title, preview, body, footer }) => `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <meta name="color-scheme" content="light dark" />
    <meta name="supported-color-schemes" content="light dark" />
    <title>${escapeHtml(title)}</title>
    <style>
      :root { color-scheme: light dark; }
      @media (prefers-color-scheme: dark) {
        .fp-bg { background:#101313 !important; }
        .fp-card { background:#1c2020 !important; border-color:#303636 !important; }
        .fp-text { color:#f6f7f6 !important; }
        .fp-muted { color:#a8b2af !important; }
        .fp-mint { color:#a1efcd !important; }
        .fp-line { border-color:#303636 !important; }
        .fp-track { background:#303636 !important; }
        .fp-bar { background:#a1efcd !important; }
        .fp-code { background:#101313 !important; border-color:#303636 !important; }
      }
    </style>
  </head>
  <body class="fp-bg" style="margin:0;padding:0;background:#f4f6f4;">
    <div style="display:none;max-height:0;overflow:hidden;">${escapeHtml(preview)}</div>
    <table role="presentation" class="fp-bg" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f6f4;">
      <tr>
        <td align="center" style="padding:32px 16px;font-family:${FONT};">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;">
            <tr>
              <td style="padding:0 4px 20px;">
                <table role="presentation" cellpadding="0" cellspacing="0">
                  <tr>
                    <td><img src="${escapeHtml(appUrl())}/icon-192x192.png" alt="" width="36" height="36" style="display:block;border-radius:10px;" /></td>
                    <td class="fp-text" style="padding-left:10px;font-size:18px;font-weight:600;letter-spacing:-.5px;color:#111b18;">FinPal</td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td class="fp-card" style="padding:28px 24px;background:#ffffff;border:1px solid #dae3df;border-radius:20px;">
                <h1 class="fp-text" style="margin:0 0 16px;font-size:24px;line-height:1.25;font-weight:600;letter-spacing:-.8px;color:#111b18;">${escapeHtml(title)}</h1>
                ${body}
              </td>
            </tr>
            <tr>
              <td class="fp-muted" style="padding:20px 8px 0;font-size:12px;line-height:1.6;color:#55635e;">${footer}</td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>
`;

module.exports = { layout, paragraph, note, button, escapeHtml, appUrl };
