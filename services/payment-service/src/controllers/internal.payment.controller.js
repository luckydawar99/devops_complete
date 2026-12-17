'use strict';
const ctx = require('../ctx');
const config = require('../config');
const Payment = require('../models/payment.model')(ctx.mongoose);
const { queue, jobOpts } = require('../queues/payments.queue');
const createRazorpayOrder = require('../services/razorpay.client');
const { pubPayment } = require('../utils/pub');

// Move PENDING -> SUCCESS/FAILED exactly once (atomic), then ask the worker to sync the order + notify.
exports.finalize = async function finalize(id, status, extra = {}) {
  const p = await Payment.findOneAndUpdate({ _id: id, status: 'PENDING' }, { status, processedAt: new Date(), ...extra }, { new: true });
  if (!p) return null; // someone else (verify or webhook) already finalized it
  await queue.add('sync-order', { paymentId: String(p._id) }, { ...jobOpts, jobId: `sync-${p._id}` });
  return p;
};

// Internal only (order-service calls this).
exports.create = async (req, res) => {
  const { orderId, userId, userEmail, amount } = req.body || {};
  if (!orderId || !userId || !userEmail || typeof amount !== 'number' || amount < 0) return res.status(400).json({ error: 'orderId, userId, userEmail, amount required' });
  const payment = await Payment.create({ orderId, userId, userEmail, amount, provider: config.PROVIDER });

  if (config.PROVIDER === 'razorpay') {
    try {
      const ro = await createRazorpayOrder(payment);
      payment.razorpayOrderId = ro.id;
      await payment.save();
      req.log.info({ paymentId: String(payment._id), razorpayOrderId: ro.id }, 'razorpay order created');
      return res.status(201).json({
        paymentId: String(payment._id), status: payment.status, provider: config.PROVIDER,
        razorpay: { keyId: config.RZP.keyId, orderId: ro.id, amount: ro.amount, currency: ro.currency },
      });
    } catch (e) {
      payment.status = 'FAILED';
      await payment.save();
      throw e; // order-service turns this into PAYMENT_ERROR
    }
  }

  await queue.add('process-payment', { paymentId: String(payment._id), reqId: req.id }, jobOpts);
  req.log.info({ paymentId: String(payment._id), orderId }, 'payment queued');
  res.status(201).json({ paymentId: String(payment._id), status: payment.status, provider: config.PROVIDER });
};

// Recent payments, newest first: read by admin-service for the admin dashboard.
exports.list = async (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 20, 100);
  const payments = await Payment.find({}).sort({ createdAt: -1 }).limit(limit);
  res.json(payments.map((p) => pubPayment(p)));
};

// Aggregated counts + money collected: read by admin-service for the admin dashboard.
exports.stats = async (req, res) => {
  const rows = await Payment.aggregate([{ $group: { _id: '$status', count: { $sum: 1 }, amount: { $sum: '$amount' } } }]);
  const byStatus = Object.fromEntries(rows.map((r) => [r._id, r.count]));
  res.json({
    service: 'payment-service',
    total: rows.reduce((s, r) => s + r.count, 0),
    byStatus,
    revenue: rows.filter((r) => r._id === 'SUCCESS').reduce((s, r) => s + r.amount, 0),
  });
};
