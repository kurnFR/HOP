#!/usr/bin/env sh
# Daily PostgreSQL backup (run from apps/professional via cron):  0 2 * * * /path/to/scripts/backup.sh
set -eu
cd "$(dirname "$0")/.."
mkdir -p backups
docker compose exec -T db pg_dump -U sbs -d sbs --format=custom > "backups/sbs-$(date +%Y%m%d-%H%M).dump"
find backups -name 'sbs-*.dump' -mtime +30 -delete
