'use strict';
// Shopping cart, stored as one Redis hash per user: cart:<userId> field productId -> item JSON.
// Redis keeps carts fast and out of MongoDB; order-service clears the key after a successful
// checkout (both services share the same Redis instance).
const ctx = require('../ctx');
const redis = require('../db/redis');

const key = (uid) => `cart:${uid}`;
const MAX_QTY = 20;

function readHash(uid) {
  return redis.hgetall(key(uid)).catch(() => ({}));
}

function itemsOf(hash) {
  return Object.values(hash).map((v) => JSON.parse(v))
    .sort((a, b) => String(a.addedAt).localeCompare(String(b.addedAt)));
}

function body(items) {
  const total = Math.round(items.reduce((s, i) => s + i.qty * i.price, 0) * 100) / 100;
  return { items, count: items.length, total };
}

exports.get = async (req, res) => {
  res.json(body(itemsOf(await readHash(req.user.sub))));
};

// Snapshot fields (name/price) come from the public catalog; the real price is taken from the
// catalog again by order-service at checkout, so a stale client cannot dictate the price.
exports.addItem = async (req, res) => {
  const { productId, name, price, qty } = req.body || {};
  const q = qty === undefined ? 1 : qty;
  if (!productId || !ctx.mongoose.isValidObjectId(String(productId)) ||
      typeof name !== 'string' || !name || typeof price !== 'number' || price < 0 ||
      !Number.isInteger(q) || q < 1) {
    return res.status(400).json({ error: 'productId, name, price (>= 0) and qty (int >= 1) are required' });
  }
  const hash = await readHash(req.user.sub);
  const existing = hash[String(productId)] ? JSON.parse(hash[String(productId)]) : null;
  const nextQty = Math.min((existing ? existing.qty : 0) + q, MAX_QTY);
  const item = { productId: String(productId), name, price, qty: nextQty, addedAt: (existing && existing.addedAt) || new Date().toISOString() };
  await redis.hset(key(req.user.sub), String(productId), JSON.stringify(item)).catch(() => {});
  res.status(201).json(body([...itemsOf({ ...hash, [String(productId)]: JSON.stringify(item) })]));
};

exports.updateItem = async (req, res) => {
  const { productId } = req.params;
  const qty = Number((req.body || {}).qty);
  if (!ctx.mongoose.isValidObjectId(String(productId)) || !Number.isInteger(qty) || qty < 0) {
    return res.status(400).json({ error: 'qty must be an integer >= 0' });
  }
  const hash = await readHash(req.user.sub);
  const raw = hash[String(productId)];
  if (!raw) return res.status(404).json({ error: 'product not in cart' });
  if (qty === 0) {
    await redis.hdel(key(req.user.sub), String(productId)).catch(() => {});
    const { [String(productId)]: _drop, ...rest } = hash;
    return res.json(body(itemsOf(rest)));
  }
  const item = JSON.parse(raw);
  item.qty = Math.min(qty, MAX_QTY);
  await redis.hset(key(req.user.sub), String(productId), JSON.stringify(item)).catch(() => {});
  res.json(body(itemsOf({ ...hash, [String(productId)]: JSON.stringify(item) })));
};

exports.removeItem = async (req, res) => {
  const { productId } = req.params;
  if (!ctx.mongoose.isValidObjectId(String(productId))) return res.status(400).json({ error: 'invalid product id' });
  const hash = await readHash(req.user.sub);
  await redis.hdel(key(req.user.sub), String(productId)).catch(() => {});
  const { [String(productId)]: _drop, ...rest } = hash;
  res.json(body(itemsOf(rest)));
};

exports.clear = async (req, res) => {
  await redis.del(key(req.user.sub)).catch(() => {});
  res.json(body([]));
};
