'use strict';
// Entry point: wiring only (config -> models -> app -> listen), all logic lives in controllers.
const ctx = require('./ctx');
const config = require('./config');
const redis = require('./db/redis');
const User = require('./models/user.model')(ctx.mongoose);
const buildApp = require('./app');

(async () => {
  await ctx.connectMongo(config.MONGO_URI);
  await User.init(); // make sure the unique email index exists
  const app = buildApp();
  ctx.serve(app, config.PORT, async () => { await ctx.mongoose.disconnect(); redis.disconnect(); });
})().catch((e) => { ctx.logger.fatal({ err: e.message }, 'startup failed'); process.exit(1); });
