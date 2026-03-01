# ── Stage: Development ──────────────────────────────
FROM node:20-alpine

WORKDIR /app

COPY package*.json ./

RUN npm install

COPY . .

EXPOSE 5173

# --host 0.0.0.0 để Vite lắng nghe từ bên ngoài container
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0"]
