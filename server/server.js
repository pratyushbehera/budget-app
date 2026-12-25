require("dotenv").config();
const express = require("express");
const cors = require("cors");
const compression = require("compression");
const connectDB = require("./config/db");

const authRoutes = require("./routes/authRoutes");
const transactionRoutes = require("./routes/transactionRoutes");
const planRoutes = require("./routes/planRoutes");
const insightRoutes = require("./routes/insightRoutes");
const categoryRoutes = require("./routes/categoryRoutes");
const dashboardRoutes = require("./routes/dashboardRoutes");
const aiRoutes = require("./routes/aiRoutes");
const groupRoutes = require("./routes/groupRoutes");
const recurringRoutes = require("./routes/recurringRoutes");
const notificationRoutes = require("./routes/notificationRoutes");

const app = express();
const PORT = process.env.PORT || 5001;

app.use(cors({ origin: process.env.FRONTEND_URL }));
app.use(express.json());
app.use(compression());

app.get("/", (req, res) => res.send({ status: "Budget App API running" }));

// Feature routes
app.use('/api/v1/imports', require('./routes/importRoutes'));
app.use('/api/v1/accounts', require('./routes/accountRoutes'));
app.use("/api/auth", authRoutes);
app.use("/api/transactions", transactionRoutes);
app.use("/api/plans", planRoutes);
app.use("/api/v1/plans", require("./routes/rolloverRoutes"));
app.use("/api/insights", insightRoutes);
app.use("/api/categories", categoryRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/ai", aiRoutes);
app.use("/api/groups", groupRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api", recurringRoutes);

(async () => {
  await connectDB();
  // Enforce account uniqueness and retry protection before accepting writes.
  await Promise.all([require('./models/Account').init(), require('./models/Transfer').init()]);
  app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
})();
