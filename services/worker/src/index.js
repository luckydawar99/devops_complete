'use strict';
// Entry point: connect Mongo, start the BullMQ workers, expose /health and /metrics only.
const { Worker } = require('bullmq');
const ctx = require('./ctx');
const config = require('./config');
const { connection, notifications } = require('./queues');
const processPayment = require('./jobs/processPayment.job');
const sendNotification = require('./jobs/sendNotification.job');
const { jobsCounter } = require('./metrics');
const buildApp = require('./app');

function watch(w, queue) {
  w.on('completed', () => jobsCounter.inc({ queue, result: 'completed' }));
  w.on('failed', (job, err) => {
    jobsCounter.inc({ queue, result: 'failed' });
    ctx.logger.error({ queue, jobId: job && job.id, attempt: job && job.attemptsMade, err: err.message }, 'job failed');
  });
  w.on('error', (err) => ctx.logger.error({ queue, err: err.message }, 'worker error'));
}

(async () => {
  await ctx.connectMongo(config.MONGO_URI);
  const paymentsWorker = new Worker('payments', processPayment, { connection, concurrency: config.CONCURRENCY });
  const notifWorker = new Worker('notifications', sendNotification, { connection, concurrency: 5 });
  watch(paymentsWorker, 'payments');
  watch(notifWorker, 'notifications');
  ctx.logger.info({ concurrency: config.CONCURRENCY, successRate: config.SUCCESS_RATE }, 'worker started, waiting for jobs');

  const app = buildApp();
  ctx.serve(app, config.PORT, async () => {
    await Promise.all([paymentsWorker.close(), notifWorker.close()]); // finish running jobs first
    await notifications.close();
    await ctx.mongoose.disconnect();
    connection.disconnect();
  });
})().catch((e) => { ctx.logger.fatal({ err: e.message }, 'startup failed'); process.exit(1); });
