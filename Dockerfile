FROM node:24-bookworm-slim
WORKDIR /app
ENV PLAYWRIGHT_BROWSERS_PATH=/opt/browsers PATH="/opt/yt/bin:${PATH}" NODE_ENV=production
COPY package*.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund \
 && apt-get update && apt-get install -y --no-install-recommends ca-certificates python3-venv ffmpeg \
 && python3 -m venv /opt/yt && /opt/yt/bin/pip install --no-cache-dir yt-dlp==2026.12.12 \
 && ./node_modules/.bin/playwright-core install --with-deps chromium --only-shell \
 && chmod -R a+rX /opt/browsers \
 && install -d -m 0750 -o node -g node /data
COPY platforms.js media.js server.js resolver.js library.js core.js app.js index.html style.css LICENSE ./
USER node
EXPOSE 8920
CMD ["node","server.js"]
