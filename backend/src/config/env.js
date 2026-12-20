import dotenv from 'dotenv';

dotenv.config();

const isProduction = process.env.NODE_ENV === 'production';

/**
 * Reads an environment variable, falling back to a development default.
 * In production, missing required variables fail fast at startup.
 */
function readEnv(name, fallback) {
  const value = process.env[name];
  if (value) return value;
  if (isProduction) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return fallback;
}

export const env = Object.freeze({
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction,
  port: Number(process.env.PORT) || 5000,
  mongoUri: readEnv('MONGODB_URI', ''),
  jwtSecret: readEnv('JWT_SECRET', 'tasknet-dev-secret-change-me'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  clientUrls: (
    process.env.CLIENT_URL ||
    'http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173'
  )
    .split(',')
    .map((url) => url.trim().replace(/\/$/, ''))
    .filter(Boolean),
});
