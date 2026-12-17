'use strict';
const express = require('express');
const ctx = require('../ctx');
const adminCtrl = require('../controllers/admin.controller');
const statsCtrl = require('../controllers/stats.controller');
const productCtrl = require('../controllers/product.controller');
const { adminOnly } = require('../middleware/admin.middleware');

// Mounted at /api/admin
const router = express.Router();

// admin account
router.post('/register', ctx.wrap(adminCtrl.register)); // open only while no admin exists, after that admin JWT needed
router.post('/login', ctx.wrap(adminCtrl.login));
router.get('/me', adminOnly, ctx.wrap(adminCtrl.me));
router.get('/admins', adminOnly, ctx.wrap(adminCtrl.listAdmins));

// dashboard
router.get('/stats', adminOnly, ctx.wrap(statsCtrl.stats));

// product catalog: this is where admins add the data customers see
router.get('/products', adminOnly, ctx.wrap(productCtrl.listAdmin));
router.post('/products', adminOnly, ctx.wrap(productCtrl.create));
router.patch('/products/:id', adminOnly, ctx.wrap(productCtrl.update));
router.delete('/products/:id', adminOnly, ctx.wrap(productCtrl.remove));

module.exports = router;
