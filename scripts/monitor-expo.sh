#!/bin/sh
set +x
set -eu
validate_url() {
  if [ "${#1}" -ne 56 ] || ! printf '%s' "$1" | LC_ALL=C grep -Eq '^https://hc-ping\.com/[a-fA-F0-9]{8}(-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12}$'; then
    echo "Gunakan URL UUID HTTPS dari Healthchecks.io." >&2
    exit 1
  fi
}
probe() {
  code=$(curl -q --noproxy '*' -s --max-time 3 -o /dev/null -w '%{http_code}' "http://127.0.0.1:8080/api/$1") || code=000
  printf '%s' "$code"
}
ping_cloud() {
  # URL lewat stdin agar tidak tampil di daftar argumen proses.
  reply=$(printf 'url = "%s%s"\n' "$url" "$1" | curl -q -s --max-time 3 -w '%{http_code}' -K -) || return 1
  [ "$reply" = OK200 ]
}
monitor() {
  service=$1
  url=$2
  previous=''
  sent=''
  next=0
  heartbeat=0
  while :; do
    state=/fail
    if [ "$service" = public ]; then
      reply=$(curl -q --noproxy '*' -sS --max-time 5 -w '%{http_code}' https://fokusbareng.my.id/api/ready) || reply=''
      [ "$reply" != '{"status":"ready"}200' ] || state=ok
      printf '%s public=%s\n' "$(date '+%F %T')" "$state"
    elif [ "$service" = email ]; then
      status=$(docker compose --profile email ps --format '{{.Health}}' email 2>/dev/null) || status=''
      [ "$status" != healthy ] || state=ok
      printf '%s email=%s\n' "$(date '+%F %T')" "$state"
    elif [ "$service" = db ]; then
      if docker compose exec -T db sh -ec '
        MYSQL_PWD="$MYSQL_PASSWORD" mysql --connect-timeout=2 -h 127.0.0.1 -u "$MYSQL_USER" "$MYSQL_DATABASE" -e "SELECT 1 FROM pengguna LIMIT 0"
      ' >/dev/null 2>&1; then
        state=ok
      fi
      printf '%s mysql=%s\n' "$(date '+%F %T')" "$state"
    else
      health=$(probe health)
      ready=$(probe ready)
      printf '%s health=%s ready=%s\n' "$(date '+%F %T')" "$health" "$ready"
      if [ "$service" = web ]; then
        [ "$health" != 200 ] || state=ok
      else
        [ "$ready" != 200 ] || state=ok
      fi
    fi
    if [ -n "$url" ]; then
      now=$(date +%s)
      if [ "$now" -ge "$next" ] && { [ -z "$previous" ] || [ "$previous" = "$state" ]; } &&
         { [ "$sent" != "$state" ] || [ "$now" -ge "$heartbeat" ]; }; then
        next=$((now + 15))
        if ping_cloud "${state%ok}"; then
          sent=$state
          heartbeat=$((now + 60))
          echo "$service Cloud menerima $state"
        else
          echo "$service Cloud belum menerima"
          sent=''
        fi
      fi
      previous=$state
    fi
    if [ "$service" = public ]; then sleep 15 || break; else sleep 2 || break; fi
  done
}
url=${HC_PING_URL:-}
unset HC_PING_URL
case "${1:-}" in
  --public)
    [ -z "$url" ] || validate_url "$url"
    monitor public "$url"
    ;;
  --email)
    cd "$(dirname "$0")/.."
    [ -z "$url" ] || validate_url "$url"
    monitor email "$url"
    ;;
  --split)
    cd "$(dirname "$0")/.."
    web_url=$(cat "$HOME/.config/fokusbareng/web-url")
    db_url=$(cat "$HOME/.config/fokusbareng/db-url")
    validate_url "$web_url"
    validate_url "$db_url"
    if [ "$web_url" = "$db_url" ]; then
      echo "Gunakan dua URL check berbeda." >&2
      exit 1
    fi
    docker compose config --quiet
    docker info >/dev/null
    monitor db "$db_url" &
    worker=$!
    trap 'kill "$worker" 2>/dev/null || true' EXIT
    trap 'exit 130' INT TERM
    monitor web "$web_url"
    ;;
  '')
    [ -z "$url" ] || validate_url "$url"
    monitor ready "$url"
    ;;
  *) echo "Gunakan sh scripts/monitor-expo.sh [--split|--email|--public]" >&2; exit 1 ;;
esac
