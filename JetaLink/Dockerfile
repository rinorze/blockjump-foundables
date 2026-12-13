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
COPY app.py seed.py registry_client.py ./
COPY src/routes.json ./src/routes.json
COPY core core
COPY migrations migrations
COPY --from=web /app/dist dist
RUN ln -s /data/.local /app/.local && mkdir /data/.local && chown presenter /data/.local
ENV APP_ENV=local DB_PATH=/data/reconcile-demo.sqlite REGISTRY_MODE=demo PYTHONDONTWRITEBYTECODE=1
USER presenter
CMD ["sh","-c","python seed.py && exec python -m uvicorn app:app --host 0.0.0.0 --port ${PORT:-8126}"]
