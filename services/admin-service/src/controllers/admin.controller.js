'use strict';
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const ctx = require('../ctx');
const config = require('../config');
const Admin = require('../models/admin.model')(ctx.mongoose);
const { optionalAdmin } = require('../middleware/admin.middleware');

const pub = (a) => ({ id: String(a._id), name: a.name, email: a.email, createdAt: a.createdAt });

const validate = (name, email, password) =>
  name && /^\S+@\S+\.\S+$/.test(email || '') && password && password.length >= 8;

exports.register = async (req, res) => {
  const { name, email, password } = req.body || {};
  if (!validate(name, email, password)) {
    return res.status(400).json({ error: 'name, valid email and password (min 8 chars) are required' });
  }
  const existing = await Admin.countDocuments();
  const caller = optionalAdmin(req); // decoded token or null
  if (existing > 0 && (!caller || caller.role !== 'admin')) {
    return res.status(403).json({ error: 'admin already exists: log in as an admin to create more admins' });
  }
  try {
    const admin = await Admin.create({ name, email, passwordHash: await bcrypt.hash(password, 10) });
    req.log.info({ email: admin.email }, 'admin created');
    res.status(201).json(pub(admin));
  } catch (e) {
    if (e.code === 11000) return res.status(409).json({ error: 'email already registered' });
    throw e;
  }
};

exports.login = async (req, res) => {
  const { email, password } = req.body || {};
  const admin = email && password ? await Admin.findOne({ email: String(email).toLowerCase() }) : null;
  if (!admin || !(await bcrypt.compare(password, admin.passwordHash))) {
    return res.status(401).json({ error: 'invalid email or password' });
  }
  const token = jwt.sign({ sub: String(admin._id), email: admin.email, role: 'admin' }, config.JWT_SECRET, { expiresIn: '2h' });
  res.json({ token });
};

exports.me = async (req, res) => {
  const admin = await Admin.findById(req.admin.sub);
  if (!admin) return res.status(404).json({ error: 'admin not found' });
  res.json(pub(admin));
};

exports.listAdmins = async (req, res) => {
  res.json((await Admin.find({}).sort({ createdAt: 1 })).map(pub));
};
