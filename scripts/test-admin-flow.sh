#!/usr/bin/env bash
# Admin flow smoke test: admin login -> create product -> public catalog (cached) -> dashboard stats.
set -euo pipefail
BASE="${BASE:-http://localhost:8080}"
ADMIN_EMAIL="${ADMIN_EMAIL:-admin@example.com}"
ADMIN_PASSWORD="${ADMIN_PASSWORD:-adminpass123}"
pick() { grep -o "\"$1\":\"[^\"]*\"" | head -1 | cut -d'"' -f4; }
J='content-type: application/json'

echo "1) make sure an admin exists (bootstrap already created one on first start)"
curl -sS -X POST "$BASE/api/admin/register" -H "$J" -d "{\"name\":\"Admin\",\"email\":\"$ADMIN_EMAIL\",\"password\":\"$ADMIN_PASSWORD\"}" || true; echo

echo "2) admin login"
TOKEN=$(curl -sS -X POST "$BASE/api/admin/login" -H "$J" -d "{\"email\":\"$ADMIN_EMAIL\",\"password\":\"$ADMIN_PASSWORD\"}" | pick token)
[ -n "$TOKEN" ] || { echo "admin login failed"; exit 1; }
AUTH="authorization: Bearer $TOKEN"

echo "3) admin adds a product to the catalog"
curl -sS -X POST "$BASE/api/admin/products" -H "$J" -H "$AUTH" \
  -d '{"name":"Mechanical Keyboard","description":"87 keys, red switches","price":4999,"stock":25}'; echo

echo "4) public catalog twice (watch X-Cache: MISS then HIT)"
for i in 1 2; do curl -sS -D - -o /dev/null "$BASE/api/products" | grep -i '^x-cache'; done

echo "5) dashboard stats (users, orders, payments, products)"
curl -sS "$BASE/api/admin/stats" -H "$AUTH"; echo

echo "6) admin profile"
curl -sS "$BASE/api/admin/me" -H "$AUTH"; echo
echo "Done."
