'use strict';
const STATUSES = ['PENDING', 'PAID', 'PAYMENT_FAILED', 'PAYMENT_ERROR'];

module.exports = (mongoose) => {
  if (mongoose.models.Order) return mongoose.models.Order;
  return mongoose.model('Order', new mongoose.Schema({
    userId: { type: String, required: true, index: true },
    userEmail: { type: String, required: true },
    items: [{ _id: false, name: String, qty: Number, price: Number }],
    total: { type: Number, required: true },
    status: { type: String, enum: STATUSES, default: 'PENDING' },
    paymentId: String,
  }, { timestamps: true }));
};

module.exports.STATUSES = STATUSES;
