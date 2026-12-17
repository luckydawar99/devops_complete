'use strict';
const ctx = require('../ctx');
const redis = require('../db/redis');
const { STATUSES } = require('../models/order.model');
const Order = require('../models/order.model')(ctx.mongoose);

const pub = (o) => ({ id: String(o._id), userId: o.userId, userEmail: o.userEmail, items: o.items, total: o.total, status: o.status, paymentId: o.paymentId, createdAt: o.createdAt, updatedAt: o.updatedAt });

// Called by the worker after a payment job finishes.
exports.updateStatus = async (req, res) => {
  const { status } = req.body || {};
  if (!STATUSES.includes(status) || !ctx.mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: 'bad id or status' });
  const order = await Order.findByIdAndUpdate(req.params.id, { status }, { new: true });
  if (!order) return res.status(404).json({ error: 'order not found' });
  await redis.del(`order:${req.params.id}`).catch(() => {});
  req.log.info({ orderId: req.params.id, status }, 'order status updated');
  res.json(pub(order));
};

// Recent orders, newest first: read by admin-service for the admin dashboard.
exports.list = async (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 20, 100);
  const orders = await Order.find({}).sort({ createdAt: -1 }).limit(limit);
  res.json(orders.map(pub));
};

// Aggregated counts per status: read by admin-service for the admin dashboard.
exports.stats = async (req, res) => {
  const rows = await Order.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]);
  const byStatus = Object.fromEntries(rows.map((r) => [r._id, r.count]));
  res.json({ service: 'order-service', total: rows.reduce((s, r) => s + r.count, 0), byStatus });
};
