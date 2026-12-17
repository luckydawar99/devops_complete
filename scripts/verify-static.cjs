#!/usr/bin/env node
'use strict';
// Static sanity check for the whole stack, useful when Docker is not available:
//   node scripts/verify-static.js
// It proves, without starting anything:
//   1. every relative require() inside services/*/src points at a real file
//   2. every external package imported by a service is in its package.json
//   3. every ctx.need('VAR') required by a service is provided by docker-compose.yml (or .env defaults)
//   4. every nginx /api/* location matches the routes a service actually mounts
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SERVICES = fs.readdirSync(path.join(ROOT, 'services')).filter((d) => fs.existsSync(path.join(ROOT, 'services', d, 'package.json')));
const BUILTINS = new Set(['crypto', 'fs', 'path', 'http', 'https', 'url', 'util', 'os', 'events', 'stream', 'assert', 'buffer', 'child_process', 'querystring', 'zlib', 'net', 'tls', 'dns', 'readline', 'string_decoder', 'timers', 'v8', 'vm', 'worker_threads', 'node:test']);

let problems = 0;
const bad = (msg) => { problems += 1; console.log(`  FAIL ${msg}`); };
const ok = (msg) => console.log(`  ok   ${msg}`);

function walk(dir, acc = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, acc);
    else if (e.name.endsWith('.js')) acc.push(p);
  }
  return acc;
}

const composeText = fs.readFileSync(path.join(ROOT, 'docker-compose.yml'), 'utf8');
const nginxText = fs.readFileSync(path.join(ROOT, 'nginx', 'nginx.conf'), 'utf8');
const composeEnvKeys = new Set();
for (const m of composeText.matchAll(/^\s{6}([A-Z][A-Z0-9_]+):/gm)) composeEnvKeys.add(m[1]);
const nginxPrefixes = [...nginxText.matchAll(/location\s+\/api\/(\w+)/g)].map((m) => `/api/${m[1]}`);

console.log(`services: ${SERVICES.join(', ')}\n`);

for (const svc of SERVICES) {
  console.log(`# ${svc}`);
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'services', svc, 'package.json'), 'utf8'));
  const deps = new Set(Object.keys(pkg.dependencies || {}));
  const files = walk(path.join(ROOT, 'services', svc, 'src'));
  const externals = new Set();
  const mountedApi = [];

  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8');
    for (const m of src.matchAll(/require\((['"])([^'"]+)\1\)/g)) {
      const spec = m[2];
      if (spec.startsWith('.')) {
        const target = path.resolve(path.dirname(file), spec);
        const exists = ['.js', '.json', ''].some((ext) => fs.existsSync(target + ext)) ||
          (fs.existsSync(target) && fs.existsSync(path.join(target, 'index.js')));
        if (!exists) bad(`${path.relative(ROOT, file)} requires missing "${spec}"`);
      } else if (!spec.startsWith('node:') && !BUILTINS.has(spec.split('/')[0])) {
        externals.add(spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0]);
      }
    }
    for (const m of src.matchAll(/app\.use\((['"])(\/api\/[^'"]+)\1/g)) mountedApi.push(m[2]);
  }

  for (const ext of externals) {
    if (deps.has(ext)) ok(`import "${ext}" declared in package.json`);
    else bad(`${svc} imports "${ext}" but it is not in package.json dependencies`);
  }

  const configSrc = fs.readFileSync(path.join(ROOT, 'services', svc, 'src', 'config.js'), 'utf8');
  for (const m of configSrc.matchAll(/need\((['"])([A-Z0-9_]+)\1\)/g)) {
    if (composeEnvKeys.has(m[2])) ok(`env ${m[2]} provided by docker-compose.yml`);
    else bad(`${svc} needs env ${m[2]} but compose never sets it`);
  }

  for (const base of mountedApi) {
    const prefix = '/' + base.split('/').slice(1, 3).join('/');
    if (nginxPrefixes.includes(prefix)) ok(`nginx routes ${prefix} -> ${svc}`);
    else bad(`${svc} mounts ${base} but nginx has no location for ${prefix}`);
  }
  console.log('');
}

for (const loc of nginxPrefixes) {
  const svcName = loc.startsWith('/api/admin') || loc.startsWith('/api/products') ? 'admin-service'
    : { '/api/users': 'user-service', '/api/orders': 'order-service', '/api/payments': 'payment-service' }[loc];
  if (!SERVICES.includes(svcName)) bad(`nginx routes ${loc} to unknown service`);
  else ok(`nginx ${loc} -> ${svcName} exists`);
}

console.log(problems === 0 ? 'RESULT: all static checks passed' : `RESULT: ${problems} problem(s) found`);
process.exit(problems === 0 ? 0 : 1);
