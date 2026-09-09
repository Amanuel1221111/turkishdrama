const { YtDlp } = require('ytdlp-nodejs');

class YouTubeService {
  constructor() {
    this.ytdlp = new YtDlp({
      binaryPath: process.env.YTDLP_BINARY_PATH || 'yt-dlp',
      timeout: parseInt(process.env.YTDLP_TIMEOUT) || 30000
    });
  }

  async resolveChannelId(input) {
    if (input.match(/^UC[\w-]{22}$/)) {
      return input;
    }

    const patterns = [
      /youtube\.com\/@([^\/?]+)/,
      /youtube\.com\/channel\/([^\/?]+)/,
      /youtube\.com\/c\/([^\/?]+)/,
      /youtu\.be\/([^\/?]+)/
    ];

    let url = input;
    for (const pattern of patterns) {
      const match = input.match(pattern);
      if (match) {
        if (match[1].match(/^UC[\w-]{22}$/)) {
          return match[1];
        }
        break;
      }
    }

    try {
      const info = await this.ytdlp.getInfoAsync(url);
      if (info.channel_id) {
        return info.channel_id;
      }
    } catch (error) {
      console.error('Error resolving channel:', error.message);
    }

    throw new Error(`Could not resolve channel from input: ${input}`);
  }

  async getChannelDetails(input) {
    let url = input;

    if (input.match(/^UC[\w-]{22}$/)) {
      url = `https://www.youtube.com/channel/${input}`;
    }

    try {
      const info = await this.ytdlp.getInfoAsync(url);

      return {
        id: info.channel_id || input,
        name: info.channel || info.uploader || 'Unknown',
        handle: info.channel_follower_count ? `@${info.channel}` : null,
        avatarUrl: info.thumbnails?.find(t => t.height >= 88)?.url ||
                   info.thumbnails?.[0]?.url || '',
        bannerUrl: info.banner_url || '',
        description: info.description || '',
        subscriberCount: info.channel_follower_count || 0
      };
    } catch (error) {
      console.error('Error getting channel details:', error.message);
      throw new Error(`Failed to get channel details: ${error.message}`);
    }
  }

  async getChannelUploads(channelId, maxResults = 10) {
    const url = `https://www.youtube.com/channel/${channelId}/videos`;

    try {
      const info = await this.ytdlp.getInfoAsync(url);

      let videos = [];

      if (info.entries) {
        videos = info.entries.slice(0, maxResults);
      } else if (info.id && info.channel_id) {
        videos = [info];
      }

      return videos.map(video => ({
        id: video.id || video.video_id,
        title: video.title || 'Untitled',
        description: video.description || '',
        thumbnail: video.thumbnail || video.thumbnails?.[0]?.url || '',
        duration: video.duration || 0,
        viewCount: video.view_count || 0,
        likeCount: video.like_count || 0,
        commentCount: video.comment_count || 0,
        publishedAt: video.upload_date ? new Date(
          video.upload_date.slice(0, 4) + '-' +
          video.upload_date.slice(4, 6) + '-' +
          video.upload_date.slice(6, 8)
        ) : new Date(),
        isLive: video.live_status === 'is_live',
        isUpcoming: video.live_status === 'is_upcoming',
        channelId: video.channel_id || channelId
      }));
    } catch (error) {
      console.error('Error fetching channel uploads:', error.message);
      throw new Error(`Failed to fetch channel uploads: ${error.message}`);
    }
  }

  async getVideoDetails(videoId) {
    const url = `https://www.youtube.com/watch?v=${videoId}`;

    try {
      const info = await this.ytdlp.getInfoAsync(url);

      return {
        id: info.id || videoId,
        title: info.title || 'Untitled',
        description: info.description || '',
        thumbnail: info.thumbnail || info.thumbnails?.[0]?.url || '',
        duration: info.duration || 0,
        viewCount: info.view_count || 0,
        likeCount: info.like_count || 0,
        commentCount: info.comment_count || 0,
        publishedAt: info.upload_date ? new Date(
          info.upload_date.slice(0, 4) + '-' +
          info.upload_date.slice(4, 6) + '-' +
          info.upload_date.slice(6, 8)
        ) : new Date(),
        isLive: info.live_status === 'is_live',
        isUpcoming: info.live_status === 'is_upcoming',
        channelId: info.channel_id || ''
      };
    } catch (error) {
      console.error('Error fetching video details:', error.message);
      throw new Error(`Failed to fetch video details: ${error.message}`);
    }
  }

  async getVideoDetailsBatch(videoIds) {
    if (!videoIds || videoIds.length === 0) return [];

    const results = [];
    for (const videoId of videoIds) {
      try {
        const details = await this.getVideoDetails(videoId);
        results.push(details);
      } catch (error) {
        console.error(`Error fetching video ${videoId}:`, error.message);
      }
    }
    return results;
  }
}

module.exports = new YouTubeService();
