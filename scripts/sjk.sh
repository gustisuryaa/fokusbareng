#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
if [ -f "$HOME/.config/fokusbareng/compose-public.yml" ] && [ docker-compose.override.yml -ef "$HOME/.config/fokusbareng/compose-public.yml" ]; then
  echo "Override khusus terdeteksi. Periksa runbook rilis publik sebelum membangun ulang." >&2
  exit 1
fi
docker info >/dev/null
if [ ! -e .env ]; then
  project=$(basename "$PWD" | tr '[:upper:]' '[:lower:]' | tr -cd 'a-z0-9_-' | sed 's/^[-_]*//')
  volumes=$(docker volume ls --filter "label=com.docker.compose.project=${COMPOSE_PROJECT_NAME:-$project}" --format '{{.Name}}')
  if printf '%s\n' "$volumes" | grep -q '_db-data$'; then
    echo "Ada volume db-data. Periksa proyek dan pulihkan .env lama jika volume milik proyek ini." >&2
    exit 1
  fi
  umask 077
  password=$(openssl rand -hex 16)
  root_password=$(openssl rand -hex 16)
  (set -C; printf 'VITE_DATA_SOURCE=php\nDB_PASSWORD=%s\nDB_ROOT_PASSWORD=%s\n' "$password" "$root_password" > .env)
fi
docker compose config --quiet
if docker compose config --format json | grep -Eq '"RESET_ENABLED"[[:space:]]*:[[:space:]]*"1"'; then
  docker compose --profile email up -d --build --wait web db phpmyadmin email
else
  docker compose up -d --build --wait web db phpmyadmin
fi
curl -q --noproxy '*' -fsS --max-time 5 http://127.0.0.1:8080/api/ready
echo
echo "Web http://127.0.0.1:8080  phpMyAdmin http://127.0.0.1:8081"
