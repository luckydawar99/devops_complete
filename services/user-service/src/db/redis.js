'use strict';
const ctx = require('../ctx');
const config = require('../config');

// maxRetriesPerRequest: 2 -> commands fail fast instead of hanging when Redis is briefly down
module.exports = ctx.makeRedis(config.REDIS_URL, { maxRetriesPerRequest: 2 });
