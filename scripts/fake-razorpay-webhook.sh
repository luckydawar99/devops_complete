#!/usr/bin/env bash
# Sends a correctly SIGNED fake "payment.captured" webhook to your local gateway, like Razorpay would.
# Use it to practise the webhook flow without a public URL / tunnel.
# Usage: ./scripts/fake-razorpay-webhook.sh <razorpay_order_id> [event_id]
set -euo pipefail
cd "$(dirname "$0")/.."
set -a; . ./.env; set +a
ORDER_ID="${1:?usage: $0 <razorpay_order_id> [event_id]}"
EVENT_ID="${2:-evt_$RANDOM$RANDOM}"
BASE="${BASE:-http://localhost:${NGINX_PORT:-8080}}"
BODY="{\"event\":\"payment.captured\",\"payload\":{\"payment\":{\"entity\":{\"id\":\"pay_fake$RANDOM\",\"order_id\":\"$ORDER_ID\",\"status\":\"captured\"}}}}"
SIG=$(printf '%s' "$BODY" | openssl dgst -sha256 -hmac "$RAZORPAY_WEBHOOK_SECRET" | sed 's/^.* //')
curl -sS -X POST "$BASE/api/payments/webhook/razorpay" \
  -H 'content-type: application/json' -H "x-razorpay-signature: $SIG" -H "x-razorpay-event-id: $EVENT_ID" -d "$BODY"; echo
