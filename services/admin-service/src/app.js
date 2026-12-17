'use strict';
const ctx = require('./ctx');
const redis = require('./db/redis');
const adminRouter = require('./routes/admin.routes');
const productRouter = require('./routes/product.routes');

module.exports = function buildApp() {
  const app = ctx.createApp(async () => ({
    mongo: ctx.mongoose.connection.readyState === 1,
    redis: redis.status === 'ready',
  }));
  app.use('/api/admin', adminRouter);
  app.use('/api/products', productRouter);
  app.use('/internal', require('./routes/internal.routes'));
  ctx.finish(app);
  return app;
};
