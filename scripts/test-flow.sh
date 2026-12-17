#!/usr/bin/env bash
# End-to-end smoke test for the shop flow:
# admin adds a product -> user registers/logs in -> cart -> checkout from cart -> async payment -> final status
set -euo pipefail
BASE="${BASE:-http://localhost:8080}"
ADMIN_EMAIL="${ADMIN_EMAIL:-admin@example.com}"
ADMIN_PASSWORD="${ADMIN_PASSWORD:-adminpass123}"
EMAIL="user${RANDOM}${RANDOM}@example.com"
pick() { grep -o "\"$1\":\"[^\"]*\"" | head -1 | cut -d'"' -f4; }   # first match of a string field
J='content-type: application/json'

echo "1) admin adds a product to the catalog"
ADMIN_TOKEN=$(curl -sS -X POST "$BASE/api/admin/login" -H "$J" -d "{\"email\":\"$ADMIN_EMAIL\",\"password\":\"$ADMIN_PASSWORD\"}" | pick token)
[ -n "$ADMIN_TOKEN" ] || { echo "admin login failed"; exit 1; }
PRODUCT=$(curl -sS -X POST "$BASE/api/admin/products" -H "$J" -H "authorization: Bearer $ADMIN_TOKEN" \
  -d "{\"name\":\"Keyboard\",\"description\":\"test product\",\"price\":1499.5,\"stock\":50}" | pick id)
[ -n "$PRODUCT" ] || { echo "product create failed"; exit 1; }
echo "   product $PRODUCT created"

echo "2) register + login user $EMAIL"
curl -sS -X POST "$BASE/api/users/register" -H "$J" -d "{\"name\":\"Suraj\",\"email\":\"$EMAIL\",\"password\":\"password123\"}"; echo
TOKEN=$(curl -sS -X POST "$BASE/api/users/login" -H "$J" -d "{\"email\":\"$EMAIL\",\"password\":\"password123\"}" | pick token)
[ -n "$TOKEN" ] || { echo "user login failed"; exit 1; }
AUTH="authorization: Bearer $TOKEN"

echo "3) profile twice (watch X-Cache: MISS then HIT)"
for i in 1 2; do curl -sS -D - -o /dev/null "$BASE/api/users/me" -H "$AUTH" | grep -i '^x-cache'; done

echo "4) public catalog shows the product"
curl -sS "$BASE/api/products" | grep -o '"name":"Keyboard"' | head -1; echo

echo "5) add the product to the cart, then read the cart back"
curl -sS -X POST "$BASE/api/users/me/cart/items" -H "$J" -H "$AUTH" \
  -d "{\"productId\":\"$PRODUCT\",\"name\":\"Keyboard\",\"price\":1499.5,\"qty\":1}" >/dev/null
CART=$(curl -sS "$BASE/api/users/me/cart" -H "$AUTH"); echo "$CART"

echo "6) checkout: place the order from the cart"
RESP=$(curl -sS -X POST "$BASE/api/orders/from-cart" -H "$J" -H "$AUTH")
echo "$RESP"
ORDER=$(echo "$RESP" | pick orderId)
[ -n "$ORDER" ] || { echo "checkout failed"; exit 1; }

echo "7) cart is empty after a successful checkout"
curl -sS "$BASE/api/users/me/cart" -H "$AUTH"; echo

echo "8) wait for worker to process the payment"
for i in $(seq 1 15); do
  STATUS=$(curl -sS "$BASE/api/orders/$ORDER" -H "$AUTH" | pick status)
  echo "   order status: $STATUS"
  [ "$STATUS" != "PENDING" ] && break
  sleep 1
done

echo "9) payment record"
curl -sS "$BASE/api/payments?orderId=$ORDER" -H "$AUTH"; echo
echo "Done. Final order status: $STATUS"
