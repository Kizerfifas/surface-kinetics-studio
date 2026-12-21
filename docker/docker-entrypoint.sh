#!/bin/sh
set -eu

SEED_DIR="${SURFACE_ATOMS_SEED:-/usr/share/surface-atoms-seed}"
DATA_DIR="${SURFACE_ATOMS_PATH:-/data/surface-atoms}"

mkdir -p "$DATA_DIR" "$DATA_DIR/configs"

if [ ! -f "$DATA_DIR/config.yaml" ]; then
  echo "[entrypoint] Seeding empty data volume from ${SEED_DIR}"
  cp -a "$SEED_DIR/." "$DATA_DIR/"
else
  echo "[entrypoint] Updating simulator in ${DATA_DIR} (keeping config.yaml, configs/, result *)"
  for item in internal scripts go.mod go.sum surface-atoms; do
    src="${SEED_DIR}/${item}"
    [ -e "$src" ] || continue
    rm -rf "${DATA_DIR}/${item}"
    cp -a "$src" "${DATA_DIR}/${item}"
  done
  for f in "$SEED_DIR"/*.go; do
    [ -f "$f" ] || continue
    cp -a "$f" "$DATA_DIR/"
  done
fi

export SURFACE_ATOMS_PATH="$DATA_DIR"
cd /app
exec "$@"