'use strict';
const ctx = require('../ctx');
const config = require('../config');
const Payment = require('../models/payment.model')(ctx.mongoose);
const updateOrder = require('../clients/order.client');
const { notifications } = require('../queues');

// Payment job: pretend to charge the card, save the result, sync the order, queue the notification.
// Idempotent: if the payment is already final, we only sync the order, so retries are safe.
module.exports = async function processPayment(job) {
  const log = ctx.logger.child({ jobId: job.id, paymentId: job.data.paymentId, reqId: job.data.reqId });
  const p = await Payment.findById(job.data.paymentId);
  if (!p) throw new Error('payment not found');
  if (p.status === 'PENDING' && p.provider === 'simulated') {
    await ctx.sleep(config.PROCESSING_MS); // pretend to call a payment gateway
    p.status = Math.random() < config.SUCCESS_RATE ? 'SUCCESS' : 'FAILED';
    p.processedAt = new Date();
    await p.save();
    log.info({ status: p.status, amount: p.amount }, 'payment processed');
  } else if (p.status === 'PENDING') {
    throw new Error('payment still pending at provider'); // razorpay payments are finalized by payment-service (verify/webhook)
  } else {
    log.info({ status: p.status }, 'payment already final, syncing order only'); // idempotent: safe to retry
  }
  await updateOrder(p.orderId, p.status === 'SUCCESS' ? 'PAID' : 'PAYMENT_FAILED', job.data.reqId);
  await notifications.add('send-email', {
    to: p.userEmail, orderId: p.orderId,
    subject: p.status === 'SUCCESS' ? `Payment received for order ${p.orderId}` : `Payment failed for order ${p.orderId}`,
  }, { jobId: `notify-${p._id}`, removeOnComplete: 100 });
  return { status: p.status };
};
