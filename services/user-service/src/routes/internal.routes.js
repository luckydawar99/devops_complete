'use strict';
const express = require('express');
const ctx = require('../ctx');
const config = require('../config');
const ctrl = require('../controllers/internal.user.controller');

const router = express.Router();
router.get('/users/stats', ctx.internal(config.INTERNAL_TOKEN), ctx.wrap(ctrl.stats));
module.exports = router;
