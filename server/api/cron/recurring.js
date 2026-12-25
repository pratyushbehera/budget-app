const connectDB = require('../../config/db');
const { runRecurringCron } = require('../../jobs/recurringCron');

module.exports = async (req, res) => {
  if (!process.env.CRON_SECRET || req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`)
    return res.status(401).json({ message:'Unauthorized cron' });
  await connectDB();
  await runRecurringCron();
  res.json({ ok:true });
};
