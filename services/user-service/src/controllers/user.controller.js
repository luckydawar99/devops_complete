'use strict';
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const ctx = require('../ctx');
const config = require('../config');
const redis = require('../db/redis');
const User = require('../models/user.model')(ctx.mongoose);
const { cacheCounter } = require('../metrics');

const pub = (u) => ({ id: String(u._id), name: u.name, email: u.email, createdAt: u.createdAt });

exports.register = async (req, res) => {
  const { name, email, password } = req.body || {};
  if (!name || !/^\S+@\S+\.\S+$/.test(email || '') || !password || password.length < 8) {
    return res.status(400).json({ error: 'name, valid email and password (min 8 chars) are required' });
  }
  try {
    const user = await User.create({ name, email, passwordHash: await bcrypt.hash(password, 10) });
    res.status(201).json(pub(user));
  } catch (e) {
    if (e.code === 11000) return res.status(409).json({ error: 'email already registered' });
    throw e;
  }
};

exports.login = async (req, res) => {
  const { email, password } = req.body || {};
  const user = email && password ? await User.findOne({ email: String(email).toLowerCase() }) : null;
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    return res.status(401).json({ error: 'invalid email or password' });
  }
  const token = jwt.sign({ sub: String(user._id), email: user.email, name: user.name }, config.JWT_SECRET, { expiresIn: '1h' });
  res.json({ token });
};

// Cache-aside: look in Redis first, fall back to MongoDB, then store in Redis.
exports.getMe = async (req, res) => {
  const key = `user:${req.user.sub}`;
  const cached = await redis.get(key).catch(() => null);
  if (cached) {
    cacheCounter.inc({ result: 'hit' });
    res.set('X-Cache', 'HIT');
    return res.json(JSON.parse(cached));
  }
  cacheCounter.inc({ result: 'miss' });
  const user = await User.findById(req.user.sub);
  if (!user) return res.status(404).json({ error: 'user not found' });
  const body = pub(user);
  await redis.set(key, JSON.stringify(body), 'EX', config.CACHE_TTL_SECONDS).catch(() => {});
  res.set('X-Cache', 'MISS');
  res.json(body);
};

exports.patchMe = async (req, res) => {
  const name = String((req.body || {}).name || '').trim();
  if (!name) return res.status(400).json({ error: 'name is required' });
  const user = await User.findByIdAndUpdate(req.user.sub, { name }, { new: true });
  if (!user) return res.status(404).json({ error: 'user not found' });
  await redis.del(`user:${req.user.sub}`).catch(() => {}); // invalidate cache after a write
  res.json(pub(user));
};
