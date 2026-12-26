FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN --mount=type=secret,id=ca NODE_EXTRA_CA_CERTS=/run/secrets/ca npm ci
COPY . .
RUN npm run build && npm prune --offline --omit=dev

FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends python3 python3-venv tesseract-ocr tesseract-ocr-chi-tra libglib2.0-0 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY requirements.txt .
RUN --mount=type=secret,id=ca if [ -f /run/secrets/ca ]; then export PIP_CERT=/run/secrets/ca; fi; python3 -m venv /opt/vision && /opt/vision/bin/pip install --no-cache-dir -r requirements.txt && mkdir /data && chown node:node /data
COPY --chown=node:node --from=build /app/dist ./dist
COPY --chown=node:node --from=build /app/node_modules ./node_modules
COPY --chown=node:node server.js graph.js collaboration.js intelligence.js compact.js events.js room.js room-worker.js vision.py package.json ./
ENV HOST=0.0.0.0 DB=/data/boards.db PYTHON=/opt/vision/bin/python OCR_LANG=chi_tra+eng
USER node
VOLUME ["/data"]
EXPOSE 3000
CMD ["node","server.js"]
