'use strict';
const ctx = require('../ctx');
const redis = require('../db/redis');
const Order = require('../models/order.model')(ctx.mongoose);
const requestPayment = require('../services/payment.client');
const fetchCatalog = require('../services/admin.client');
const { ordersCreated } = require('../metrics');

const pub = (o) => ({ id: String(o._id), userId: o.userId, items: o.items, total: o.total, status: o.status, paymentId: o.paymentId, createdAt: o.createdAt, updatedAt: o.updatedAt });

// Shared pipeline for both entry points (raw items and cart checkout):
// save order -> ask payment-service -> queue job / razorpay order -> answer 201.
async function placeOrder(req, res, items, { cartKey } = {}) {
  const total = Math.round(items.reduce((s, i) => s + i.qty * i.price, 0) * 100) / 100;
  const order = await Order.create({
    userId: req.user.sub, userEmail: req.user.email,
    items: items.map(({ name, qty, price }) => ({ name, qty, price })), total,
  });
  try {
    const p = await requestPayment(order, req.id);
    order.paymentId = p.paymentId;
    await order.save();
    if (cartKey) await redis.del(cartKey).catch(() => {}); // cart becomes an order: empty it
    ordersCreated.inc({ result: 'ok' });
    res.status(201).json({ orderId: String(order._id), paymentId: p.paymentId, status: order.status, payment: { provider: p.provider, razorpay: p.razorpay }, order: pub(order) });
  } catch (e) {
    req.log.error({ err: e.message, orderId: String(order._id) }, 'could not reach payment-service');
    order.status = 'PAYMENT_ERROR';
    await order.save(); // cart is kept so the customer can retry checkout
    ordersCreated.inc({ result: 'payment_error' });
    res.status(502).json({ error: 'payment service unavailable, order saved as PAYMENT_ERROR', orderId: String(order._id) });
  }
}

exports.create = async (req, res) => {
  const items = (req.body || {}).items;
  const valid = Array.isArray(items) && items.length > 0 && items.length <= 20 && items.every((i) =>
    i && typeof i.name === 'string' && i.name && Number.isInteger(i.qty) && i.qty >= 1 && typeof i.price === 'number' && i.price >= 0);
  if (!valid) return res.status(400).json({ error: 'items: [{ name, qty (int >= 1), price (number >= 0) }] required (max 20)' });
  await placeOrder(req, res, items);
};

// Cart checkout: read the user's Redis cart, price every line from the admin-service catalog,
// ignore inactive products, then run the normal order + payment pipeline.
exports.createFromCart = async (req, res) => {
  const cartKey = `cart:${req.user.sub}`;
  const hash = await redis.hgetall(cartKey).catch(() => ({}));
  const cartItems = Object.values(hash)
    .map((v) => JSON.parse(v))
    .filter((i) => i && ctx.mongoose.isValidObjectId(String(i.productId)) && Number.isInteger(i.qty) && i.qty >= 1);
  if (cartItems.length === 0) return res.status(400).json({ error: 'cart is empty' });

  let catalog;
  try {
    catalog = await fetchCatalog([...new Set(cartItems.map((i) => String(i.productId)))]);
  } catch (e) {
    req.log.error({ err: e.message }, 'could not reach admin-service catalog');
    return res.status(502).json({ error: 'product catalog unavailable, try again' });
  }
  const byId = new Map(catalog.map((p) => [String(p.id), p]));

  const items = [];
  for (const line of cartItems) {
    const p = byId.get(line.productId);
    if (!p || !p.active) continue; // product disabled meanwhile: silently drop the line
    items.push({ name: p.name, qty: line.qty, price: p.price });
  }
  if (items.length === 0) return res.status(409).json({ error: 'cart contains only unavailable products' });

  await placeOrder(req, res, items, { cartKey });
};

exports.list = async (req, res) => {
  const orders = await Order.find({ userId: req.user.sub }).sort({ createdAt: -1 }).limit(50);
  res.json(orders.map(pub));
};

exports.get = async (req, res) => {
  if (!ctx.mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: 'invalid order id' });
  const key = `order:${req.params.id}`;
  let body = await redis.get(key).then((v) => (v ? JSON.parse(v) : null)).catch(() => null);
  res.set('X-Cache', body ? 'HIT' : 'MISS');
  if (!body) {
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ error: 'order not found' });
    body = pub(order);
    await redis.set(key, JSON.stringify(body), 'EX', 15).catch(() => {});
  }
  if (body.userId !== req.user.sub) return res.status(404).json({ error: 'order not found' });
  res.json(body);
};
