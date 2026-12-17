'use strict';
// Shared boilerplate (logger, metrics, health, errors, graceful shutdown).
// Each service keeps its own copy so every service stays a fully independent Docker image.
const crypto = require('crypto');
const express = require('express');
const mongoose = require('mongoose');
const Redis = require('ioredis');
const jwt = require('jsonwebtoken');
const pino = require('pino');
const pinoHttp = require('pino-http');
const client = require('prom-client');

module.exports = (service) => {
  const logger = pino({ level: process.env.LOG_LEVEL || 'info', base: { service } });
  client.register.setDefaultLabels({ service });
  client.collectDefaultMetrics();
  const httpDuration = new client.Histogram({
    name: 'http_request_duration_seconds',
    help: 'HTTP request duration in seconds',
    labelNames: ['method', 'route', 'status'],
    buckets: [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2, 5],
  });

  const need = (k) => {
    const v = process.env[k];
    if (!v) { logger.fatal(`missing required env var ${k}`); process.exit(1); }
    return v;
  };
  const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function createApp(health) {
    const app = express();
    app.disable('x-powered-by');
    app.use(express.json({ limit: '100kb', verify: (req, res, buf) => { req.rawBody = buf; } })); // rawBody is needed to verify webhook signatures
    app.use(pinoHttp({
      logger,
      // reuse the id nginx created, so one request can be traced across services
      genReqId: (req, res) => {
        const id = req.headers['x-request-id'] || crypto.randomUUID();
        res.setHeader('x-request-id', id);
        return id;
      },
      autoLogging: { ignore: (req) => req.url === '/health' || req.url === '/metrics' },
    }));
    app.use((req, res, next) => {
      const end = httpDuration.startTimer();
      res.on('finish', () => end({
        method: req.method,
        route: req.route ? (req.baseUrl || '') + req.route.path : 'unmatched',
        status: res.statusCode,
      }));
      next();
    });
    app.get('/health', async (req, res) => {
      const checks = await health();
      const ok = Object.values(checks).every(Boolean);
      res.status(ok ? 200 : 503).json({ status: ok ? 'ok' : 'degraded', checks });
    });
    app.get('/metrics', async (req, res) => {
      res.set('Content-Type', client.register.contentType);
      res.end(await client.register.metrics());
    });
    return app;
  }

  function finish(app) {
    app.use((req, res) => res.status(404).json({ error: 'not found' }));
    // eslint-disable-next-line no-unused-vars
    app.use((err, req, res, next) => {
      if (err.status && err.status < 500) return res.status(err.status).json({ error: err.message });
      (req.log || logger).error({ err }, 'unhandled error');
      res.status(500).json({ error: 'internal server error' });
    });
  }

  function serve(app, port, cleanup = async () => {}) {
    const server = app.listen(port, '0.0.0.0', () => logger.info({ port }, 'listening'));
    const stop = (sig) => {
      logger.info({ sig }, 'shutting down gracefully');
      setTimeout(() => process.exit(1), 8000).unref();
      server.close(async () => {
        try { await cleanup(); } catch (e) { logger.error({ err: e.message }, 'cleanup failed'); }
        process.exit(0);
      });
      server.closeIdleConnections();
    };
    process.on('SIGTERM', () => stop('SIGTERM'));
    process.on('SIGINT', () => stop('SIGINT'));
  }

  // MongoDB may still be starting (first boot runs init scripts), so retry.
  async function connectMongo(uri) {
    for (let i = 1; i <= 20; i++) {
      try {
        await mongoose.connect(uri, { serverSelectionTimeoutMS: 3000 });
        logger.info('mongo connected');
        return;
      } catch (e) {
        logger.warn({ attempt: i, err: e.message }, 'mongo not ready, retrying in 3s');
        await sleep(3000);
      }
    }
    throw new Error('mongo unavailable');
  }

  function makeRedis(url, opts = {}) {
    const r = new Redis(url, opts);
    r.on('error', (e) => logger.error({ err: e.message }, 'redis error'));
    return r;
  }

  const auth = (secret) => (req, res, next) => {
    const h = req.headers.authorization || '';
    const token = h.startsWith('Bearer ') ? h.slice(7) : null;
    if (!token) return res.status(401).json({ error: 'missing bearer token' });
    try { req.user = jwt.verify(token, secret); } catch { return res.status(401).json({ error: 'invalid or expired token' }); }
    next();
  };

  const internal = (token) => (req, res, next) => {
    const got = Buffer.from(String(req.headers['x-internal-token'] || ''));
    const want = Buffer.from(token);
    if (got.length !== want.length || !crypto.timingSafeEqual(got, want)) return res.status(403).json({ error: 'forbidden' });
    next();
  };

  return { logger, client, mongoose, need, wrap, sleep, createApp, finish, serve, connectMongo, makeRedis, auth, internal };
};
