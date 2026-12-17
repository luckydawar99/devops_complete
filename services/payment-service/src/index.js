'use strict';
// Entry point: wiring only (config -> models -> app -> listen), all logic lives in controllers.
const ctx = require('./ctx');
const config = require('./config');
const redis = require('./db/redis');
require('./models/payment.model')(ctx.mongoose);
const { queue } = require('./queues/payments.queue');
const buildApp = require('./app');

(async () => {
  await ctx.connectMongo(config.MONGO_URI);
  ctx.logger.info({ provider: config.PROVIDER }, 'payment provider');
  const app = buildApp();
  ctx.serve(app, config.PORT, async () => { await queue.close(); await ctx.mongoose.disconnect(); redis.disconnect(); });
})().catch((e) => { ctx.logger.fatal({ err: e.message }, 'startup failed'); process.exit(1); });
