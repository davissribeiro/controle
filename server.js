import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.join(__dirname, 'dist');

function loadFirebaseAuthDomain() {
  try {
    const raw = fs.readFileSync(
      path.join(__dirname, 'firebase-applet-config.json'),
      'utf-8',
    );
    const parsed = JSON.parse(raw);
    return typeof parsed?.authDomain === 'string' ? parsed.authDomain : '';
  } catch {
    return '';
  }
}

const FIREBASE_AUTH_DOMAIN = loadFirebaseAuthDomain();

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.apk': 'application/vnd.android.package-archive',
};

function proxyFirebaseAuth(req, res, reqUrl) {
  const upstreamHeaders = { ...req.headers };
  delete upstreamHeaders.host;
  delete upstreamHeaders.connection;
  upstreamHeaders.host = FIREBASE_AUTH_DOMAIN;

  const proxyReq = https.request(
    {
      hostname: FIREBASE_AUTH_DOMAIN,
      port: 443,
      path: `${reqUrl.pathname}${reqUrl.search}`,
      method: req.method,
      headers: upstreamHeaders,
    },
    (proxyRes) => {
      const headers = { ...proxyRes.headers };
      delete headers.connection;
      delete headers['transfer-encoding'];
      if (Array.isArray(headers['set-cookie'])) {
        headers['set-cookie'] = headers['set-cookie'].map((cookie) =>
          cookie.replace(/;\s*Domain=[^;]+/gi, ''),
        );
      }
      res.writeHead(proxyRes.statusCode || 502, headers);
      proxyRes.pipe(res);
    },
  );

  proxyReq.on('error', () => {
    if (!res.headersSent) {
      res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' });
    }
    res.end('Auth proxy error');
  });

  req.pipe(proxyReq);
}

function sendFile(res, filePath, cacheControl, extraHeaders = {}) {
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';

  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }

    res.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': cacheControl,
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      ...extraHeaders,
    });
    res.end(content);
  });
}

const server = http.createServer((req, res) => {
  const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

  if (reqUrl.pathname === '/healthz') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: true }));
    return;
  }

  if (reqUrl.pathname.startsWith('/__/') && FIREBASE_AUTH_DOMAIN) {
    proxyFirebaseAuth(req, res, reqUrl);
    return;
  }

  if (reqUrl.pathname === '/downloads/controle.apk') {
    const apkPath = path.join(__dirname, 'downloads', 'controle.apk');
    sendFile(res, apkPath, 'public, max-age=300', {
      'Content-Disposition': 'attachment; filename="Controle.apk"',
    });
    return;
  }

  const safePath = path
    .normalize(decodeURIComponent(reqUrl.pathname))
    .replace(/^(\.\.[/\\])+/, '');
  let targetPath = path.join(distDir, safePath === '/' ? 'index.html' : safePath);

  if (!targetPath.startsWith(distDir)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  fs.stat(targetPath, (err, stats) => {
    if (!err && stats.isFile()) {
      const isHashedAsset = targetPath.includes(`${path.sep}assets${path.sep}`);
      const cache = isHashedAsset
        ? 'public, max-age=31536000, immutable'
        : 'no-cache, must-revalidate';
      sendFile(res, targetPath, cache);
      return;
    }

    // SPA fallback to index.html for client-side routes
    const indexPath = path.join(distDir, 'index.html');
    sendFile(res, indexPath, 'no-cache, must-revalidate');
  });
});

const port = Number(process.env.PORT || 8080);
const host = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';

server.listen(port, host, () => {
  console.log(`Controle disponível em http://localhost:${port}`);
});
