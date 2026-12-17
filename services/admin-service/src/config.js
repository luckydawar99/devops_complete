'use strict';
const ctx = require('./ctx');

module.exports = {
  PORT: Number(process.env.PORT || 3005),
  MONGO_URI: ctx.need('MONGO_URI'),
  REDIS_URL: ctx.need('REDIS_URL'),
  JWT_SECRET: ctx.need('JWT_SECRET'),
  INTERNAL_TOKEN: ctx.need('INTERNAL_TOKEN'),
  USER_SERVICE_URL: ctx.need('USER_SERVICE_URL'),
  ORDER_SERVICE_URL: ctx.need('ORDER_SERVICE_URL'),
  PAYMENT_SERVICE_URL: ctx.need('PAYMENT_SERVICE_URL'),
  PRODUCT_CACHE_TTL_SECONDS: Number(process.env.PRODUCT_CACHE_TTL_SECONDS || 30),
  // Optional: first admin is created at startup when the database has no admin yet.
  ADMIN_BOOTSTRAP_EMAIL: process.env.ADMIN_BOOTSTRAP_EMAIL || '',
  ADMIN_BOOTSTRAP_PASSWORD: process.env.ADMIN_BOOTSTRAP_PASSWORD || '',
};
