#!/usr/bin/env bash
# 受入確認。先に npx supabase start（Docker が必要）と npm run build をしておく。
# Playwright は package.json に入れていない。入っていない環境では npm i -g playwright と playwright install chromium を先に行う
set -euo pipefail
cd "$(dirname "$0")/../.."
eval "$(npx supabase status -o env 2>/dev/null | grep -E '^(API_URL|PUBLISHABLE_KEY|SECRET_KEY|MAILPIT_URL)=' | sed 's/^/export /')"
export SUPABASE_URL=$API_URL SUPABASE_PUBLISHABLE_KEY=$PUBLISHABLE_KEY SUPABASE_SECRET_KEY=$SECRET_KEY MAIL=$MAILPIT_URL
export ADMIN_EMAILS=admin@example.com PORT=${PORT:-3210}
export APP=http://localhost:$PORT NODE_PATH=${NODE_PATH:-$(npm root -g)}
curl -s -X DELETE "$MAIL/api/v1/messages" >/dev/null
LOG=$(mktemp -d)
node node_modules/next/dist/bin/next start -p "$PORT" >"$LOG/server" 2>&1 &
SERVER=$!
trap 'kill $SERVER 2>/dev/null || true; rm -rf "$LOG"' EXIT
for _ in $(seq 50); do curl -s -o /dev/null "$APP" && break; sleep 0.2; done
# 2つは別々のイベントを作って確かめるので、同時に流せる
node tests/e2e/participant.cjs >"$LOG/participant" 2>&1 & P=$!
node tests/e2e/admin.cjs >"$LOG/admin" 2>&1 & A=$!
R=0
wait $P || R=1
wait $A || R=1
echo "== 参加者側"; cat "$LOG/participant"
echo; echo "== 管理者側"; cat "$LOG/admin"
if grep -qiE 'error|warn' "$LOG/server"; then echo; echo "== サーバーの記録"; grep -iE -A6 'error|warn' "$LOG/server" | head -60; fi
exit $R
