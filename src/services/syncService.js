const db = require('../config/database');
const youtube = require('./youtubeService');

class SyncService {
  async syncChannel(channel, maxVideos = 10) {
    let videosFound = 0;
    let videosSynced = 0;

    try {
      console.log(`[SYNC] Starting sync for channel: ${channel.name} (${channel.youtube_channel_id})`);

      const videoItems = await youtube.getChannelUploads(
        channel.youtube_channel_id,
        maxVideos
      );

      videosFound = videoItems.length;

      if (videoItems.length === 0) {
        console.log(`[SYNC] No videos found for channel: ${channel.name}`);
        await this._logSync(channel.id, 0, 0, 'success', null);
        return { success: true, found: 0, synced: 0 };
      }

      for (const video of videoItems) {
        await this._processVideo(video, channel.id);
        videosSynced++;
      }

      console.log(`[SYNC] Synced ${videosSynced} videos for channel: ${channel.name}`);
      await this._logSync(channel.id, videosFound, videosSynced, 'success', null);

      return { success: true, found: videosFound, synced: videosSynced };

    } catch (error) {
      const errorMessage = error.message;
      console.error(`[SYNC] Error syncing channel ${channel.name}:`, errorMessage);

      await this._logSync(channel.id, videosFound, videosSynced, 'error', errorMessage);

      return { success: false, error: errorMessage, found: videosFound, synced: videosSynced };
    }
  }

  async _processVideo(video, channelId) {
    const videoId = video.id;
    const durationSeconds = video.duration || 0;
    const type = durationSeconds <= 60 ? 'short' : 'video';

    await db('videos')
      .insert({
        channel_id: channelId,
        youtube_video_id: videoId,
        title: video.title || 'Untitled',
        thumbnail_url: video.thumbnail || '',
        duration_seconds: durationSeconds,
        type: type,
        view_count: video.viewCount || 0,
        like_count: video.likeCount || 0,
        comment_count: video.commentCount || 0,
        description: video.description || '',
        published_at: video.publishedAt || new Date(),
        is_live: video.isLive || false,
        is_upcoming: video.isUpcoming || false,
        last_synced_at: new Date()
      })
      .onConflict('youtube_video_id')
      .merge({
        title: video.title || 'Untitled',
        thumbnail_url: video.thumbnail || '',
        duration_seconds: durationSeconds,
        type: type,
        view_count: video.viewCount || 0,
        like_count: video.likeCount || 0,
        comment_count: video.commentCount || 0,
        description: video.description || '',
        is_live: video.isLive || false,
        is_upcoming: video.isUpcoming || false,
        last_synced_at: new Date()
      });
  }

  async _logSync(channelId, videosFound, videosSynced, status, errorMessage = null) {
    await db('sync_logs').insert({
      channel_id: channelId,
      videos_found: videosFound,
      videos_synced: videosSynced,
      status: status,
      error_message: errorMessage,
      synced_at: new Date()
    });
  }

  async syncAllChannels(maxVideos = 10) {
    const channels = await db('channels')
      .where('status', 'approved')
      .select('*');

    if (channels.length === 0) {
      console.log('[SYNC] No approved channels found');
      return [];
    }

    console.log(`[SYNC] Starting sync for ${channels.length} channels`);
    const results = [];

    for (let i = 0; i < channels.length; i++) {
      const channel = channels[i];

      if (i > 0) {
        const delay = 1000 + Math.random() * 2000;
        await new Promise(resolve => setTimeout(resolve, delay));
      }

      const result = await this.syncChannel(channel, maxVideos);
      results.push({
        channelId: channel.id,
        channelName: channel.name,
        ...result
      });
    }

    const successCount = results.filter(r => r.success).length;
    const errorCount = results.filter(r => !r.success).length;
    const totalSynced = results.reduce((sum, r) => sum + (r.synced || 0), 0);

    console.log(`[SYNC] Summary: ${successCount} succeeded, ${errorCount} failed, ${totalSynced} videos synced`);

    return results;
  }
}

module.exports = new SyncService();
