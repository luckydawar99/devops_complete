'use strict';
const express = require('express');
const ctx = require('../ctx');
const config = require('../config');
const ctrl = require('../controllers/user.controller');
const cartCtrl = require('../controllers/cart.controller');

const router = express.Router();
const auth = ctx.auth(config.JWT_SECRET);

router.post('/register', ctx.wrap(ctrl.register));
router.post('/login', ctx.wrap(ctrl.login));
router.get('/me', auth, ctx.wrap(ctrl.getMe));
router.patch('/me', auth, ctx.wrap(ctrl.patchMe));

// shopping cart of the logged-in user (Redis-backed, used by the /shop/ storefront)
router.get('/me/cart', auth, ctx.wrap(cartCtrl.get));
router.post('/me/cart/items', auth, ctx.wrap(cartCtrl.addItem));
router.patch('/me/cart/items/:productId', auth, ctx.wrap(cartCtrl.updateItem));
router.delete('/me/cart/items/:productId', auth, ctx.wrap(cartCtrl.removeItem));
router.delete('/me/cart', auth, ctx.wrap(cartCtrl.clear));

module.exports = router;
