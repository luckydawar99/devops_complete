'use strict';
const ctx = require('./ctx');
const redis = require('./db/redis');
const paymentRouter = require('./routes/payment.routes');
const internalRouter = require('./routes/internal.routes');

module.exports = function buildApp() {
  const app = ctx.createApp(async () => ({
    mongo: ctx.mongoose.connection.readyState === 1,
    redis: redis.status === 'ready',
  }));
  app.use('/api/payments', paymentRouter);
  app.use('/internal', internalRouter);
  ctx.finish(app);
  return app;
};
