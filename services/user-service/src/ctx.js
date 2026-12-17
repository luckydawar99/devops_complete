'use strict';
// One shared instance of the boilerplate per process: every layer (models, controllers, routes)
// requires this module instead of calling require('./common')(...) again, so metrics and the
// logger are registered exactly once.
module.exports = require('./common')('user-service');
