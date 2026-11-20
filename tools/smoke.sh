#!/bin/sh
# Read-only smoke test: GET list + first record of every resource; print failures and slow/large responses.
# Usage: tools/smoke.sh [base-url]   (default http://localhost:4200/api)
base=${1:-http://localhost:4200/api}
tmp=$(mktemp); trap 'rm -f "$tmp"' EXIT
fail=0; n=0
for r in $(curl -s "$base/crouton/status.json" | jq -r '.resources[].path'); do
  n=$((n+1))
  out=$(curl -s -o "$tmp" -w '%{http_code} %{size_download} %{time_total}' "$base/$r?pageSize=5")
  set -- $out
  if [ "$1" != "200" ]; then echo "LIST $r -> $1 $(head -c 120 "$tmp")"; fail=$((fail+1)); continue; fi
  big=$(echo "$2 > 300000" | bc); slow=$(echo "$3 > 2" | bc)
  { [ "$big" = 1 ] || [ "$slow" = 1 ]; } && echo "HEAVY $r size=$2 time=$3"
  id=$(jq -r '.data[0].id // empty' "$tmp")
  if [ -n "$id" ]; then c=$(curl -s -o /dev/null -w '%{http_code}' "$base/$r/$id"); [ "$c" != "200" ] && { echo "ONE $r/$id -> $c"; fail=$((fail+1)); }; fi
done
echo "resources: $n, failures: $fail"
[ "$n" -gt 0 ] || { echo "no resources listed — is the backend up?"; exit 1; }
[ "$fail" = 0 ]
