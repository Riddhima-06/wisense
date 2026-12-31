# Unified full-stack production Dockerfile for cloud deployment
# Works seamlessly on Render, Railway, Hugging Face Spaces, Fly.io, and Cloud Run.

# Stage 1: Build React + TypeScript frontend
FROM node:22-alpine AS frontend-builder
WORKDIR /build/frontend

COPY frontend/package.json frontend/package-lock.json* ./
RUN npm ci || npm install

COPY frontend/ ./
ENV VITE_API_BASE_URL=""
ENV VITE_WS_BASE_URL=""
ENV VITE_GITHUB_URL="https://github.com/Riddhima-06/wisense"
RUN npm run build

# Stage 2: Python 3.11 + FastAPI + ML Engine (CPU-only PyTorch) + Built SPA
FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONPATH=/app:/app/backend \
    PORT=8000 \
    APP_ENV=production \
    STORAGE_DIR=/app/storage

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    curl \
    libpq-dev \
    && rm -rf /var/lib/apt/lists/*

COPY backend/requirements.txt /app/backend/requirements.txt
RUN pip install --no-cache-dir --extra-index-url https://download.pytorch.org/whl/cpu \
    torch==2.6.0+cpu \
    && grep -v '^torch==' /app/backend/requirements.txt > /tmp/req_no_torch.txt \
    && pip install --no-cache-dir -r /tmp/req_no_torch.txt \
    && rm -f /tmp/req_no_torch.txt

COPY ml /app/ml
COPY backend /app/backend
COPY --from=frontend-builder /build/frontend/dist /app/frontend/dist

RUN mkdir -p /app/storage/datasets /app/storage/models /app/storage/reports /app/storage/samples \
    && chmod -R 777 /app/storage

WORKDIR /app/backend

EXPOSE 8000

HEALTHCHECK --interval=20s --timeout=5s --start-period=25s --retries=3 \
  CMD sh -c 'curl -fsS http://127.0.0.1:${PORT:-8000}/api/health || exit 1'

CMD ["sh", "-c", "alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
