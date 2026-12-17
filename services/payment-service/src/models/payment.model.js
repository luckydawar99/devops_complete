'use strict';
// Used by payment-service (create/read) and worker (update status).
module.exports = (mongoose) => {
  if (mongoose.models.Payment) return mongoose.models.Payment;
  return mongoose.model('Payment', new mongoose.Schema({
    orderId: { type: String, required: true, index: true },
    userId: { type: String, required: true, index: true },
    userEmail: { type: String, required: true },
    amount: { type: Number, required: true, min: 0 },
    provider: { type: String, enum: ['simulated', 'razorpay'], default: 'simulated' },
    razorpayOrderId: { type: String, index: true, sparse: true },
    razorpayPaymentId: String,
    status: { type: String, enum: ['PENDING', 'SUCCESS', 'FAILED'], default: 'PENDING' },
    processedAt: Date,
  }, { timestamps: true }));
};
