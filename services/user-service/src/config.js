'use strict';
const ctx = require('./ctx');

module.exports = {
  PORT: Number(process.env.PORT || 3001),
  MONGO_URI: ctx.need('MONGO_URI'),
  REDIS_URL: ctx.need('REDIS_URL'),
  JWT_SECRET: ctx.need('JWT_SECRET'),
  INTERNAL_TOKEN: ctx.need('INTERNAL_TOKEN'),
  CACHE_TTL_SECONDS: Number(process.env.CACHE_TTL_SECONDS || 60),
};
