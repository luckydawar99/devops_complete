'use strict';
const express = require('express');
const ctx = require('../ctx');
const config = require('../config');
const ctrl = require('../controllers/order.controller');

const router = express.Router();
const auth = ctx.auth(config.JWT_SECRET);

router.post('/', auth, ctx.wrap(ctrl.create));
router.post('/from-cart', auth, ctx.wrap(ctrl.createFromCart));
router.get('/', auth, ctx.wrap(ctrl.list));
router.get('/:id', auth, ctx.wrap(ctrl.get));

module.exports = router;
