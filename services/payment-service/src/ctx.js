'use strict';
// One shared instance of the boilerplate per process (logger/metrics/health helpers).
module.exports = require('./common')('payment-service');
