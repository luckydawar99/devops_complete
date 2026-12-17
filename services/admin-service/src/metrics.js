'use strict';
const ctx = require('./ctx');

module.exports = {
  cacheCounter: new ctx.client.Counter({
    name: 'cache_requests_total', help: 'Redis cache lookups', labelNames: ['result'],
  }),
  productsChanged: new ctx.client.Counter({
    name: 'admin_products_changed_total', help: 'Product catalog writes by admins', labelNames: ['action'],
  }),
};
