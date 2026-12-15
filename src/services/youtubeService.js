const { execFile } = require('child_process');

const BIN = process.env.YTDLP_BINARY_PATH || 'yt-dlp';
const DEFAULT_TIMEOUT = parseInt(process.env.YTDLP_TIMEOUT) || 120000;

// Runs yt-dlp directly and returns its JSON output as an object.
// If yt-dlp fails, the REAL error text from yt-dlp is passed on, so it shows up in the sync log.
function runYtDlp(args, timeout = DEFAULT_TIMEOUT) {
  return new Promise((resolve, reject) => {
    execFile(
      BIN,
      ['-J', '--no-warnings', '--ignore-errors', ...args],
      { timeout, maxBuffer: 100 * 1024 * 1024 },
      (error, stdout, stderr) => {
        let parsed = null;
        if (stdout && stdout.trim()) {
          try { parsed = JSON.parse(stdout); } catch (e) { parsed = null; }
        }
        if (parsed) return resolve(parsed);

        const lines = (stderr || '').toString().split('\n').map(l => l.trim()).filter(Boolean);
        const errLine = lines.reverse().find(l => l.startsWith('ERROR')) || lines[0];
        const msg = errLine || (error && error.message) || 'yt-dlp returned nothing';
        reject(new Error(msg.toString().slice(0, 300)));
      }
    );
  });
}

function toDate(uploadDate) {
  if (!uploadDate || uploadDate.length !== 8) return null;
  return new Date(`${uploadDate.slice(0, 4)}-${uploadDate.slice(4, 6)}-${uploadDate.slice(6, 8)}`);
}

// "tab" is where the video was found: videos / shorts / streams.
// The quick listing does not include upload dates, so newest-first order is kept
// by giving each video a date a minute older than the one before it.
function mapVideo(v, channelId, tab, index) {
  const realDate = toDate(v.upload_date);
  return {
    id: v.id,
    title: v.title || 'Untitled',
    description: v.description || '',
    thumbnail: `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`,
    duration: v.duration || 0,
    viewCount: v.view_count || 0,
    likeCount: v.like_count || 0,
    commentCount: v.comment_count || 0,
    publishedAt: realDate || new Date(Date.now() - index * 60 * 1000),
    isLive: v.live_status === 'is_live',
    isUpcoming: v.live_status === 'is_upcoming',
    isShort: tab === 'shorts',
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
  // Uses the quick "flat" listing (the same kind of request that already works when adding
  // a channel) instead of opening every single video, which YouTube blocks on cloud servers.
  async getChannelUploads(channelId, maxResults = 10) {
    const base = `https://www.youtube.com/channel/${channelId}`;
    const all = [];
    const errors = [];
    let tabsWorked = 0;

    for (const tab of ['videos', 'shorts', 'streams']) {
      try {
        const info = await runYtDlp(['--flat-playlist', '--playlist-end', String(maxResults), `${base}/${tab}`], 90000);
        tabsWorked++;
        (info.entries || []).forEach((entry, index) => {
          if (entry && entry.id) all.push(mapVideo(entry, channelId, tab, index));
        });
      } catch (error) {
        errors.push(`${tab}: ${error.message}`);
        console.error(`[YT] ${tab} tab failed for ${channelId}: ${error.message}`);
      }
    }

    if (tabsWorked === 0) {
      throw new Error(`Failed to fetch channel uploads - ${errors[0] || 'unknown error'}`);
    }

    const seen = new Set();
    return all.filter(v => (seen.has(v.id) ? false : seen.add(v.id)));
  }

  async getVideoDetails(videoId) {
    const info = await runYtDlp([`https://www.youtube.com/watch?v=${videoId}`], 60000);
    return mapVideo(info, info.channel_id || '', 'videos', 0);
  }
}

module.exports = new YouTubeService();
