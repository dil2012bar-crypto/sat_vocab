const path = require('node:path');
const http = require('node:http');
const express = require('express');
const { HOST, STUDENT_PORT, ADMIN_PORT, ROOT_DIR } = require('./src/config');
const { getDb } = require('./src/db');
const { createStudentRouter } = require('./src/studentRoutes');
const { createAdminRouter } = require('./src/adminRoutes');

function applyCors(app) {
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    res.setHeader('Access-Control-Allow-Origin', origin || '*');
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') {
      return res.status(204).end();
    }
    return next();
  });
}

function applySecurityHeaders(app) {
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'same-origin');
    next();
  });
}

function attachErrorHandler(app, label) {
  app.use((err, _req, res, _next) => {
    console.error(`[${label}] Unhandled error:`, err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Serverda kutilmagan xatolik yuz berdi.' });
    }
  });
}

function createStudentApp() {
  const app = express();
  applyCors(app);
  applySecurityHeaders(app);
  app.use(express.json({ limit: '2mb' }));
  app.use(express.text({ type: 'text/plain', limit: '64kb' }));

  app.use('/api', createStudentRouter());

  const publicDir = path.join(ROOT_DIR, 'public-student');
  app.use(express.static(publicDir, { extensions: ['html'] }));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(publicDir, 'index.html'));
  });

  attachErrorHandler(app, 'StudentApp');
  return app;
}

function createAdminApp() {
  const app = express();
  applyCors(app);
  applySecurityHeaders(app);
  app.use(express.json({ limit: '10mb' }));

  app.use('/api/admin', createAdminRouter());

  const publicDir = path.join(ROOT_DIR, 'public-admin');
  app.use(express.static(publicDir, { extensions: ['html'] }));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(publicDir, 'index.html'));
  });

  attachErrorHandler(app, 'AdminApp');
  return app;
}

function startServers() {
  // Initialize DB & seed before opening sockets
  getDb();

  const studentServer = http.createServer(createStudentApp());
  const adminServer = http.createServer(createAdminApp());

  const listenWithFallback = (server, port, label) => {
    server.on('error', (err) => {
      if ((err.code === 'EAFNOSUPPORT' || err.code === 'EADDRNOTAVAIL' || err.code === 'EINVAL') && HOST === '::') {
        server.listen({ port, host: '0.0.0.0' }, () => {
          console.log(`[${label}] Live (IPv4) at http://localhost:${port}`);
        });
        return;
      }
      if (err.code === 'EADDRINUSE') {
        console.error(`[${label}] Port ${port} is already in use. Exiting duplicate instance.`);
        process.exit(0);
      }
      console.error(`[${label}] Server error:`, err);
      process.exit(1);
    });

    const opts = HOST === '::'
      ? { port, host: '::', ipv6Only: false }
      : { port, host: HOST };

    server.listen(opts, () => {
      console.log(`[${label}] Live at http://localhost:${port}`);
    });
  };

  listenWithFallback(studentServer, STUDENT_PORT, 'Student Portal');
  listenWithFallback(adminServer, ADMIN_PORT, 'Admin Studio');

  const shutdown = (signal) => {
    console.log(`\nReceived ${signal}, closing servers...`);
    studentServer.close();
    adminServer.close();
    setTimeout(() => process.exit(0), 500).unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  return { studentServer, adminServer };
}

if (require.main === module) {
  startServers();
}

module.exports = { startServers };
