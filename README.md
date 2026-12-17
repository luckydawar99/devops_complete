# DevOps Lab: multi-service Node.js project for Docker practice

A small but realistic backend made to practise Docker end to end: **4 Node.js services (user, order, payment, admin) + a background worker + MongoDB + Redis + nginx + monitoring**, all started with one command.

## Architecture

```
                    Internet / your browser
                              |
                       +--------------+      port 8080
                       |    nginx     |      reverse proxy, rate limit, JSON access log
                       +------+-------+
         /api/users           |  /api/orders          /api/payments          /api/admin + /api/products
        +---------------------+------------------+----------------+----------------+
        v                     v                                   v                  v
 +-------------+      +--------------+   HTTP (internal)   +----------------+  +---------------+
 | user-service|      | order-service|-------------------->| payment-service|  | admin-service |
 |   :3001     |      |    :3002     |                     |     :3003      |  |    :3005     |
 +------+------+      +------^-------+                     +--------^-------+  +-------+-------+
        |                    | PATCH /internal/orders/:id/status    | add job         | GET /internal/*/stats
        |                    |                                      v                 | (users/orders/payments)
        |             +------+--------+   take job            +-----------+         |
        |             |    worker     |<----------------------|   Redis   |         |
        |             |    :3004      |   queues: payments,   | cache +   |         |
        |             +------+--------+   notifications       |  queues   |         |
        v                    v                               +-----------+         v
   +----------------------------------------------------------------------+------------+
   |                              MongoDB                                             |
   |        users_db        orders_db        payments_db        admin_db             |
   |                 (one DB user per service: user_svc, order_svc, payment_svc, admin_svc) |
   +-------------------------------------------------------------------------------------------+

 Monitoring (optional profile): Prometheus :9090 -> Grafana :3000,  Dozzle (live logs) :8888
```

| Network | Who is on it | Why |
|---|---|---|
| `app-net` | nginx, services, worker, monitoring | normal traffic |
| `data-net` (internal) | services, worker, mongo, redis | nginx and the outside world cannot reach the databases |

### What happens when you create an order
1. `POST /api/orders` goes through nginx to **order-service** (JWT checked), order saved as `PENDING`.
2. order-service calls **payment-service** `POST /internal/payments` (internal token). Payment saved as `PENDING`, a job goes to the Redis queue.
3. The API answers immediately (`201`). The **worker** picks the job, "charges" the card (2 s delay, 85% success by default), saves `SUCCESS/FAILED`.
4. The worker calls order-service `PATCH /internal/orders/:id/status` (`PAID` or `PAYMENT_FAILED`), then queues an e-mail notification (simulated in the log).
5. Failed jobs are retried 3 times with exponential backoff.

### Admin service and product catalog
1. On first start the **admin-service** creates a bootstrap admin (`ADMIN_BOOTSTRAP_EMAIL` / `ADMIN_BOOTSTRAP_PASSWORD` from `.env`) in its own database `admin_db`.
2. An admin logs in at `POST /api/admin/login` and receives a JWT with `role: "admin"`. Customer tokens have no role, so they cannot use admin endpoints (403).
3. Admins add catalog **data** at `POST /api/admin/products` (name, description, price, stock, active). Update and delete exist for the same routes.
4. Customers read the catalog at `GET /api/products` (no login): only active products, cached in Redis for `PRODUCT_CACHE_TTL_SECONDS`.
5. `GET /api/admin/stats` shows one dashboard response: product counts (own DB) plus user, order-status and payment-status/revenue aggregates fetched from the other services through their `/internal/*/stats` endpoints with the shared internal token.

### Customer flow: product -> detail -> cart -> order
Open `http://localhost:8080/shop/` and log in (or register): the page lists the active catalog, opens a product detail, adds lines to the cart and checks out. Behind the curtain:
1. `GET /api/products` (public, Redis cache-aside) feeds the listing and `GET /api/products/:id` the detail dialog.
2. `POST /api/users/me/cart/items` stores each line in a Redis hash `cart:<userId>` in user-service; `PATCH`/`DELETE` change or drop lines, `DELETE /api/users/me/cart` empties it.
3. `POST /api/orders/from-cart` reads that hash, asks admin-service `GET /internal/products?ids=` for the current catalog, **prices every line server-side** (inactive products are dropped), saves the order and starts the normal payment pipeline (worker or Razorpay Checkout).
4. On success order-service deletes `cart:<userId>`, so the cart is empty exactly when it became an order; on a payment outage the cart stays for a retry.

### API (all through http://localhost:8080)
| Method | Path | Auth | Notes |
|---|---|---|---|
| POST | `/api/users/register` | no | `{name,email,password}` |
| POST | `/api/users/login` | no | returns `{token}` |
| GET | `/api/users/me` | JWT | Redis cache-aside, header `X-Cache: HIT/MISS` |
| PATCH | `/api/users/me` | JWT | `{name}`, invalidates cache |
| GET | `/api/users/me/cart` | JWT | cart lines, count and total (Redis hash `cart:<userId>`) |
| POST | `/api/users/me/cart/items` | JWT | `{productId, name, price, qty}` adds/increments a line |
| PATCH | `/api/users/me/cart/items/:productId` | JWT | `{qty}`; `qty: 0` removes the line |
| DELETE | `/api/users/me/cart/items/:productId`, `/api/users/me/cart` | JWT | remove one line / empty the cart |
| POST | `/api/orders` | JWT | `{items:[{name,qty,price}]}` |
| POST | `/api/orders/from-cart` | JWT | turns the logged-in user's cart into an order; prices come from the admin catalog, cart is emptied on success |
| GET | `/api/orders`, `/api/orders/:id` | JWT | `:id` cached 15 s |
| GET | `/api/payments`, `/api/payments/:id` | JWT | `?orderId=` filter |
| POST | `/api/payments/verify` | JWT | Razorpay signature check (razorpay mode) |
| POST | `/api/payments/webhook/razorpay` | signature | called by Razorpay |
| POST | `/api/admin/register` | open while no admin exists, admin JWT afterwards | `{name,email,password}` |
| POST | `/api/admin/login` | no | returns admin `{token}` (role `admin`) |
| GET | `/api/admin/me`, `/api/admin/admins` | admin JWT | admin profile / admin list |
| GET | `/api/admin/stats` | admin JWT | dashboard: product, user, order and payment counts (calls the other services internally) |
| GET/POST | `/api/admin/products` | admin JWT | product catalog listing / add a product `{name,description,price,stock}` |
| PATCH/DELETE | `/api/admin/products/:id` | admin JWT | update or remove a product |
| GET | `/api/products`, `/api/products/:id` | no | public catalog (active products only), Redis cache-aside, header `X-Cache: HIT/MISS` |
| GET | `/shop/` | no | storefront page: products, detail, cart, checkout (works for both payment providers) |
| GET | `/pay/` | no | small Razorpay test page |

`/internal/*` and `/metrics` exist on the services but are **not** routed by nginx.

## Payments: simulated or Razorpay

`PAYMENT_PROVIDER` in `.env` decides how payment-service works:

| Value | What happens |
|---|---|
| `simulated` (default) | worker pretends to charge the card (2 s, 85% success). No keys needed. |
| `razorpay` | real Razorpay flow in **test mode** (no real money) |

Razorpay flow (same steps as the official Standard Checkout guide):
1. `POST /api/orders` -> order-service -> payment-service creates a **Razorpay Order on the server** (`POST /v1/orders`, amount in paise, key secret never leaves the server). The API response contains `payment.razorpay = { keyId, orderId, amount, currency }`.
2. The browser opens Razorpay Checkout with that `orderId`. Customer pays.
3. Browser sends `razorpay_order_id`, `razorpay_payment_id`, `razorpay_signature` to `POST /api/payments/verify`. The server checks `HMAC_SHA256(order_id|payment_id, key_secret)`. Valid -> payment `SUCCESS`.
4. **Webhook** `POST /api/payments/webhook/razorpay` is the source of truth: signature = `HMAC_SHA256(raw body, webhook secret)`, events are de-duplicated in Redis by `x-razorpay-event-id`.
5. `finalize()` moves the payment from `PENDING` to final exactly once (atomic), then the worker syncs the order (`PAID`) and sends the notification.

Try it:
```bash
# 1. Razorpay dashboard -> Test mode -> Account & Settings -> API keys. Put them in .env:
#    PAYMENT_PROVIDER=razorpay  RAZORPAY_KEY_ID=rzp_test_...  RAZORPAY_KEY_SECRET=...  RAZORPAY_WEBHOOK_SECRET=any-string-you-choose
docker compose up -d payment-service          # recreates it with the new env
# 2. open http://localhost:8080/pay/ and pay with a Razorpay TEST card / UPI
```
Webhook without a public URL: `./scripts/fake-razorpay-webhook.sh <razorpay_order_id>` sends a correctly signed `payment.captured` event. For the real webhook, expose port 8080 with a tunnel (ngrok / cloudflared), add `https://<tunnel>/api/payments/webhook/razorpay` in Razorpay dashboard -> Webhooks, choose `payment.captured`, `order.paid`, `payment.failed`, and use the same secret as `RAZORPAY_WEBHOOK_SECRET`.

Notes: never commit keys, use `rzp_test_` keys while practising. A failed attempt (`payment.failed`) is only logged, because the customer can retry on the same Razorpay order. Expiring abandoned orders is left as a challenge.

## Quick start

Requirements: Docker Engine + Compose v2 (`docker compose version`). Works in WSL 2.

```bash
cp .env.example .env                       # secrets live here, never commit .env
docker compose up -d --build               # build 5 images and start 8 containers
docker compose ps                          # wait until everything says (healthy)
./scripts/test-flow.sh                     # shop flow end-to-end: product -> cart -> order -> payment
./scripts/test-admin-flow.sh               # admin: login, add product, stats
```
On Windows use PowerShell: `scripts\test-flow.ps1` and `scripts\test-admin-flow.ps1`.

With monitoring:
```bash
docker compose --profile monitoring up -d
# Grafana    http://localhost:3000   (admin / GRAFANA_PASSWORD from .env)
# Prometheus http://localhost:9090
# Dozzle     http://localhost:8888   (live logs of all containers)
```

Development mode (code edits reload automatically, DB ports exposed on localhost):
```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build
```

Stop:
```bash
docker compose down        # stop and remove containers, KEEP data volumes
docker compose down -v     # also delete volumes (all data gone, DB init runs again)
```

## Project layout
```
docker-compose.yml        all services, networks, volumes, healthchecks, profiles
docker-compose.dev.yml    dev override (nodemon + bind mounts)
.env.example              every setting in one place
nginx/nginx.conf          gateway config
mongo-init/init.js        creates one MongoDB user per service (first start only)
monitoring/               prometheus.yml + Grafana datasource and dashboard (provisioned)
postman/                  flow-wise Postman collection for every API in this README
services/<name>/          every service is a separate folder = a separate image/container
                          src/common.js     shared boilerplate (logger, metrics, health, auth)
                          src/ctx.js        one instance of that boilerplate for the whole process
                          src/config.js     all env vars read in one place
                          src/models/       Mongoose schemas (user, order, payment, admin, product)
                          src/controllers/  request handlers (business logic lives here)
                          src/routes/       express routers (public /api/* and token-protected /internal/*)
                          src/db/           Redis connection
                          src/queues/       BullMQ queue definitions (payment-service, worker)
                          src/services/     HTTP clients for other services (order -> payment)
                          src/app.js        builds the express app
                          src/index.js      entry point: connect DBs and listen
checkout/index.html       Razorpay test page (served by nginx at /pay/)
shop/index.html           storefront (served at /shop/): products, detail, cart, checkout
scripts/test-flow.sh      end-to-end test with curl (simulated mode)
scripts/test-admin-flow.sh admin + product catalog smoke test (bash)
scripts/*.ps1             the same smoke tests for Windows PowerShell
scripts/verify-static.cjs checks the whole stack without Docker (requires, deps, env vars, nginx routes)
scripts/fake-razorpay-webhook.sh   sends a signed fake webhook
docs/PRACTICE.md          guided Docker exercises  <-- start here
```

## Docker ideas used in this project
Multi-stage Dockerfile (dev and prod targets) | non-root user | `.dockerignore` | HEALTHCHECK and `depends_on: service_healthy` | named volumes | two networks (one `internal`) | env vars with required-variable checks (`${VAR:?msg}`) | profiles | resource limits | `init: true` | log rotation | graceful shutdown on SIGTERM | scaling the worker | compose override files | image tags (`devops-lab/user-service:1.0`).

## Troubleshooting
| Symptom | Fix |
|---|---|
| `set JWT_SECRET in .env` error | you forgot `cp .env.example .env` |
| `port is already allocated` | change `NGINX_PORT` in `.env` |
| services keep logging "mongo not ready" | normal for the first ~30 s, MongoDB is running its init script |
| `Authentication failed` on Mongo | passwords in `.env` changed after first start. Init runs only once: `docker compose down -v` and start again |
| container `Exited (137)` | out of memory (limit is 256 MB per service) or killed. Check `docker inspect <name> --format '{{.State.OOMKilled}}'` |
| `docker.sock` permission error in Dozzle | run Docker commands with a user in the `docker` group |

Practice project only: passwords in `.env.example` are weak on purpose, the single MongoDB has no replica set, Redis is used for both cache and queues (use separate instances in production).
