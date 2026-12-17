'use strict';
const ctx = require('../ctx');
const config = require('../config');

// BullMQ needs maxRetriesPerRequest: null
module.exports = ctx.makeRedis(config.REDIS_URL, { maxRetriesPerRequest: null });
