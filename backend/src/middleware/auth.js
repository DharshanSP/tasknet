import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { asyncHandler } from '../utils/asyncHandler.js';

/** Issues a signed JWT whose subject is the user id. */
export function signToken(userId) {
  return jwt.sign({ sub: userId.toString() }, env.jwtSecret, { expiresIn: env.jwtExpiresIn });
}

function getBearerToken(req) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token || null;
}

/**
 * Verifies the bearer token and loads the current user from the database so
 * usernames are always fresh. Returns null for missing/invalid tokens.
 */
async function resolveUser(req) {
  const token = getBearerToken(req);
  if (!token) return null;

  const payload = jwt.verify(token, env.jwtSecret);
  if (!payload || typeof payload !== 'object' || !payload.sub) return null;

  const user = await User.findById(payload.sub).select('name username email');
  if (!user) return null;

  return {
    id: user._id.toString(),
    name: user.name,
    username: user.username,
    email: user.email,
  };
}

/** Rejects the request with 401 unless a valid bearer token is present. */
export const requireAuth = asyncHandler(async (req, res, next) => {
  try {
    const user = await resolveUser(req);
    if (!user) return res.status(401).json({ message: 'Please log in to continue' });
    req.user = user;
    return next();
  } catch {
    return res.status(401).json({ message: 'Session expired. Please log in again.' });
  }
});

/** Attaches req.user when a valid token is present; otherwise continues anonymously. */
export const optionalAuth = asyncHandler(async (req, _res, next) => {
  try {
    const user = await resolveUser(req);
    if (user) req.user = user;
  } catch {
    // Invalid/expired tokens are ignored on public endpoints.
  }
  return next();
});
