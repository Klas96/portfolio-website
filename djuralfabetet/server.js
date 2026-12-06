const http = require('http');
const fs = require('fs');
const path = require('path');
const checkout = require('./api/checkout');
const webhook = require('./api/webhook');
const session = require('./api/session');
const stock = require('./api/stock');
const lager = require('./api/lager');

const root = __dirname;
const port = Number(process.env.PORT) || 4173;
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8'
};

function wrap(nodeRes) {
  return {
    status(code) {
      nodeRes.statusCode = code;
      return this;
    },
    json(body) {
      if (!nodeRes.headersSent) {
        nodeRes.setHeader('Content-Type', 'application/json; charset=utf-8');
      }
      nodeRes.end(JSON.stringify(body));
    }
  };
}

function readStream(req) {
  return new Promise(function (resolve, reject) {
    const chunks = [];
    req.on('data', function (chunk) { chunks.push(chunk); });
    req.on('end', function () { resolve(Buffer.concat(chunks)); });
    req.on('error', reject);
  });
}

function safeFile(urlPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch (err) {
    return null;
  }
  const rel = decoded.replace(/^\/+/, '');
  const file = path.resolve(root, rel);
  if (!file.startsWith(root + path.sep) && file !== root) return null;
  return file;
}

const server = http.createServer(async function (req, res) {
  try {
    const url = new URL(req.url, 'http://127.0.0.1');
    const pathname = url.pathname;

    if (pathname === '/api/checkout' || pathname === '/api/webhook' || pathname === '/api/session' || pathname === '/api/stock' || pathname === '/api/lager') {
      const raw = await readStream(req);
      const handler = pathname === '/api/checkout' ? checkout
        : pathname === '/api/webhook' ? webhook
        : pathname === '/api/session' ? session
        : pathname === '/api/stock' ? stock
        : lager;
      const wrapped = {
        method: req.method,
        url: req.url,
        headers: req.headers,
        rawBody: raw,
        body: null
      };
      if ((pathname === '/api/checkout' || pathname === '/api/lager') && raw.length) {
        try {
          wrapped.body = JSON.parse(raw.toString('utf8'));
        } catch (err) {
          const message = pathname === '/api/lager' ? 'Lagret kunde inte läsas.' : 'Kundvagnen kunde inte läsas.';
          wrap(res).status(400).json({ ok: false, message: message });
          return;
        }
      }
      await handler(wrapped, wrap(res));
      return;
    }

    let filePath = pathname === '/' ? path.join(root, 'index.html') : safeFile(pathname);
    if (!filePath) {
      res.statusCode = 400;
      res.end('Felaktig sökväg.');
      return;
    }
    if (pathname.startsWith('/namn/')) filePath = path.join(root, 'index.html');

    fs.stat(filePath, function (err, stat) {
      if (err || !stat.isFile()) {
        res.statusCode = 404;
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.end('Sidan finns inte.');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.statusCode = 200;
      res.setHeader('Content-Type', types[ext] || 'application/octet-stream');
      fs.createReadStream(filePath).pipe(res);
    });
  } catch (err) {
    console.error(err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.end('Något gick fel.');
    }
  }
});

if (require.main === module) {
  server.listen(port, '127.0.0.1', function () {
    console.log('Djuralfabetet på http://127.0.0.1:' + port);
  });
}

module.exports = server;
