'use strict';
const ctx = require('./ctx');
const redis = require('./db/redis');
const userRouter = require('./routes/user.routes');
const internalRouter = require('./routes/internal.routes');

module.exports = function buildApp() {
  const app = ctx.createApp(async () => ({
    mongo: ctx.mongoose.connection.readyState === 1,
    redis: redis.status === 'ready',
  }));
  app.use('/api/users', userRouter);
  app.use('/internal', internalRouter);
  ctx.finish(app);
  return app;
};
