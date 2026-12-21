#!/usr/bin/env sh
# Use the same Compose project as the running application.
set -eu
umask 077
cd "$(dirname "$0")/.."
mkdir -p backups
tmp=$(mktemp backups/.sbs-XXXXXX)
trap 'rm -f "$tmp"' EXIT
docker compose exec -T db pg_dump -U sbs -d sbs --format=custom > "$tmp"
test -s "$tmp"
docker compose exec -T db pg_restore --list < "$tmp" > /dev/null
mv "$tmp" "backups/sbs-$(date +%Y%m%d-%H%M%S).dump"
find backups -name 'sbs-*.dump' -mtime +30 -delete
