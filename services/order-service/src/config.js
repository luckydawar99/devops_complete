'use strict';
const ctx = require('./ctx');

module.exports = {
  PORT: Number(process.env.PORT || 3002),
  MONGO_URI: ctx.need('MONGO_URI'),
  REDIS_URL: ctx.need('REDIS_URL'),
  JWT_SECRET: ctx.need('JWT_SECRET'),
  INTERNAL_TOKEN: ctx.need('INTERNAL_TOKEN'),
  PAYMENT_SERVICE_URL: ctx.need('PAYMENT_SERVICE_URL'),
  ADMIN_SERVICE_URL: ctx.need('ADMIN_SERVICE_URL'),
};
