#!/usr/bin/env bash
# マイグレーションをローカルの使い捨て Postgres に入れて、tests/db/test.sql を流す
set -euo pipefail
# initdb は root では動かないので、root のときは postgres ユーザーでやり直す
if [ "$(id -u)" = 0 ]; then exec runuser -u postgres -- bash "$(realpath "$0")"; fi
cd "$(dirname "$0")"
PG=/usr/lib/postgresql/16/bin
DIR=$(mktemp -d)
trap '$PG/pg_ctl -D "$DIR/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$DIR"' EXIT
$PG/initdb -D "$DIR/data" -U postgres -A trust -E UTF8 --locale=C.UTF-8 >/dev/null
$PG/pg_ctl -D "$DIR/data" -o "-k $DIR -p 54329 -c listen_addresses=''" -l "$DIR/log" start >/dev/null
P="psql -h $DIR -p 54329 -U postgres -v ON_ERROR_STOP=1 -q"
$P -c "create database t" >/dev/null
$P -d t -f supabase-stub.sql >/dev/null
for f in ../../supabase/migrations/*.sql; do $P -d t -f "$f" >/dev/null; done
$P -d t -f test.sql >/dev/null
echo "DB tests passed"
