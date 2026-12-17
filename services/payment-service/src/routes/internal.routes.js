'use strict';
const express = require('express');
const ctx = require('../ctx');
const config = require('../config');
const ctrl = require('../controllers/internal.payment.controller');

const router = express.Router();
const internal = ctx.internal(config.INTERNAL_TOKEN);

router.post('/payments', internal, ctx.wrap(ctrl.create));
router.get('/payments', internal, ctx.wrap(ctrl.list));
router.get('/payments/stats', internal, ctx.wrap(ctrl.stats));

module.exports = router;
