'use strict';
const ctx = require('../ctx');
const config = require('../config');
const Product = require('../models/product.model')(ctx.mongoose);
const internalGet = require('../clients/internal.client');

// One dashboard response, assembled from internal /stats endpoints of the other services.
// Every upstream call is optional: if a service is down we still answer, with an error note.
exports.stats = async (req, res) => {
  const errors = [];
  const safely = async (url, path, label) => {
    try { return await internalGet(url, path); } catch (e) { errors.push(`${label}: ${e.message}`); return null; }
  };

  const [users, orders, payments] = await Promise.all([
    safely(config.USER_SERVICE_URL, '/internal/users/stats', 'user-service'),
    safely(config.ORDER_SERVICE_URL, '/internal/orders/stats', 'order-service'),
    safely(config.PAYMENT_SERVICE_URL, '/internal/payments/stats', 'payment-service'),
  ]);

  const [total, active] = await Promise.all([Product.countDocuments(), Product.countDocuments({ active: true })]);
  res.json({ products: { total, active }, users, orders, payments, errors });
};
