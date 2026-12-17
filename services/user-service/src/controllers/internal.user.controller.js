'use strict';
const ctx = require('../ctx');
const User = require('../models/user.model')(ctx.mongoose);

// Internal endpoints: only reachable inside the Docker network, protected by the shared token.
// Used by admin-service to build the dashboard stats response.
exports.stats = async (req, res) => {
  res.json({ service: 'user-service', total: await User.countDocuments() });
};
