#!/bin/sh
set +x
set -eu
url=${HC_PING_URL:-}
unset HC_PING_URL
if [ -n "$url" ] && { [ "${#url}" -ne 56 ] || ! printf '%s' "$url" | LC_ALL=C grep -Eq '^https://hc-ping\.com/[a-fA-F0-9]{8}(-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12}$'; }; then
  echo "Gunakan URL UUID HTTPS dari Healthchecks.io." >&2
  exit 1
fi
probe() {
  code=$(curl -q --noproxy '*' -s --max-time 3 -o /dev/null -w '%{http_code}' "http://127.0.0.1:8080/api/$1") || code=000
  printf '%s' "$code"
}
ping_cloud() {
  # URL lewat stdin agar tidak tampil di daftar argumen proses.
  reply=$(printf 'url = "%s%s"\n' "$url" "$1" | curl -q -s --max-time 3 -w '%{http_code}' -K -) || return 1
  [ "$reply" = OK200 ]
}
previous=''
sent=''
next=0
heartbeat=0
while :; do
  health=$(probe health)
  ready=$(probe ready)
  printf '%s health=%s ready=%s\n' "$(date '+%F %T')" "$health" "$ready"
  if [ -n "$url" ]; then
    state=/fail
    [ "$ready" != 200 ] || state=ok
    now=$(date +%s)
    if [ "$now" -ge "$next" ] && { [ -z "$previous" ] || [ "$previous" = "$state" ]; } &&
       { [ "$sent" != "$state" ] || [ "$now" -ge "$heartbeat" ]; }; then
      next=$((now + 15))
      if ping_cloud "${state%ok}"; then
        sent=$state
        heartbeat=$((now + 60))
        echo "Cloud menerima $state"
      else
        echo "Cloud belum menerima"
        sent=''
      fi
    fi
    previous=$state
  fi
  sleep 2 || break
done
