const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.argv[2]) || 4190;
const DIR = path.resolve(process.argv[3] || '.');
const BASE_PATH = (process.argv[4] || '').replace(/\/+$/, '');

const CACHE_IMMUTABLE = new Set(['.wasm', '.js', '.css', '.png', '.jpg', '.svg', '.woff2']);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.wasm': 'application/wasm',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

function contentType(file) {
  return MIME_TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream';
}

function isFile(file) {
  try {
    return fs.statSync(file).isFile();
  } catch {
    return false;
  }
}

function resolvePath(url) {
  let decoded;
  try {
    decoded = decodeURIComponent(url.split('?')[0]);
  } catch {
    return null;
  }
  if (BASE_PATH && decoded.startsWith(BASE_PATH + '/')) {
    decoded = decoded.slice(BASE_PATH.length);
  }
  const full = path.resolve(DIR, decoded.replace(/^\/+/, ''));
  if (full !== DIR && !full.startsWith(DIR + path.sep)) {
    return null;
  }
  return full;
}

function streamFile(req, res, file, headers) {
  res.writeHead(200, { ...headers, 'Content-Length': fs.statSync(file).size });
  const stream = fs.createReadStream(file);
  stream.on('error', err => {
    if (!['EPIPE', 'ECONNRESET'].includes(err.code)) {
      console.error(err);
    }
    res.destroy();
  });
  stream.pipe(res);
}

const server = http.createServer((req, res) => {
  res.on('error', err => {
    if (!['EPIPE', 'ECONNRESET'].includes(err.code)) {
      console.error(err);
    }
  });

  const target = resolvePath(req.url || '/');
  const file = target && isFile(target) ? target : path.join(DIR, 'index.html');
  if (!isFile(file)) {
    res.writeHead(404);
    res.end('Not Found');
    return;
  }

  const headers = { 'Content-Type': contentType(file) };
  const acceptEncoding = req.headers['accept-encoding'] || '';
  if (/\bbr\b/.test(acceptEncoding)) {
    const brFile = file + '.br';
    if (isFile(brFile)) {
      headers['Content-Encoding'] = 'br';
      if (CACHE_IMMUTABLE.has(path.extname(file).toLowerCase())) {
        headers['Cache-Control'] = 'public, max-age=86400, immutable';
      }
      streamFile(req, res, brFile, headers);
      return;
    }
  }
  streamFile(req, res, file, headers);
});

server.listen(PORT, () => {
  console.log(`SPA server on port ${PORT}, directory=${DIR}, base=${BASE_PATH || '/'}`);
});
