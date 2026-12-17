'use strict';
const config = require('../config');

// Keep order-service in sync with the payment result.
module.exports = async function updateOrder(orderId, status, reqId) {
  const r = await fetch(`${config.ORDER_SERVICE_URL}/internal/orders/${orderId}/status`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', 'x-internal-token': config.INTERNAL_TOKEN, 'x-request-id': reqId || 'worker' },
    body: JSON.stringify({ status }),
    signal: AbortSignal.timeout(5000),
  });
  if (!r.ok) throw new Error(`order-service responded ${r.status}`); // throwing makes BullMQ retry the job
};
