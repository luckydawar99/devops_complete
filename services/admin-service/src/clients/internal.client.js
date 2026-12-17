'use strict';
const config = require('../config');

// GET an /internal/* endpoint of another service with the shared token (service-to-service call).
module.exports = async function internalGet(baseUrl, path) {
  const r = await fetch(`${baseUrl}${path}`, {
    headers: { 'x-internal-token': config.INTERNAL_TOKEN },
    signal: AbortSignal.timeout(5000),
  });
  if (!r.ok) throw new Error(`${baseUrl} responded ${r.status}`);
  return r.json();
};
