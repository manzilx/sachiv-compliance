#!/bin/sh
set -eu
mkdir -p "${SACHIV_DATA_DIR:-/data}"
# Idempotent: inserts the three demo companies only when the volume is empty.
npm run seed
exec ./node_modules/.bin/next start -H 0.0.0.0 -p "${PORT:-8080}"
