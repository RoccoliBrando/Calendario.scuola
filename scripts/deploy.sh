#!/usr/bin/env bash
# Script di deploy locale: build production + avvio server standalone.
# Uso:  bash scripts/deploy.sh
#
# Per il deploy su un server remoto (VPS, container), vedi il Dockerfile.

set -euo pipefail
cd "$(dirname "$0")/.."

echo "==> 1/4  Generazione client Prisma"
bun run db:generate

echo "==> 2/4  Push dello schema sul database"
bun run db:push

echo "==> 3/4  Build di Next.js (output standalone)"
bun run build

echo "==> 4/4  Avvio del server di produzione sulla porta 3000"
echo "       (DATABASE_URL=$DATABASE_URL)"
exec bun run start
