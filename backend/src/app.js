import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import { config } from './config/env.js';
import routes from './routes/index.js';
import { apiLimiter } from './middleware/rateLimiters.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { storageProvider, uploadRoot } from './services/storage.service.js';
import { registerChatListeners } from './services/chat.listeners.js';
import { registerAiListeners } from './services/ai.listeners.js';
import { registerNotificationListeners } from './services/notification.listeners.js';

export const createApp = () => {
  registerChatListeners(); // Module 4 events → chat system messages (idempotent)
  registerAiListeners(); // Module 4 events → recommendation signals
  registerNotificationListeners(); // Module 8: request/chat/review/listing events → persistent notifications
  const app = express();
  if (config.TRUST_PROXY) app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'same-site' },
      contentSecurityPolicy: {
        directives: { 'img-src': ["'self'", 'data:', 'blob:', 'https://res.cloudinary.com'] },
      },
    }),
  );
  app.use(
    cors({
      origin(origin, cb) {
        // Allow same-origin / non-browser requests (no Origin header) and configured frontends only.
        if (!origin || config.corsOrigins.includes(origin)) return cb(null, true);
        return cb(null, false);
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    }),
  );
  app.use(express.json({ limit: '100kb' }));
  app.use(express.urlencoded({ extended: false, limit: '100kb' }));
  app.use(cookieParser());
  if (!config.isTest) app.use(morgan(config.isProduction ? 'combined' : 'dev'));

  if (storageProvider === 'LOCAL') {
    app.use('/uploads', express.static(uploadRoot, { fallthrough: false, maxAge: '7d', index: false }));
  }

  app.use('/api', apiLimiter, routes);
  const distDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../frontend/dist');
  if (config.isProduction && fs.existsSync(distDir)) {
    app.use(express.static(distDir, { index: false, maxAge: '1h' }));
    app.get(/^\/(?!api\/|uploads\/|socket\.io\/).*/, (_req, res) => res.sendFile(path.join(distDir, 'index.html')));
  }
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
};
