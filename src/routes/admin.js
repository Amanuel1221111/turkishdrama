const express = require('express');
const router = express.Router();
const db = require('../config/database');
const youtube = require('../services/youtubeService');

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

    res.status(201).json({ message: 'Channel added successfully', channel: newChannel });

  } catch (error) {
    console.error('Error adding channel:', error);
    res.status(500).json({ error: 'Failed to add channel', details: error.message });
  }
});

router.patch('/channels/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!status || !['pending', 'approved', 'removed'].includes(status)) {
      return res.status(400).json({ error: 'Valid status (pending/approved/removed) is required' });
    }

    const [updated] = await db('channels')
      .where('id', id)
      .update({ status })
      .returning('*');

    if (!updated) {
      return res.status(404).json({ error: 'Channel not found' });
    }

    res.json({ message: 'Channel status updated', channel: updated });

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

module.exports = router;
