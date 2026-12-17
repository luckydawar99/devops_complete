'use strict';
const config = require('../config');

// Razorpay step 1: create an Order on the SERVER (amount in paise, key secret never goes to the browser).
module.exports = async function createRazorpayOrder(payment) {
  const { keyId, keySecret, api } = config.RZP;
  const r = await fetch(`${api}/v1/orders`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Basic ' + Buffer.from(`${keyId}:${keySecret}`).toString('base64') },
    body: JSON.stringify({ amount: Math.round(payment.amount * 100), currency: 'INR', receipt: String(payment._id), notes: { orderId: payment.orderId } }),
    signal: AbortSignal.timeout(8000),
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`razorpay ${r.status}: ${(body.error && body.error.description) || 'request failed'}`);
  return body;
};
