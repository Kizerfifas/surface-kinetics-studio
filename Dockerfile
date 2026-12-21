# syntax=docker/dockerfile:1

ARG SURFACE_ATOMS_REPO=https://github.com/Kizerfifas/surface-atoms.git
ARG SURFACE_ATOMS_REF=dev

# --- Client (Vite) ---
FROM node:20-bookworm-slim AS client-builder
WORKDIR /src
COPY package.json package-lock.json ./
COPY client/package.json client/package-lock.json ./client/
RUN npm ci && npm ci --prefix client
COPY client ./client
RUN npm run build --prefix client

# --- surface-atoms (Go) ---
FROM golang:1.23-bookworm AS surface-atoms-builder
ARG SURFACE_ATOMS_REPO
ARG SURFACE_ATOMS_REF
WORKDIR /src
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates \
  && rm -rf /var/lib/apt/lists/*
RUN git clone --depth 1 --branch "${SURFACE_ATOMS_REF}" "${SURFACE_ATOMS_REPO}" surface-atoms
WORKDIR /src/surface-atoms
RUN go mod download
RUN CGO_ENABLED=0 go build -o surface-atoms .

# --- Runtime ---
FROM node:20-bookworm-slim AS runtime
ARG SURFACE_ATOMS_REPO
ARG SURFACE_ATOMS_REF
LABEL org.opencontainers.image.source="https://github.com/Kizerfifas/surface-kinetics-studio"

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates curl \
  && rm -rf /var/lib/apt/lists/*

# Go toolchain for `go run` / UI build & test actions
COPY --from=golang:1.23-bookworm /usr/local/go /usr/local/go
ENV PATH="/usr/local/go/bin:${PATH}"

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY server ./server
COPY databases ./databases
COPY data/sweeps/.gitkeep ./data/sweeps/.gitkeep
COPY --from=client-builder /src/client/dist ./client/dist

COPY --from=surface-atoms-builder /src/surface-atoms /usr/share/surface-atoms-seed
RUN chmod +x /usr/share/surface-atoms-seed/surface-atoms

ENV SURFACE_ATOMS_SEED=/usr/share/surface-atoms-seed \
    SURFACE_ATOMS_PATH=/data/surface-atoms \
    PORT=3847 \
    NODE_ENV=production

COPY docker/docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod +x /usr/local/bin/docker-entrypoint.sh

RUN useradd --create-home --uid 10001 --shell /usr/sbin/nologin studio \
  && mkdir -p /data/surface-atoms /app/data \
  && chown -R studio:studio /app /data

USER studio
EXPOSE 3847

HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD curl -fsS "http://127.0.0.1:${PORT}/api/health" || exit 1

ENTRYPOINT ["/usr/local/bin/docker-entrypoint.sh"]
CMD ["node", "server/index.js"]