import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import { env } from './config/env.js';
import authRoutes from './routes/auth.routes.js';
import postRoutes from './routes/post.routes.js';
import { errorHandler, notFound } from './middleware/error.js';

/** JSON landing response for people who open the API origin in a browser. */
function sendServiceInfo(res) {
  const frontend =
    env.clientUrls.find((origin) => origin.startsWith('https://')) || env.clientUrls[0] || null;

  res.json({
    name: 'TaskNet Social API',
    status: 'ok',
    frontend,
    health: '/api/health',
    endpoints: {
      auth: '/api/auth',
      posts: '/api/posts',
    },
  });
}

/**
 * Builds the Express application without starting a listener.
 * Kept separate from server.js so the app can be exercised in tests.
 */
export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(helmet());

  app.use(
    cors({
      origin(origin, callback) {
        // No Origin header = curl/health checks/same-origin. Otherwise allow the
        // configured frontend URLs and Vercel preview deployments.
        const allowed =
          !origin ||
          env.clientUrls.includes(origin) ||
          /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin);

        if (allowed) return callback(null, true);

        const error = new Error('Origin not allowed by CORS');
        error.status = 403;
        return callback(error);
      },
      methods: ['GET', 'POST', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    }),
  );

  // Base64 images make post payloads larger than typical JSON.
  app.use(express.json({ limit: '2mb' }));
  if (env.nodeEnv === 'development') app.use(morgan('dev'));

  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 600,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: 'Too many requests. Please try again later.' },
  });

  app.get('/', (_req, res) => {
    sendServiceInfo(res);
  });

  app.get('/api', (_req, res) => {
    sendServiceInfo(res);
  });

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', uptime: Math.round(process.uptime()) });
  });

  app.use('/api', apiLimiter);
  app.use('/api/auth', authRoutes);
  app.use('/api/posts', postRoutes);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
