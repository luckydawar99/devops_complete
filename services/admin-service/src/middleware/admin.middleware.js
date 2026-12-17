'use strict';
const jwt = require('jsonwebtoken');
const config = require('../config');

// Same JWT_SECRET as user-service, but admin tokens carry role: 'admin'.
// A normal customer token is valid but has no role, so admin routes answer 403.
function decode(token) {
  try { return token ? jwt.verify(token, config.JWT_SECRET) : null; } catch { return null; }
}
function bearer(req) {
  const h = req.headers.authorization || '';
  return h.startsWith('Bearer ') ? h.slice(7) : null;
}

exports.adminOnly = (req, res, next) => {
  const decoded = decode(bearer(req));
  if (!decoded) return res.status(401).json({ error: 'missing or invalid bearer token' });
  if (decoded.role !== 'admin') return res.status(403).json({ error: 'admin access required' });
  req.admin = decoded;
  next();
};

// Used by /api/admin/register: a new admin may be created while no admin exists,
// or by an admin who is already logged in.
exports.optionalAdmin = (req) => decode(bearer(req));
