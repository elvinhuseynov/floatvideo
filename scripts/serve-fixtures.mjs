#!/usr/bin/env node
// Minimal static server for tests/fixtures. Loopback only; no dependencies.
// Usage: node scripts/serve-fixtures.mjs [port]   (default 4173)
import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('../tests/fixtures/', import.meta.url)));
const port = Number(process.argv[2] ?? process.env.FIXTURE_PORT ?? 4173);
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.webm': 'video/webm',
  '.mp4': 'video/mp4',
  '.json': 'application/json',
};

function handler(req, res) {
  const url = new URL(req.url ?? '/', 'http://localhost');
  let pathname = decodeURIComponent(url.pathname);
  if (pathname.endsWith('/')) pathname += 'index.html';
  const file = normalize(join(root, pathname));
  if (!file.startsWith(root)) {
    res.writeHead(403).end();
    return;
  }
  let stat;
  try {
    stat = statSync(file);
    if (!stat.isFile()) throw new Error('not a file');
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found');
    return;
  }
  const type = types[extname(file)] ?? 'application/octet-stream';
  const range = req.headers.range && /^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
  if (range) {
    const start = range[1] ? Number(range[1]) : 0;
    const end = range[2] ? Number(range[2]) : stat.size - 1;
    res.writeHead(206, {
      'content-type': type,
      'content-range': `bytes ${start}-${end}/${stat.size}`,
      'accept-ranges': 'bytes',
      'content-length': end - start + 1,
    });
    createReadStream(file, { start, end }).pipe(res);
    return;
  }
  res.writeHead(200, {
    'content-type': type,
    'content-length': stat.size,
    'accept-ranges': 'bytes',
  });
  createReadStream(file).pipe(res);
}

// Listen on both loopback addresses so http://localhost and http://127.0.0.1
// work (used as two different origins by the cross-origin iframe fixture).
for (const host of ['127.0.0.1', '::1']) {
  createServer(handler)
    .on('error', (e) => {
      if (host === '::1') return; // IPv6 loopback may be unavailable; IPv4 is enough
      console.error(e);
      process.exit(1);
    })
    .listen(port, host, () => {
      if (host === '127.0.0.1') console.log(`FloatVideo fixtures: http://127.0.0.1:${port}/`);
    });
}
