'use strict';
// Thin HTTP client for payment-service (service-to-service call over the Docker network).
const config = require('../config');

module.exports = async function requestPayment(order, reqId) {
  const r = await fetch(`${config.PAYMENT_SERVICE_URL}/internal/payments`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-internal-token': config.INTERNAL_TOKEN, 'x-request-id': reqId },
    body: JSON.stringify({ orderId: String(order._id), userId: order.userId, userEmail: order.userEmail, amount: order.total }),
    signal: AbortSignal.timeout(5000),
  });
  if (!r.ok) throw new Error(`payment-service responded ${r.status}`);
  return r.json();
};
