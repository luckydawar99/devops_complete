'use strict';
const express = require('express');
const ctx = require('../ctx');
const config = require('../config');
const ctrl = require('../controllers/payment.controller');

const router = express.Router();
const auth = ctx.auth(config.JWT_SECRET);

router.post('/verify', auth, ctx.wrap(ctrl.verify));
router.post('/webhook/razorpay', ctx.wrap(ctrl.webhookRazorpay)); // signed by Razorpay, not by a JWT
router.get('/', auth, ctx.wrap(ctrl.list));
router.get('/:id', auth, ctx.wrap(ctrl.get));

module.exports = router;
