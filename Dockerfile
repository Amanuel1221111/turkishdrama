# Base image: Node.js 20 on a small Debian Linux
FROM node:20-slim

# yt-dlp needs Python and ffmpeg to work, so install those first
RUN apt-get update && \
    apt-get install -y --no-install-recommends python3 python3-pip ffmpeg curl ca-certificates && \
    rm -rf /var/lib/apt/lists/*

# Install yt-dlp itself (this is the tool that fetches YouTube data)
RUN pip3 install --no-cache-dir --break-system-packages yt-dlp

WORKDIR /app

# Install Node dependencies first (this layer gets cached, so future
# deploys that only change your code are much faster to build)
COPY package*.json ./
RUN npm install --omit=dev

# Copy the rest of the project
COPY . .

ENV YTDLP_BINARY_PATH=yt-dlp
ENV NODE_ENV=production

EXPOSE 3000

CMD ["node", "src/app.js"]
