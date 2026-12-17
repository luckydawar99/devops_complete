'use strict';
const express = require('express');
const ctx = require('../ctx');
const config = require('../config');
const ctrl = require('../controllers/product.controller');

// Internal catalog endpoints: order-service uses them to price a cart checkout server-side.
const router = express.Router();
const internal = ctx.internal(config.INTERNAL_TOKEN);

router.get('/products', internal, ctx.wrap(ctrl.listInternal));
router.get('/products/:id', internal, ctx.wrap(ctrl.getInternal));

module.exports = router;
