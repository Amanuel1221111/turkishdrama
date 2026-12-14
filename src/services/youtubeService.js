const { execFile } = require('child_process');

const BIN = process.env.YTDLP_BINARY_PATH || 'yt-dlp';
const DEFAULT_TIMEOUT = parseInt(process.env.YTDLP_TIMEOUT) || 120000;

// Runs yt-dlp directly and returns its JSON output as an object.
function runYtDlp(args, timeout = DEFAULT_TIMEOUT) {
  return new Promise((resolve, reject) => {
    execFile(
      BIN,
      ['-J', '--no-warnings', '--ignore-errors', ...args],
      { timeout, maxBuffer: 100 * 1024 * 1024 },
      (error, stdout, stderr) => {
        if (stdout && stdout.trim()) {
          try {
            return resolve(JSON.parse(stdout));
          } catch (e) {
            // fall through to error handling
          }
        }
        const msg = (stderr || (error && error.message) || 'yt-dlp failed').toString().trim();
        reject(new Error(msg.slice(0, 300)));
      }
    );
  });
}

function toDate(uploadDate) {
  if (!uploadDate || uploadDate.length !== 8) return new Date();
  return new Date(`${uploadDate.slice(0, 4)}-${uploadDate.slice(4, 6)}-${uploadDate.slice(6, 8)}`);
}

function mapVideo(v, channelId) {
  return {
    id: v.id,
    title: v.title || 'Untitled',
    description: v.description || '',
    thumbnail: v.thumbnail || (v.thumbnails && v.thumbnails.length ? v.thumbnails[v.thumbnails.length - 1].url : '') || `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`,
    duration: v.duration || 0,
    viewCount: v.view_count || 0,
    likeCount: v.like_count || 0,
    commentCount: v.comment_count || 0,
    publishedAt: toDate(v.upload_date),
    isLive: v.live_status === 'is_live',
    isUpcoming: v.live_status === 'is_upcoming',
    channelId: v.channel_id || channelId
  };
}

// Turn whatever the user typed (URL, @handle, or UC... id) into a channel URL.
function toChannelUrl(input) {
  const text = input.trim();
  if (/^UC[\w-]{22}$/.test(text)) return `https://www.youtube.com/channel/${text}`;
  if (text.startsWith('@')) return `https://www.youtube.com/${text}`;
  if (/^https?:\/\//.test(text)) return text.replace(/\/(videos|shorts|streams|featured)\/?$/, '');
  return `https://www.youtube.com/@${text}`;
}

class YouTubeService {
  async _channelInfo(input) {
    const url = toChannelUrl(input);
    return runYtDlp(['--flat-playlist', '--playlist-end', '1', `${url}/videos`], 60000);
  }

  async resolveChannelId(input) {
    if (/^UC[\w-]{22}$/.test(input.trim())) return input.trim();
    const info = await this._channelInfo(input);
    if (info.channel_id) return info.channel_id;
    throw new Error(`Could not resolve channel from input: ${input}`);
  }

  async getChannelDetails(input) {
    const info = await this._channelInfo(input);
    const thumbs = info.thumbnails || [];
    const avatar = thumbs.find(t => (t.id || '').includes('avatar')) || thumbs.find(t => t.width && t.height && t.width === t.height);
    const banner = thumbs.find(t => (t.id || '').includes('banner'));

    return {
      id: info.channel_id || input,
      name: info.channel || info.uploader || info.title || 'Unknown',
      handle: info.uploader_id || null,
      avatarUrl: (avatar && avatar.url) || '',
      bannerUrl: (banner && banner.url) || '',
      description: info.description || '',
      subscriberCount: info.channel_follower_count || 0
    };
  }

  // Gets the newest regular videos, shorts and live streams for a channel.
  async getChannelUploads(channelId, maxResults = 10) {
    const base = `https://www.youtube.com/channel/${channelId}`;
    const all = [];
    let lastError = null;

    for (const tab of ['videos', 'shorts', 'streams']) {
      try {
        const info = await runYtDlp(['--playlist-end', String(maxResults), `${base}/${tab}`]);
        for (const entry of (info.entries || [])) {
          if (entry && entry.id) all.push(mapVideo(entry, channelId));
        }
      } catch (error) {
        lastError = error;
        console.error(`[YT] ${tab} tab failed for ${channelId}: ${error.message}`);
      }
    }

    if (all.length === 0 && lastError) {
      throw new Error(`Failed to fetch channel uploads: ${lastError.message}`);
    }

    const seen = new Set();
    return all.filter(v => (seen.has(v.id) ? false : seen.add(v.id)));
  }

  async getVideoDetails(videoId) {
    const info = await runYtDlp([`https://www.youtube.com/watch?v=${videoId}`], 60000);
    return mapVideo(info, info.channel_id || '');
  }
}

module.exports = new YouTubeService();
