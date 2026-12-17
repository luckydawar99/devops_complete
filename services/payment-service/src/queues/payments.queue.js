'use strict';
const { Queue } = require('bullmq');
const connection = require('../db/redis');

// Retries with exponential backoff: a failed job is tried again, not lost.
const jobOpts = { attempts: 5, backoff: { type: 'exponential', delay: 2000 }, removeOnComplete: 100, removeOnFail: 500 };
module.exports = {
  connection,
  queue: new Queue('payments', { connection }),
  jobOpts,
};
