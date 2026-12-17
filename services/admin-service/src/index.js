'use strict';
// Entry point: wiring only. If ADMIN_BOOTSTRAP_* is set and no admin exists yet,
// the first admin is created automatically so you can log in immediately.


const bcrypt = require('bcryptjs');
const ctx = require('./ctx');
const config = require('./config');
const redis = require('./db/redis');
const Admin = require('./models/admin.model')(ctx.mongoose);
const buildApp = require('./app');

async function bootstrapAdmin() {
  if (!config.ADMIN_BOOTSTRAP_EMAIL || !config.ADMIN_BOOTSTRAP_PASSWORD) return;
  if (await Admin.countDocuments() > 0) return;
  await Admin.create({
    name: 'Bootstrap Admin',
    email: config.ADMIN_BOOTSTRAP_EMAIL,
    passwordHash: await bcrypt.hash(config.ADMIN_BOOTSTRAP_PASSWORD, 10),
  });
  ctx.logger.info({ email: config.ADMIN_BOOTSTRAP_EMAIL }, 'bootstrap admin created');
}

(async () => {
  await ctx.connectMongo(config.MONGO_URI);
  await Admin.init(); // unique email index
  await bootstrapAdmin();
  const app = buildApp();
  ctx.serve(app, config.PORT, async () => { await ctx.mongoose.disconnect(); redis.disconnect(); });
})().catch((e) => { ctx.logger.fatal({ err: e.message }, 'startup failed'); process.exit(1); });
