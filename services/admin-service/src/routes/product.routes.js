'use strict';
const express = require('express');
const ctx = require('../ctx');
const ctrl = require('../controllers/product.controller');

// Mounted at /api/products: read-only catalog for customers, cached in Redis.
const router = express.Router();
router.get('/', ctx.wrap(ctrl.listPublic));
router.get('/:id', ctx.wrap(ctrl.getPublic));

module.exports = router;
