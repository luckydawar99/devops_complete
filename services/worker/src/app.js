'use strict';
const ctx = require('./ctx');
const { connection } = require('./queues');

// Tiny HTTP server only for /health and /metrics.
module.exports = function buildApp() {
  const app = ctx.createApp(async () => ({
    mongo: ctx.mongoose.connection.readyState === 1,
    redis: connection.status === 'ready',
  }));
  ctx.finish(app);
  return app;
};
