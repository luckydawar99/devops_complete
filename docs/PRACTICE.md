# Docker practice guide

Do these in order. Each block says what you learn. Run commands from the project root.
Use `docker compose ...` (project name is `devops-lab`, containers are named `devops-lab-<service>-1`).

## Part 1: Day 16 (why containers, image vs container)
1. Start the stack and look around:
   ```bash
   cp .env.example .env && docker compose up -d --build
   docker compose ps          # 8 containers, healthy
   docker images | grep devops-lab    # 5 images you built
   ```
   Question: which of these are images and which are containers? (images: `docker images`, containers: `docker ps`)
2. Same image, two containers:
   ```bash
   docker compose up -d --scale worker=2
   docker compose ps worker   # one image, two running containers
   docker compose up -d --scale worker=1
   ```
3. Write down 5 differences between this stack and running 8 virtual machines.

## Part 2: Day 17 (images, logs, exec, volumes)
4. Logs:
   ```bash
   docker compose logs -f nginx          # JSON access log
   docker compose logs -f worker         # job processing
   docker compose logs --since 5m user-service
   ```
5. Go inside a container:
   ```bash
   docker compose exec user-service sh
     id                       # not root (uid=1000 node)
     wget -qO- http://order-service:3002/health    # Docker DNS: service name = host name
     exit
   docker compose exec mongo mongosh -u root -p rootpass123 --authenticationDatabase admin --eval "show dbs"
   docker compose exec redis redis-cli -a redispass123 --no-auth-warning keys '*'
   ```
6. Inspect:
   ```bash
   docker inspect devops-lab-user-service-1 --format '{{json .State.Health}}'
   docker stats --no-stream
   docker history devops-lab/user-service:1.0
   docker image ls devops-lab/user-service
   ```
7. **Data survives, containers do not:**
   ```bash
   ./scripts/test-flow.sh                       # creates a user and an order
   docker compose down                          # containers gone
   docker compose up -d                         # new containers, same data (volume mongo_data)
   docker volume ls | grep devops-lab
   docker compose down -v                       # now the data is gone too
   ```
8. Check that databases are not reachable from outside: `curl localhost:27017` fails, nginx is the only entry. Compare with the dev override, which publishes the DB ports.

## Part 3: Day 18 (Dockerfile)
9. Read `services/user-service/Dockerfile`: which line is cached when only `src/index.js` changes? Prove it: edit a comment in `src/index.js` and run `docker compose build user-service`. The `npm ci` step shows `CACHED`.
10. Compare image sizes of `--target dev` and `--target prod`:
    ```bash
    docker build -t tmp/user:dev  --target dev  services/user-service
    docker build -t tmp/user:prod --target prod services/user-service
    docker images tmp/user
    ```
11. Remove `.dockerignore` temporarily, rebuild, and watch the build context size grow (`node_modules` gets sent). Restore it.
12. Change the base image to `node:20` (not alpine) and compare size. Then change it back.

## Part 4: networking, env, failure handling
13. Everything goes through nginx:
    ```bash
    curl localhost:8080/
    curl -i localhost:8080/internal/orders/x/status   # 404: internal routes are not exposed
    curl -i localhost:8080/metrics                    # 404
    ```
14. **Break things on purpose:**
    ```bash
    docker compose stop payment-service
    ./scripts/test-flow.sh          # order ends as PAYMENT_ERROR (502)
    docker compose start payment-service
    docker compose stop redis       # users/me still works? (cache is optional), orders/payments queue fails
    docker compose start redis
    docker compose kill -s SIGKILL order-service   # restart policy brings it back
    docker compose ps
    ```
15. Failing payments and retries: set `PAYMENT_SUCCESS_RATE=0.3` in `.env`, run `docker compose up -d worker`, create several orders and watch `PAYMENT_FAILED` appear.
16. Throughput: set `PAYMENT_PROCESSING_MS=3000`, create 20 orders in a loop, then scale: `docker compose up -d --scale worker=4` and watch how quickly the queue drains.
    ```bash
    for i in $(seq 1 20); do curl -s -X POST localhost:8080/api/orders -H 'content-type: application/json' -H "authorization: Bearer $TOKEN" -d '{"items":[{"name":"X","qty":1,"price":10}]}' >/dev/null; done
    ```
17. Trace one request through all services using the request id:
    ```bash
    curl -i localhost:8080/api/users/me -H "authorization: Bearer $TOKEN"    # note x-request-id
    docker compose logs | grep <that-id>
    ```
18. Resource limits: add `mem_limit` of `20m` to `order-service` temporarily and watch it get OOM-killed (`docker inspect ... .State.OOMKilled`).

## Part 5: monitoring
19. `docker compose --profile monitoring up -d`, open Grafana (3000), dashboard **DevOps Lab: services**. Run `test-flow.sh` in a loop and watch requests, p95 latency, worker jobs and cache hit ratio move.
20. In Prometheus (9090) try: `sum by (service) (rate(http_request_duration_seconds_count[1m]))` and `up`.
21. Open Dozzle (8888), filter by container, and follow `worker` while creating orders.
22. Stop `order-service` and see `up{job="order-service"}` drop to 0.

## Part 6: development workflow and registry
23. `docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build`, edit a route in `src/index.js`, save, and watch nodemon restart the process inside the container.
24. Tag and (optionally) push to Docker Hub:
    ```bash
    docker tag devops-lab/user-service:1.0 YOUR_DOCKERHUB_USER/user-service:1.0
    docker login && docker push YOUR_DOCKERHUB_USER/user-service:1.0
    ```
25. Clean up: `docker compose down -v --rmi local` then `docker system df` and `docker system prune`.

## Part 7: Razorpay (test mode)
26. Set `PAYMENT_PROVIDER=razorpay` and your TEST keys in `.env`. Run `docker compose up -d payment-service` and check `docker compose logs payment-service | grep provider`. Which container was recreated, and why did only that one change? (`docker compose ps`)
27. Open `http://localhost:8080/pay/`, pay with a test card, and watch `docker compose logs -f payment-service worker` while the order goes `PENDING` -> `PAID`.
28. Break the signature: call `POST /api/payments/verify` with a wrong `razorpay_signature` and see `400 invalid signature`.
29. Run `./scripts/fake-razorpay-webhook.sh <razorpay_order_id> evt_1` twice. The second call answers `duplicate event ignored`. Look at the key in Redis: `docker compose exec redis redis-cli -a redispass123 --no-auth-warning keys 'rzp:*'`.
30. Remove `RAZORPAY_KEY_SECRET` from `.env` and recreate payment-service. The container should exit with a clear error. Why is failing fast better than starting broken?
31. Put keys in `.env` only, then run `docker compose config | grep RAZORPAY` and `docker inspect <payment container> | grep RAZORPAY`. Anyone with Docker access can read env vars: that is why real projects use Docker/Kubernetes secrets or a secret manager.

## Challenges (build on your own)
- Expire abandoned Razorpay payments after 30 minutes with a delayed BullMQ job and mark the order `PAYMENT_FAILED`.
- Add refunds (`POST /v1/payments/:id/refund`) as a new internal endpoint.
- Add a **`notification-service`** as a new container (own folder, Dockerfile, compose entry) that consumes the `notifications` queue instead of the worker.
- Add a **healthcheck** and `restart` policy for nginx upstream failures; add **HTTPS** on nginx with a self-signed certificate mounted as a volume.
- Replace the single MongoDB with a 3-node replica set.
- Add a **GitHub Actions** workflow that builds the 4 images and runs `scripts/test-flow.sh` against `docker compose up -d`.
- Add Redis `maxmemory` for a **separate cache** instance, keep the queue instance on `noeviction`.
