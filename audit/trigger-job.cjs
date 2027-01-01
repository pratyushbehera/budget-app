// GitHub runners provide Node. No package install or secret interpolation in shell.
const routes = {
  recurring: '/api/recurring-cron-run',
  daily: '/api/notifications/cron/daily-reminder',
  weekly: '/api/notifications/cron/weekly-insight',
  monthly: '/api/notifications/cron/group-summary',
};

async function trigger(job, env, send = fetch) {
  if (!Object.hasOwn(routes,job)) throw Error('Unknown scheduled job');
  if (!env.CRON_SECRET?.trim() || !env.BACKEND_URL) throw Error('Set BACKEND_URL and CRON_SECRET');
  let url;
  try { url = new URL(env.BACKEND_URL); } catch { throw Error('Invalid BACKEND_URL'); }
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash ||
      !/^\/(api\/?)?$/.test(url.pathname)) throw Error('Use the HTTPS backend origin as BACKEND_URL');
  let response;
  try {
    response = await send(url.origin + routes[job], {
      method:'POST', redirect:'manual', signal:AbortSignal.timeout(90000),
      headers:{'x-cron-secret':env.CRON_SECRET, 'Accept':'application/json'},
    });
  } catch { throw Error('Backend unreachable or timed out'); }
  if (response.status !== 200) throw Error('Cron request returned HTTP '+response.status);
  const result = await response.json().catch(()=>null);
  if (result?.ok !== true || result.job !== job) throw Error('Backend did not confirm the requested job');
  return result;
}

module.exports = trigger;
if (require.main === module) {
  trigger(process.argv[2],process.env).then(result=>{
    console.log('Job completed',result.job);
    for(const key of ['created','advanced','backlog','reminders','insights','groups','emails','emailFailures']) {
      if(Number.isSafeInteger(result[key])) console.log(key,result[key]);
    }
    if(result.emailFailures) {
      console.error('::error::Some emails were not sent. Check the Brevo SMTP key, then run this job again. Only the missing emails are sent.');
      process.exitCode=1;
    }
    if(result.backlog) console.warn('::warning::Backlog remains. Review before running another catch-up batch.');
  }).catch(error=>{ console.error(error.message); process.exitCode=1; });
}
