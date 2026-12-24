#!/usr/bin/env node
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { exec } = require('child_process');

const APP_ROOT = __dirname;
const DEFAULT_PORT = 18321;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

function parseArgs(argv) {
  let rootDir = path.join(os.homedir(), '.gemini');
  let port = DEFAULT_PORT;
  let autoOpen = true;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--no-open') autoOpen = false;
    else if (a === '--port' && argv[i + 1]) port = parseInt(argv[++i], 10) || DEFAULT_PORT;
    else if (!a.startsWith('-')) rootDir = path.resolve(a);
  }
  return { rootDir, port, autoOpen };
}

function discoverStores(rootDir) {
  const stores = [];
  if (!fs.existsSync(rootDir)) return stores;

  const directDb = path.join(rootDir, 'conversation_summaries.db');
  if (fs.existsSync(directDb) && fs.statSync(directDb).isFile()) {
    const name = path.basename(rootDir);
    stores.push({ name, type: /cli/i.test(name) ? 'CLI' : 'IDE', dir: rootDir });
    return stores;
  }

  const known = ['antigravity-cli', 'antigravity'];
  for (const name of known) {
    const sub = path.join(rootDir, name);
    const db = path.join(sub, 'conversation_summaries.db');
    if (fs.existsSync(db) && fs.statSync(db).isFile()) {
      stores.push({ name, type: /cli/i.test(name) ? 'CLI' : 'IDE', dir: sub });
    }
  }

  if (!stores.length) {
    try {
      for (const entry of fs.readdirSync(rootDir, { withFileTypes: true })) {
        if (!entry.isDirectory() || known.includes(entry.name)) continue;
        const sub = path.join(rootDir, entry.name);
        const db = path.join(sub, 'conversation_summaries.db');
        if (fs.existsSync(db) && fs.statSync(db).isFile()) {
          stores.push({ name: entry.name, type: /cli/i.test(entry.name) ? 'CLI' : 'IDE', dir: sub });
        }
      }
    } catch (e) { /* ignore */ }
  }

  return stores;
}

function isAllowedStoreRelPath(rel) {
  const norm = rel.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!norm || norm.includes('..') || path.isAbsolute(norm)) return null;
  if (norm === 'conversation_summaries.db' || norm === 'conversation_summaries.db-wal') return norm;
  if (/^conversations\/[^/]+$/.test(norm)) return norm;
  if (/^brain\/.+/.test(norm)) return norm;
  return null;
}

function safeResolve(baseDir, relPath) {
  const resolvedBase = path.resolve(baseDir);
  const full = path.resolve(resolvedBase, relPath);
  if (full !== resolvedBase && !full.startsWith(resolvedBase + path.sep)) return null;
  return full;
}

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function openBrowser(url) {
  const cmd = process.platform === 'win32'
    ? `start "" "${url}"`
    : process.platform === 'darwin'
      ? `open "${url}"`
      : `xdg-open "${url}"`;
  exec(cmd, () => {});
}

function createServer(rootDir) {
  return http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    const pathname = decodeURIComponent(url.pathname);

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405);
      res.end('Method Not Allowed');
      return;
    }

    // API: list discovered stores
    if (pathname === '/api/stores') {
      const stores = discoverStores(rootDir);
      sendJson(res, 200, {
        rootName: path.basename(rootDir),
        rootPath: rootDir,
        stores: stores.map(s => ({ name: s.name, type: s.type })),
      });
      return;
    }

    // API: list conversation files in a store
    const convMatch = pathname.match(/^\/api\/stores\/([^/]+)\/conversations$/);
    if (convMatch) {
      const storeName = convMatch[1];
      const store = discoverStores(rootDir).find(s => s.name === storeName);
      if (!store) { sendJson(res, 404, { error: 'Store not found' }); return; }
      const convDir = path.join(store.dir, 'conversations');
      try {
        const files = fs.readdirSync(convDir, { withFileTypes: true })
          .filter(d => d.isFile())
          .map(d => d.name);
        sendJson(res, 200, { files });
      } catch (e) {
        sendJson(res, 200, { files: [] });
      }
      return;
    }

    // API: read an allowed file from a store
    const fileMatch = pathname.match(/^\/api\/stores\/([^/]+)\/file$/);
    if (fileMatch) {
      const storeName = fileMatch[1];
      const store = discoverStores(rootDir).find(s => s.name === storeName);
      if (!store) { res.writeHead(404); res.end('Store not found'); return; }
      const rel = isAllowedStoreRelPath(url.searchParams.get('path') || '');
      if (!rel) { res.writeHead(403); res.end('Forbidden path'); return; }
      const full = safeResolve(store.dir, rel);
      if (!full || !fs.existsSync(full) || !fs.statSync(full).isFile()) {
        res.writeHead(404);
        res.end('Not Found');
        return;
      }
      try {
        const buf = fs.readFileSync(full);
        const ext = path.extname(full).toLowerCase();
        res.writeHead(200, {
          'Content-Type': MIME[ext] || 'application/octet-stream',
          'Content-Length': buf.length,
          'Cache-Control': 'no-store',
        });
        res.end(req.method === 'HEAD' ? undefined : buf);
      } catch (e) {
        res.writeHead(500);
        res.end(e.message);
      }
      return;
    }

    // Static app assets
    const relAsset = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const assetFull = safeResolve(APP_ROOT, relAsset);
    if (!assetFull || !fs.existsSync(assetFull) || !fs.statSync(assetFull).isFile()) {
      res.writeHead(404);
      res.end('Not Found');
      return;
    }
    const ext = path.extname(assetFull).toLowerCase();
    const buf = fs.readFileSync(assetFull);
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Content-Length': buf.length,
      'Cache-Control': 'no-cache',
    });
    res.end(req.method === 'HEAD' ? undefined : buf);
  });
}

function start() {
  const { rootDir, port, autoOpen } = parseArgs(process.argv.slice(2));
  const server = createServer(rootDir);

  const onListening = () => {
    const addr = server.address();
    const url = `http://127.0.0.1:${addr.port}/`;
    const stores = discoverStores(rootDir);
    console.log(`Antigravity Session Viewer running at ${url}`);
    console.log(`Data root: ${rootDir}`);
    console.log(`Detected stores: ${stores.length ? stores.map(s => s.name).join(', ') : '(none)'}`);
    console.log('Press Ctrl+C to stop.');
    if (autoOpen) openBrowser(url);
  };

  server.on('error', err => {
    if (err.code === 'EADDRINUSE' && port !== 0) {
      server.listen(0, '127.0.0.1', onListening);
    } else {
      console.error('Failed to start server:', err.message);
      process.exit(1);
    }
  });

  server.listen(port, '127.0.0.1', onListening);
}

start();
