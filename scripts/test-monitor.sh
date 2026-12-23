#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
trap 'rm -f "$tmp/events" "$tmp/output"; rmdir "$tmp"' EXIT
touch "$tmp/events"
date() { echo "$tick"; }
sleep() {
  tick=$((tick + $1))
  [ "$tick" -le 158 ]
}
curl() {
  case "$*" in
    *https://fokusbareng.my.id/api/ready)
      case "$tick" in
        2) echo '{"status":"ready"}200' ;;
        4) echo '<html>error</html>200' ;;
        *) return 28 ;;
      esac ;;
    */api/health) [ "$tick" != 6 ] || return 7; echo 200 ;;
    */api/ready)
      case "$tick" in
        6) return 7 ;;
        2|4|16|18|20|22) echo 503 ;;
        *) echo 200 ;;
      esac ;;
    *'-K -')
      read -r line
      case "$line" in
        *'/fail"') echo "$tick fail" ;;
        *) echo "$tick ok" ;;
      esac >> "$tmp/events"
      case "$tick" in
        34) echo 'rate limited200' ;;
        50) echo 'not found200' ;;
        66) return 28 ;;
        82) echo OK503 ;;
        *) echo OK200 ;;
      esac ;;
    *) return 1 ;;
  esac
}
simulate() (
  tick=0
  HC_PING_URL=$1
  set --
  . ./scripts/monitor-expo.sh
)
simulate '' > "$tmp/output"
test ! -s "$tmp/events"
grep -q 'health=000 ready=000' "$tmp/output"
grep -q 'health=200 ready=503' "$tmp/output"
simulate 'https://hc-ping.com/11111111-2222-3333-4444-555555555555' > "$tmp/output" 2>&1
if grep -Eq 'hc-ping|11111111|rate limited|not found' "$tmp/output"; then exit 1; fi
test "$(grep -c 'belum menerima' "$tmp/output")" = 4
test "$(cat "$tmp/events")" = '0 ok
18 fail
34 ok
50 ok
66 ok
82 ok
98 ok
158 ok'
echo "Monitor lokal dan simulasi cloud lulus."

# Simulasikan satu layanan mati sementara layanan lainnya tetap sehat.
(
  tick=0
  set --
  unset HC_PING_URL
  sleep() { return 1; }
  . ./scripts/monitor-expo.sh
  docker() { [ "$tick" = 6 ]; }
  : > "$tmp/events"
  for tick in 2 6; do
    monitor web dummy
    monitor db dummy
  done
  test "$(cat "$tmp/events")" = '2 ok
2 fail
6 fail
6 ok'
) > "$tmp/output"
echo "Status web dan MySQL terpisah."
(
  tick=0
  set --
  unset HC_PING_URL
  sleep() { return 1; }
  . ./scripts/monitor-expo.sh
  docker() { echo "$email_health"; }
  : > "$tmp/events"
  for tick in 2 4 6; do monitor public dummy; done
  for email_health in unhealthy "" healthy; do monitor email dummy; done
  test "$(cat "$tmp/events")" = '2 ok
4 fail
6 fail
6 fail
6 fail
6 ok'
) > "$tmp/output"
echo "Monitor domain dan pengirim lulus."
