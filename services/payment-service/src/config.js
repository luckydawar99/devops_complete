'use strict';
const ctx = require('./ctx');

// PAYMENT_PROVIDER=simulated (default, no keys) | razorpay (use Razorpay TEST keys while practising)
const PROVIDER = process.env.PAYMENT_PROVIDER || 'simulated';
if (!['simulated', 'razorpay'].includes(PROVIDER)) {
  ctx.logger.fatal(`PAYMENT_PROVIDER must be simulated or razorpay, got ${PROVIDER}`);
  process.exit(1);
}

module.exports = {
  PORT: Number(process.env.PORT || 3003),
  MONGO_URI: ctx.need('MONGO_URI'),
  REDIS_URL: ctx.need('REDIS_URL'),
  JWT_SECRET: ctx.need('JWT_SECRET'),
  INTERNAL_TOKEN: ctx.need('INTERNAL_TOKEN'),
  PROVIDER,
  RZP: PROVIDER === 'razorpay' ? {
    keyId: ctx.need('RAZORPAY_KEY_ID'),
    keySecret: ctx.need('RAZORPAY_KEY_SECRET'),
    webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || '',
    api: process.env.RAZORPAY_API_URL || 'https://api.razorpay.com',
  } : null,
};
