'use strict';
const ctx = require('../ctx');

// Notification job: in real life this would call an e-mail/SMS provider.
module.exports = async function sendNotification(job) {
  ctx.logger.info({ to: job.data.to, subject: job.data.subject }, 'EMAIL SENT (simulated)');
};
