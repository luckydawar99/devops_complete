'use strict';
const ctx = require('./ctx');

module.exports = {
  jobsCounter: new ctx.client.Counter({
    name: 'worker_jobs_total', help: 'Jobs processed by the worker', labelNames: ['queue', 'result'],
  }),
};
