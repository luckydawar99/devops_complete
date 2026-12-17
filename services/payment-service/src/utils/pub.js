'use strict';
// Response shapes kept in one place so worker/admin views match the public API.
module.exports.pubPayment = (p) => ({
  id: String(p._id), orderId: p.orderId, userId: p.userId, amount: p.amount, provider: p.provider, status: p.status,
  razorpayOrderId: p.razorpayOrderId, razorpayPaymentId: p.razorpayPaymentId, processedAt: p.processedAt, createdAt: p.createdAt,
});
