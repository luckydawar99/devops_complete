'use strict';
const ctx = require('../ctx');
const config = require('../config');
const redis = require('../db/redis');
const Product = require('../models/product.model')(ctx.mongoose);
const { cacheCounter, productsChanged } = require('../metrics');

const pub = (p) => ({ id: String(p._id), name: p.name, description: p.description, price: p.price, stock: p.stock, active: p.active, createdAt: p.createdAt, updatedAt: p.updatedAt });
const CACHE_KEY = 'products:public';

function validateBody(body) {
  const valid = body && typeof body.name === 'string' && body.name.trim()
    && typeof body.price === 'number' && body.price >= 0
    && (body.stock === undefined || (Number.isInteger(body.stock) && body.stock >= 0));
  return valid ? { name: body.name.trim(), description: String(body.description || '').trim(), price: body.price, stock: body.stock ?? 0, active: body.active !== false } : null;
}

async function invalidateCache() {
  await redis.del(CACHE_KEY).catch(() => {});
}

// ---- admin endpoints (JWT with role: admin) ----
exports.create = async (req, res) => {
  const data = validateBody(req.body);
  if (!data) return res.status(400).json({ error: 'name, price (number >= 0), optional stock (int >= 0) and active are required' });
  const product = await Product.create({ ...data, createdBy: req.admin.email });
  await invalidateCache();
  productsChanged.inc({ action: 'created' });
  req.log.info({ productId: String(product._id) }, 'product created');
  res.status(201).json(pub(product));
};

exports.update = async (req, res) => {
  if (!ctx.mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: 'invalid product id' });
  const data = validateBody(req.body);
  if (!data) return res.status(400).json({ error: 'name, price (number >= 0), optional stock (int >= 0) and active are required' });
  const product = await Product.findByIdAndUpdate(req.params.id, data, { new: true });
  if (!product) return res.status(404).json({ error: 'product not found' });
  await invalidateCache();
  productsChanged.inc({ action: 'updated' });
  res.json(pub(product));
};

exports.remove = async (req, res) => {
  if (!ctx.mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: 'invalid product id' });
  const product = await Product.findByIdAndDelete(req.params.id);
  if (!product) return res.status(404).json({ error: 'product not found' });
  await invalidateCache();
  productsChanged.inc({ action: 'deleted' });
  res.json({ deleted: String(product._id) });
};

// Admin listing: every product, also inactive ones.
exports.listAdmin = async (req, res) => {
  res.json((await Product.find({}).sort({ createdAt: -1 }).limit(200)).map(pub));
};

// ---- public endpoints (no token, served at /api/products) ----
exports.listPublic = async (req, res) => {
  const cached = await redis.get(CACHE_KEY).catch(() => null);
  if (cached) {
    cacheCounter.inc({ result: 'hit' });
    res.set('X-Cache', 'HIT');
    return res.json(JSON.parse(cached));
  }
  cacheCounter.inc({ result: 'miss' });
  const body = (await Product.find({ active: true }).sort({ createdAt: -1 }).limit(200)).map(pub);
  await redis.set(CACHE_KEY, JSON.stringify(body), 'EX', config.PRODUCT_CACHE_TTL_SECONDS).catch(() => {});
  res.set('X-Cache', 'MISS');
  res.json(body);
};

exports.getPublic = async (req, res) => {
  if (!ctx.mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: 'invalid product id' });
  const product = await Product.findById(req.params.id);
  if (!product || !product.active) return res.status(404).json({ error: 'product not found' });
  res.json(pub(product));
};

// ---- internal endpoints (shared token, used by order-service for cart checkout) ----
exports.listInternal = async (req, res) => {
  const ids = String(req.query.ids || '').split(',').map((s) => s.trim()).filter(Boolean);
  const filter = ids.length
    ? { _id: { $in: ids.filter((id) => ctx.mongoose.isValidObjectId(id)) } }
    : { active: true };
  res.json((await Product.find(filter).limit(200)).map(pub));
};

exports.getInternal = async (req, res) => {
  if (!ctx.mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: 'invalid product id' });
  const product = await Product.findById(req.params.id);
  if (!product) return res.status(404).json({ error: 'product not found' });
  res.json(pub(product));
};
