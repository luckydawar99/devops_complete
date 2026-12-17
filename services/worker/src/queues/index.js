'use strict';
const { Queue } = require('bullmq');
const connection = require('../db/redis');

module.exports = {
  connection,
  notifications: new Queue('notifications', { connection }),
};
