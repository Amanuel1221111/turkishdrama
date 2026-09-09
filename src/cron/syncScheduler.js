const cron = require('node-cron');
const syncService = require('../services/syncService');

class SyncScheduler {
  constructor() {
    this.isRunning = false;
  }

  start() {
    cron.schedule('*/15 * * * *', async () => {
      await this.runSync();
    });

    console.log('[SCHEDULER] Sync scheduler started (every 15 minutes)');

    setTimeout(() => this.runSync(), 5000);
  }

  async runSync() {
    if (this.isRunning) {
      console.log('[SCHEDULER] Sync already in progress, skipping...');
      return;
    }

    this.isRunning = true;
    console.log('[SCHEDULER] Starting scheduled sync...');

    try {
      const results = await syncService.syncAllChannels(10);

      const successCount = results.filter(r => r.success).length;
      const errorCount = results.filter(r => !r.success).length;
      const totalSynced = results.reduce((sum, r) => sum + (r.synced || 0), 0);

      console.log(`[SCHEDULER] Sync completed: ${successCount} succeeded, ${errorCount} failed`);
      console.log(`[SCHEDULER] Total videos synced: ${totalSynced}`);

      if (errorCount > 0) {
        console.warn('[SCHEDULER] Failed channels:',
          results.filter(r => !r.success).map(r => `${r.channelName}: ${r.error}`)
        );
      }

    } catch (error) {
      console.error('[SCHEDULER] Sync failed:', error);
    } finally {
      this.isRunning = false;
    }
  }

  async triggerSync() {
    console.log('[SCHEDULER] Manual sync triggered');
    await this.runSync();
  }

  getStatus() {
    return { isRunning: this.isRunning };
  }
}

module.exports = new SyncScheduler();
