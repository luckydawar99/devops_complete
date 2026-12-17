'use strict';
const ctx = require('./ctx');

module.exports = {
  ordersCreated: new ctx.client.Counter({
    name: 'orders_created_total', help: 'Orders created', labelNames: ['result'],
  }),
};
