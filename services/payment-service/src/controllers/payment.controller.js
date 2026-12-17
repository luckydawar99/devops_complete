'use strict';
const ctx = require('../ctx');
const config = require('../config');
const redis = require('../db/redis');
const Payment = require('../models/payment.model')(ctx.mongoose);
const { queue, jobOpts } = require('../queues/payments.queue');
const { finalize } = require('./internal.payment.controller');
const { hmac, safeEq } = require('../utils/crypto');
const { pubPayment } = require('../utils/pub');

// Razorpay step 3: browser sends the 3 values from Checkout, we verify HMAC_SHA256(order_id|payment_id, key_secret).
exports.verify = async (req, res) => {
  if (!config.RZP) return res.status(400).json({ error: 'razorpay is not enabled (PAYMENT_PROVIDER=simulated)' });
  const { razorpay_order_id: oid, razorpay_payment_id: pid, razorpay_signature: sig } = req.body || {};
  if (!oid || !pid || !sig) return res.status(400).json({ error: 'razorpay_order_id, razorpay_payment_id, razorpay_signature required' });
  const p = await Payment.findOne({ razorpayOrderId: String(oid), userId: req.user.sub });
  if (!p) return res.status(404).json({ error: 'payment not found' });
  if (!safeEq(hmac(config.RZP.keySecret, `${oid}|${pid}`), sig)) {
    req.log.warn({ paymentId: String(p._id) }, 'invalid razorpay signature');
    return res.status(400).json({ error: 'invalid signature' });
  }
  const done = await finalize(p._id, 'SUCCESS', { razorpayPaymentId: String(pid) });
  res.json(pubPayment(done || await Payment.findById(p._id)));
};

// Razorpay step 4: webhook = the source of truth. Signature = HMAC_SHA256(raw body, webhook secret).
exports.webhookRazorpay = async (req, res) => {
  if (!config.RZP || !config.RZP.webhookSecret) return res.status(404).json({ error: 'webhook not enabled' });
  const sig = req.headers['x-razorpay-signature'] || '';
  if (!req.rawBody || !safeEq(hmac(config.RZP.webhookSecret, req.rawBody), sig)) return res.status(400).json({ error: 'invalid signature' });

  const eventId = req.headers['x-razorpay-event-id'];
  if (eventId && !(await redis.set(`rzp:event:${eventId}`, '1', 'EX', 86400, 'NX'))) {
    return res.json({ status: 'duplicate event ignored' }); // Razorpay retries webhooks, so de-duplicate
  }
  const ev = req.body || {};
  const pay = ev.payload && ev.payload.payment && ev.payload.payment.entity;
  const ord = ev.payload && ev.payload.order && ev.payload.order.entity;
  const orderId = (pay && pay.order_id) || (ord && ord.id);
  const p = orderId ? await Payment.findOne({ razorpayOrderId: orderId }) : null;
  if (p && (ev.event === 'payment.captured' || ev.event === 'order.paid')) {
    await finalize(p._id, 'SUCCESS', { razorpayPaymentId: pay && pay.id });
  } else if (p && ev.event === 'payment.failed') {
    // one attempt failed, but the customer can retry on the same Razorpay order, so we do not close it here
    req.log.warn({ paymentId: String(p._id) }, 'razorpay payment attempt failed');
  }
  req.log.info({ event: ev.event, eventId }, 'razorpay webhook handled');
  res.json({ status: 'ok' });
};

exports.list = async (req, res) => {
  const filter = { userId: req.user.sub };
  if (req.query.orderId) filter.orderId = String(req.query.orderId);
  res.json((await Payment.find(filter).sort({ createdAt: -1 }).limit(50)).map(pubPayment));
};

exports.get = async (req, res) => {
  if (!ctx.mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: 'invalid payment id' });
  const p = await Payment.findById(req.params.id);
  if (!p || p.userId !== req.user.sub) return res.status(404).json({ error: 'payment not found' });
  res.json(pubPayment(p));
};
