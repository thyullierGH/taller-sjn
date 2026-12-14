FROM node:24-bookworm-slim AS frontend
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM node:24-bookworm-slim
ENV NODE_ENV=production HOST=0.0.0.0
WORKDIR /app/backend
COPY backend/package*.json ./
RUN npm ci --omit=dev
COPY backend/*.js ./
COPY base-de-datos/schema.sql /app/base-de-datos/schema.sql
COPY --from=frontend /app/frontend/dist /app/frontend/dist
USER node
CMD ["node", "backend.js"]
