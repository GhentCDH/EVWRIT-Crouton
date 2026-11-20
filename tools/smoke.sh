#!/bin/sh
# GET list + first record of every resource; print failures and slow/large responses
fail=0
for r in $(curl -s localhost:4200/api/crouton/status.json | jq -r '.resources[].path'); do
  out=$(curl -s -o /tmp/b -w '%{http_code} %{size_download} %{time_total}' "localhost:4200/api/$r?pageSize=5")
  set -- $out
  if [ "$1" != "200" ]; then echo "LIST $r -> $1 $(head -c 120 /tmp/b)"; fail=$((fail+1)); continue; fi
  big=$(echo "$2 > 300000" | bc); slow=$(echo "$3 > 2" | bc)
  [ "$big" = 1 ] || [ "$slow" = 1 ] && echo "HEAVY $r size=$2 time=$3"
  id=$(jq -r '.data[0].id // empty' /tmp/b)
  if [ -n "$id" ]; then c=$(curl -s -o /dev/null -w '%{http_code}' "localhost:4200/api/$r/$id"); [ "$c" != "200" ] && { echo "ONE $r/$id -> $c"; fail=$((fail+1)); }; fi
done
echo "failures: $fail"
