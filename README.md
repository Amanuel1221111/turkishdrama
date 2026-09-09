# Turkish Drama Curation App - Backend

Node.js backend that curates YouTube content from Turkish drama channels, using yt-dlp
instead of the official YouTube API (no API key, no quota limits).

## Two ways to run this

### Option A: On your own PC (for testing only - stops working when your PC is off)
See "Local setup" below.

### Option B: In the cloud with Render (recommended - always on, works for anyone)
See "Deploy to Render" below. This is a free, always-reachable version of the same backend.

---

## Deploy to Render (recommended)

This project includes a `Dockerfile` and `render.yaml` that set almost everything up
automatically - you don't need to install yt-dlp, PostgreSQL, or Node.js yourself.

1. Create a free account at https://render.com (no credit card needed for the free tier)
2. Create a free account at https://github.com if you don't have one
3. On GitHub, create a new repository (e.g. "turkish-drama-backend") and upload every file
   in this folder to it (GitHub's website lets you drag-and-drop files in the browser -
   no command line needed)
4. In Render, click "New +" -> "Blueprint", and connect the GitHub repository you just made
5. Render reads the `render.yaml` file automatically and sets up both the web service and
   a free PostgreSQL database, wiring them together for you
6. Click "Apply" / "Deploy" - the first build takes several minutes because it's installing
   yt-dlp and Python inside the container
7. When it finishes, Render gives you a public web address like
   `https://turkish-drama-backend-xxxx.onrender.com` - that's your permanent backend URL
8. Database tables are created automatically the first time the service starts - no manual
   migration step needed

**Two things to know about the free tier:**
- The service "sleeps" after 15 minutes with no visitors, and takes ~30-60 seconds to wake
  up on the next request. Fine for personal use.
- The free database is deleted after 30 days unless you upgrade to a paid plan (a few
  dollars a month) or recreate it. You'll get a warning before it happens.

### Adding channels once deployed

```bash
curl -X POST https://your-render-url.onrender.com/admin/channels \
  -H "Content-Type: application/json" \
  -d '{"youtubeChannelUrlOrId": "https://www.youtube.com/@KanalD"}'
```

---

## Local setup (for testing on your own PC)

### Prerequisites
- Node.js (v16+)
- PostgreSQL (v12+)
- yt-dlp installed ([Get it here](https://github.com/yt-dlp/yt-dlp))

### 1. Install dependencies
```bash
npm install
```

### 2. Environment setup
```bash
cp .env.example .env
```
Edit `.env` with your local database details.

### 3. Create the database
```bash
createdb turkish_drama_db
```

### 4. Start the server
```bash
npm run dev
```
Database tables are created automatically on startup - no separate migrate step needed.

---

## API Endpoints

### Public (used by the Android app)

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/feed?page=1&limit=20` | Paginated video feed |
| GET | `/api/shorts?page=1&limit=20` | Paginated shorts feed |
| GET | `/api/live` | Currently live streams |
| GET | `/api/channels` | List of approved channels |
| GET | `/api/channels/:id` | Channel details with videos |
| GET | `/api/search?q=query&type=video` | Search videos |

### Admin

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/admin/channels` | Add a YouTube channel |
| PATCH | `/admin/channels/:id` | Update channel status |
| GET | `/admin/channels` | List channels with sync status |
| GET | `/admin/status` | System status & stats |

**TODO:** Add authentication to admin routes before sharing this publicly - right now
anyone who finds your backend URL could add or remove channels.

## License

MIT
