'use strict';
const ctx = require('./ctx');

module.exports = {
  PORT: Number(process.env.PORT || 3004),
  MONGO_URI: ctx.need('MONGO_URI'),
  REDIS_URL: ctx.need('REDIS_URL'),
  ORDER_SERVICE_URL: ctx.need('ORDER_SERVICE_URL'),
  INTERNAL_TOKEN: ctx.need('INTERNAL_TOKEN'),
  SUCCESS_RATE: Number(process.env.PAYMENT_SUCCESS_RATE ?? 0.85),
  CONCURRENCY: Number(process.env.WORKER_CONCURRENCY || 5),
  PROCESSING_MS: Number(process.env.PAYMENT_PROCESSING_MS || 2000),
};
