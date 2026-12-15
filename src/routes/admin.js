const express = require('express');
const router = express.Router();
const db = require('../config/database');
const youtube = require('../services/youtubeService');
const syncService = require('../services/syncService');

router.post('/channels', async (req, res) => {
  try {
    const { youtubeChannelUrlOrId } = req.body;

    if (!youtubeChannelUrlOrId) {
      return res.status(400).json({ error: 'youtubeChannelUrlOrId is required' });
    }

    const channelId = await youtube.resolveChannelId(youtubeChannelUrlOrId);
    const channelDetails = await youtube.getChannelDetails(channelId);

    const existing = await db('channels')
      .where('youtube_channel_id', channelId)
      .first();

    if (existing) {
      return res.status(409).json({ error: 'Channel already exists', channel: existing });
    }

    const [newChannel] = await db('channels')
      .insert({
        youtube_channel_id: channelId,
        name: channelDetails.name,
        handle: channelDetails.handle,
        avatar_url: channelDetails.avatarUrl,
        banner_url: channelDetails.bannerUrl,
        description: channelDetails.description,
        subscriber_count: channelDetails.subscriberCount,
        status: 'approved'
      })
      .returning('*');

    // Start fetching this channel's videos right away (in the background),
    // instead of waiting for the 15-minute timer.
    syncService.syncChannel(newChannel).catch(err => console.error('[SYNC] initial sync failed:', err.message));

    res.status(201).json({ message: 'Channel added successfully. Fetching its videos now - give it a few minutes.', channel: newChannel });

  } catch (error) {
    console.error('Error adding channel:', error);
    res.status(500).json({ error: 'Failed to add channel', details: error.message });
  }
});

router.patch('/channels/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { status, subscriberCount } = req.body;
    const changes = {};

    if (status !== undefined) {
      if (!['pending', 'approved', 'removed'].includes(status)) {
        return res.status(400).json({ error: 'status must be pending, approved or removed' });
      }
      changes.status = status;
    }

    if (subscriberCount !== undefined) {
      const count = parseInt(subscriberCount, 10);
      if (!Number.isFinite(count) || count < 0) {
        return res.status(400).json({ error: 'subscriberCount must be a number, 0 or more' });
      }
      changes.subscriber_count = count;
    }

    if (Object.keys(changes).length === 0) {
      return res.status(400).json({ error: 'Send status and/or subscriberCount' });
    }

    const [updated] = await db('channels')
      .where('id', id)
      .update(changes)
      .returning('*');

    if (!updated) {
      return res.status(404).json({ error: 'Channel not found' });
    }

    res.json({ message: 'Channel updated', channel: updated });

  } catch (error) {
    console.error('Error updating channel:', error);
    res.status(500).json({ error: 'Failed to update channel', details: error.message });
  }
});

router.get('/channels', async (req, res) => {
  try {
    const channels = await db('channels').select('*');

    const channelsWithSync = await Promise.all(
      channels.map(async (channel) => {
        const lastSync = await db('sync_logs')
          .where('channel_id', channel.id)
          .orderBy('synced_at', 'desc')
          .first();

        return { ...channel, lastSync: lastSync || null };
      })
    );

    res.json(channelsWithSync);

  } catch (error) {
    console.error('Error listing channels:', error);
    res.status(500).json({ error: 'Failed to list channels', details: error.message });
  }
});

router.get('/status', async (req, res) => {
  try {
    const totalChannels = await db('channels').count('id as count').first();
    const approvedChannels = await db('channels').where('status', 'approved').count('id as count').first();
    const totalVideos = await db('videos').count('id as count').first();
    const liveVideos = await db('videos').where('is_live', true).count('id as count').first();
    const shortsCount = await db('videos').where('type', 'short').count('id as count').first();

    res.json({
      stats: {
        totalChannels: parseInt(totalChannels.count),
        approvedChannels: parseInt(approvedChannels.count),
        totalVideos: parseInt(totalVideos.count),
        liveVideos: parseInt(liveVideos.count),
        shorts: parseInt(shortsCount.count)
      }
    });

  } catch (error) {
    console.error('Error getting status:', error);
    res.status(500).json({ error: 'Failed to get status', details: error.message });
  }
});

// Manually fetch videos for all approved channels right now.
// Open: POST /admin/sync   (runs in the background; check /admin/channels for results)
router.post('/sync', (req, res) => {
  syncService.syncAllChannels(10).catch(err => console.error('[SYNC] manual sync failed:', err.message));
  res.json({ message: 'Sync started. Check /admin/channels in a few minutes.' });
});

module.exports = router;
