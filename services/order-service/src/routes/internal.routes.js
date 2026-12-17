'use strict';
const express = require('express');
const ctx = require('../ctx');
const config = require('../config');
const ctrl = require('../controllers/internal.order.controller');

const router = express.Router();
const internal = ctx.internal(config.INTERNAL_TOKEN);

router.get('/orders', internal, ctx.wrap(ctrl.list));
router.get('/orders/stats', internal, ctx.wrap(ctrl.stats));
router.patch('/orders/:id/status', internal, ctx.wrap(ctrl.updateStatus));

module.exports = router;
