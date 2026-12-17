'use strict';
const ctx = require('../ctx');
const config = require('../config');

module.exports = ctx.makeRedis(config.REDIS_URL, { maxRetriesPerRequest: 2 });
