'use strict';
// Catalog lookup for cart checkout: order-service asks admin-service for the current products,
// so the price always comes from the server-side catalog, never from the browser.
const config = require('../config');

module.exports = async function fetchCatalog(ids) {
  const url = `${config.ADMIN_SERVICE_URL}/internal/products?ids=${encodeURIComponent(ids.join(','))}`;
  const r = await fetch(url, {
    headers: { 'x-internal-token': config.INTERNAL_TOKEN },
    signal: AbortSignal.timeout(5000),
  });
  if (!r.ok) throw new Error(`admin-service responded ${r.status}`);
  return r.json();
};
