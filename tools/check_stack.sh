#!/usr/bin/env bash
# Disposable Compose project. Use only tracked files and private test data.
set -euo pipefail
umask 077
root=$(mktemp -d)
git archive HEAD apps/professional apps/web-ui .dockerignore | tar -x -C "$root"
cd "$root/apps/professional"
export COMPOSE_PROJECT_NAME="hopcheck-$(openssl rand -hex 6)"
export COMPOSE_FILE=docker-compose.yml:staging.yml
export DOMAIN=localhost POSTGRES_PASSWORD="$(openssl rand -hex 24)"
cat > .env <<ENV
APP_ENV=production
DOMAIN=$DOMAIN
POSTGRES_PASSWORD=$POSTGRES_PASSWORD
SECRET_KEY=$(openssl rand -hex 32)
BOOTSTRAP_ADMIN_EMAIL=admin@example.invalid
GOOGLE_CLIENT_ID=staging.apps.googleusercontent.com
ALLOW_DEV_LOGIN=true
ENV
cat > staging.yml <<'YML'
services:
  caddy:
    ports: !override ["127.0.0.1:18443:443"]
YML
cleanup() {
  docker compose down -v --remove-orphans || true
  rm -rf -- "$root"
}
trap cleanup EXIT
docker compose config -q
docker compose up -d --build --wait --wait-timeout 150
docker compose exec -T caddy cat /data/caddy/pki/authorities/local/root.crt > "$root/ca.crt"
url=https://localhost:18443
request() { curl -sS --noproxy '*' --cacert "$root/ca.crt" --resolve localhost:18443:127.0.0.1 "$@"; }
request -f --retry 5 --retry-connrefused -D headers "$url/api/v1/health" | python -c 'import json,sys; h=json.load(sys.stdin); assert h["ok"] and h["env"]=="production"'
grep -qi '^Strict-Transport-Security:' headers
grep -qi '^Content-Security-Policy:' headers
request -f "$url/" | grep -i '<title>'
request -f "$url/api/v1/auth/config" | python -c 'import json,sys; assert json.load(sys.stdin)["allow_dev_login"] is False'
status() { request -o /dev/null -w '%{http_code}' "$@"; }
test "$(status "$url/api/v1/bootstrap")" = 401
test "$(status "$url/api/docs")" = 404
test "$(status "$url/api/v1/auth/dev" -H 'Content-Type: application/json' -H 'X-SBS-CSRF: 1' -d '{"email":"admin@example.invalid"}')" = 404
echo "Local HTTPS, UI, readiness, security headers and disabled dev login passed"
sql() { docker compose exec -T db psql -U sbs -d "$1" -XAt -v ON_ERROR_STOP=1 -c "$2"; }
sql sbs "INSERT INTO targets (id,target_type,entity,year,month,target_amount) VALUES ('probe','SALES','TEST',2026,1,12345)"
./scripts/backup.sh
docker compose exec -T db createdb -U sbs restore_check
docker compose exec -T db pg_restore --exit-on-error -U sbs -d restore_check < "$(find backups -name '*.dump' -size +0c -print -quit)"
for database in sbs restore_check; do
  test "$(sql "$database" "SELECT count(*) FROM users WHERE email='admin@example.invalid' AND role='ADMIN'")" = 1
  test "$(sql "$database" "SELECT count(*) FROM targets WHERE id='probe' AND target_amount=12345")" = 1
  test "$(sql "$database" "SELECT count(*) FROM schema_migrations WHERE version='001_init.sql'")" = 1
done
echo "Backup restored to an independent database with the expected records"
