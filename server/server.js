require('dotenv').config();
const express = require('express');
const cors = require('cors');
const compression = require('compression');
const connectDB = require('./config/db');

const authRoutes = require('./routes/authRoutes');
const transactionRoutes = require('./routes/transactionRoutes');
const planRoutes = require('./routes/planRoutes');
const insightRoutes = require('./routes/insightRoutes');
const categoryRoutes = require('./routes/categoryRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const aiRoutes = require('./routes/aiRoutes');
const groupRoutes = require('./routes/groupRoutes');
const recurringRoutes = require('./routes/recurringRoutes');
const notificationRoutes = require('./routes/notificationRoutes');

const app = express();
const PORT = process.env.PORT || 5001;

app.use(cors({ origin: process.env.FRONTEND_URL }));
// A long statement needs more room than other requests.
app.use('/api/v1/imports', express.json({ limit: '1mb' }));
app.use(express.json());
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});
app.use(compression());

app.get('/', (req, res) => res.send({ status: 'Budget App API running' }));

let initialization;
function ready() {
  if (!initialization) {
    initialization = connectDB().then(() => Promise.all([
      require('./models/Budget').Transaction.init(),
      require('./models/Account').init(),
      require('./models/DeveloperKey').init(),
      require('./models/Transfer').init(),
      require('./models/RepaymentPosting').init(),
      require('./models/HistoryBatch').init(),
      require('./models/Recurring').RecurringInstance.init(),
      require('./models/PushSubscription').init(),
      require('./models/RemovedReminder').init(),
    ])).catch(error => {
      initialization = null;
      throw error;
    });
  }
  return initialization;
}

app.use('/api', async (req, res, next) => {
  await ready();
  next();
});

// Feature routes
app.use('/api/v1/imports', require('./routes/importRoutes'));
app.use('/api/v1/accounts', require('./routes/accountRoutes'));
app.use('/api/v1/goals', require('./routes/goalRoutes'));
app.all('/api/mcp', require('./middleware/authMiddleware'), require('./mcp'));
app.use('/api/auth', authRoutes);
app.use('/api/transactions', transactionRoutes);
app.use('/api/plans', planRoutes);
app.use('/api/v1/plans', require('./routes/rolloverRoutes'));
app.use('/api/insights', insightRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/groups', groupRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/v1/push', require('./routes/pushRoutes'));
app.get('/api/cron/recurring', require('./api/cron/recurring'));
app.use('/api', recurringRoutes);

app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  require('./utils/reportError')('Request failed', err);
  res.status(err.status === 400 ? 400 : 500).json({ message: 'Request failed' });
});

module.exports = app;

if (require.main === module) {
  ready().then(() => {
    app.listen(PORT, () => process.stdout.write(`Server running on port ${PORT}\n`));
  }).catch(error => {
    require('./utils/reportError')('Database startup', error);
    process.exit(1);
  });
}
