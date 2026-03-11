# ── Stage: Development ──────────────────────────────
FROM node:20-alpine

WORKDIR /app

# Copy package files trước để tận dụng Docker layer cache
COPY package*.json ./

# Cài tất cả dependencies (bao gồm devDependencies vì cần ts-node-dev)
RUN npm install

# Copy toàn bộ source
COPY . .

# Drop root privileges for runtime container processes
RUN chown -R node:node /app
USER node

EXPOSE 3000

# Dùng ts-node-dev để hot-reload khi dev
CMD ["npm", "run", "dev"]
