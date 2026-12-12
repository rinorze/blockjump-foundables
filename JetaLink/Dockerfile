FROM node:22-bookworm AS web
WORKDIR /app
COPY package*.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY src src
COPY build.mjs tsconfig.json ./
RUN npm run build
FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt && useradd -m presenter && mkdir /data && chown presenter /data
COPY app.py registry_client.py ./
COPY migrations migrations
COPY --from=web /app/dist dist
ENV DB_PATH=/data/jetalink.sqlite REGISTRY_MODE=demo
USER presenter
CMD ["sh","-c","exec python -m uvicorn app:app --host 0.0.0.0 --port ${PORT:-8126}"]
