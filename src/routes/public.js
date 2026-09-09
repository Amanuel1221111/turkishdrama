const express = require('express');
const router = express.Router();
const db = require('../config/database');

router.get('/feed', async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = Math.min(parseInt(req.query.limit) || 20, 50);
    const offset = (page - 1) * limit;

    const videos = await db('videos')
      .join('channels', 'videos.channel_id', 'channels.id')
      .where('videos.type', 'video')
      .where('channels.status', 'approved')
      .orderBy('videos.published_at', 'desc')
      .limit(limit)
      .offset(offset)
      .select('videos.*', 'channels.name as channel_name', 'channels.avatar_url as channel_avatar', 'channels.handle');

    const total = await db('videos')
      .join('channels', 'videos.channel_id', 'channels.id')
      .where('videos.type', 'video')
      .where('channels.status', 'approved')
      .count('videos.id as count')
      .first();

    res.json({
      data: videos,
      pagination: {
        page, limit,
        total: parseInt(total.count),
        pages: Math.ceil(parseInt(total.count) / limit)
      }
    });

  } catch (error) {
    console.error('Error fetching feed:', error);
    res.status(500).json({ error: 'Failed to fetch feed', details: error.message });
  }
});

router.get('/shorts', async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = Math.min(parseInt(req.query.limit) || 20, 50);
    const offset = (page - 1) * limit;

    const videos = await db('videos')
      .join('channels', 'videos.channel_id', 'channels.id')
      .where('videos.type', 'short')
      .where('channels.status', 'approved')
      .orderBy('videos.published_at', 'desc')
      .limit(limit)
      .offset(offset)
      .select('videos.*', 'channels.name as channel_name', 'channels.avatar_url as channel_avatar', 'channels.handle');

    const total = await db('videos')
      .join('channels', 'videos.channel_id', 'channels.id')
      .where('videos.type', 'short')
      .where('channels.status', 'approved')
      .count('videos.id as count')
      .first();

    res.json({
      data: videos,
      pagination: {
        page, limit,
        total: parseInt(total.count),
        pages: Math.ceil(parseInt(total.count) / limit)
      }
    });

  } catch (error) {
    console.error('Error fetching shorts:', error);
    res.status(500).json({ error: 'Failed to fetch shorts', details: error.message });
  }
});

router.get('/live', async (req, res) => {
  try {
    const liveVideos = await db('videos')
      .join('channels', 'videos.channel_id', 'channels.id')
      .where('videos.is_live', true)
      .where('channels.status', 'approved')
      .orderBy('videos.published_at', 'desc')
      .select('videos.*', 'channels.name as channel_name', 'channels.avatar_url as channel_avatar', 'channels.handle');

    res.json({ data: liveVideos, count: liveVideos.length });

  } catch (error) {
    console.error('Error fetching live videos:', error);
    res.status(500).json({ error: 'Failed to fetch live videos', details: error.message });
  }
});

router.get('/channels', async (req, res) => {
  try {
    const channels = await db('channels')
      .where('status', 'approved')
      .select('id', 'name', 'handle', 'avatar_url', 'description', 'subscriber_count');

    res.json({ data: channels, count: channels.length });

  } catch (error) {
    console.error('Error fetching channels:', error);
    res.status(500).json({ error: 'Failed to fetch channels', details: error.message });
  }
});

router.get('/channels/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const page = parseInt(req.query.page) || 1;
    const limit = Math.min(parseInt(req.query.limit) || 20, 50);
    const offset = (page - 1) * limit;

    const channel = await db('channels')
      .where('id', id)
      .where('status', 'approved')
      .first();

    if (!channel) {
      return res.status(404).json({ error: 'Channel not found' });
    }

    const videos = await db('videos')
      .where('channel_id', id)
      .orderBy('published_at', 'desc')
      .limit(limit)
      .offset(offset);

    const total = await db('videos')
      .where('channel_id', id)
      .count('id as count')
      .first();

    res.json({
      channel: {
        id: channel.id,
        name: channel.name,
        handle: channel.handle,
        avatarUrl: channel.avatar_url,
        bannerUrl: channel.banner_url,
        description: channel.description,
        subscriberCount: channel.subscriber_count
      },
      videos: {
        data: videos,
        pagination: {
          page, limit,
          total: parseInt(total.count),
          pages: Math.ceil(parseInt(total.count) / limit)
        }
      }
    });

  } catch (error) {
    console.error('Error fetching channel details:', error);
    res.status(500).json({ error: 'Failed to fetch channel details', details: error.message });
  }
});

router.get('/search', async (req, res) => {
  try {
    const { q, type } = req.query;
    const page = parseInt(req.query.page) || 1;
    const limit = Math.min(parseInt(req.query.limit) || 20, 50);
    const offset = (page - 1) * limit;

    if (!q || q.length < 2) {
      return res.status(400).json({ error: 'Search query must be at least 2 characters' });
    }

    let query = db('videos')
      .join('channels', 'videos.channel_id', 'channels.id')
      .where('channels.status', 'approved')
      .where('videos.title', 'ilike', `%${q}%`);

    if (type && ['video', 'short'].includes(type)) {
      query = query.where('videos.type', type);
    }

    const videos = await query
      .orderBy('videos.published_at', 'desc')
      .limit(limit)
      .offset(offset)
      .select('videos.*', 'channels.name as channel_name', 'channels.avatar_url as channel_avatar', 'channels.handle');

    let countQuery = db('videos')
      .join('channels', 'videos.channel_id', 'channels.id')
      .where('channels.status', 'approved')
      .where('videos.title', 'ilike', `%${q}%`);

    if (type && ['video', 'short'].includes(type)) {
      countQuery = countQuery.where('videos.type', type);
    }

    const total = await countQuery.count('videos.id as count').first();

    res.json({
      data: videos,
      pagination: {
        page, limit,
        total: parseInt(total.count),
        pages: Math.ceil(parseInt(total.count) / limit)
      },
      query: q,
      type: type || 'all'
    });

  } catch (error) {
    console.error('Error searching videos:', error);
    res.status(500).json({ error: 'Failed to search videos', details: error.message });
  }
});

module.exports = router;
