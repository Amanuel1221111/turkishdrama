require('dotenv').config();
const express = require('express');
const cors = require('cors');
const adminRoutes = require('./routes/admin');
const publicRoutes = require('./routes/public');
const syncScheduler = require('./cron/syncScheduler');
const db = require('./config/database');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || 'development'
  });
});

app.use('/admin', adminRoutes);
app.use('/api', publicRoutes);

app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({
    error: 'Internal server error',
    details: process.env.NODE_ENV === 'development' ? err.message : undefined
  });
});

async function startServer() {
  try {
    await db.raw('SELECT 1');
    console.log('[DB] Database connected successfully');

    // Automatically apply any pending database migrations on startup.
    // This means you never have to run "npm run migrate" by hand on the
    // hosting platform - the database structure is created/updated
    // automatically every time the service starts.
    console.log('[DB] Running migrations...');
    await db.migrate.latest();
    console.log('[DB] Migrations up to date');

    syncScheduler.start();

    app.listen(PORT, () => {
      console.log(`[SERVER] Running on port ${PORT}`);
      console.log(`[SERVER] Health check: http://localhost:${PORT}/health`);
    });

  } catch (error) {
    console.error('[SERVER] Failed to start:', error);
    process.exit(1);
  }
}

process.on('SIGTERM', () => {
  console.log('[SERVER] SIGTERM received, shutting down...');
  process.exit(0);
});

process.on('SIGINT', () => {
  console.log('[SERVER] SIGINT received, shutting down...');
  process.exit(0);
});

startServer();

module.exports = app;
