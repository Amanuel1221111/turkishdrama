# Base image: Node.js 20 on a small Debian Linux
FROM node:20-slim

# ffmpeg is used by yt-dlp for some video/audio operations
RUN apt-get update && \
    apt-get install -y --no-install-recommends ffmpeg curl ca-certificates && \
    rm -rf /var/lib/apt/lists/*

# Install yt-dlp as a standalone binary (this version bundles everything it
# needs, so it does not depend on Python being installed separately, and it
# always ends up at a known, fixed location: /usr/local/bin/yt-dlp)
RUN curl -L https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_linux \
    -o /usr/local/bin/yt-dlp && \
    chmod a+rx /usr/local/bin/yt-dlp && \
    /usr/local/bin/yt-dlp --version

WORKDIR /app

# Install Node dependencies first (this layer gets cached, so future
# deploys that only change your code are much faster to build)
COPY package*.json ./
RUN npm install --omit=dev

# Copy the rest of the project
COPY . .

ENV YTDLP_BINARY_PATH=/usr/local/bin/yt-dlp
ENV NODE_ENV=production

EXPOSE 3000

CMD ["node", "src/app.js"]
