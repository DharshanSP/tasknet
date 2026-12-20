import bcrypt from 'bcryptjs';
import { User } from '../models/User.js';
import { signToken } from '../middleware/auth.js';

const BCRYPT_ROUNDS = 10;

/** POST /api/auth/signup — creates an account and returns a JWT. */
export async function signup(req, res) {
  const { name, username, email, password } = req.body;

  const existing = await User.findOne({ $or: [{ email }, { username }] }).select('email username');
  if (existing) {
    const field = existing.email === email ? 'Email' : 'Username';
    return res.status(409).json({ message: `${field} is already registered` });
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const user = await User.create({ name, username, email, passwordHash });

  return res.status(201).json({
    token: signToken(user._id),
    user: user.toPublicJSON(),
  });
}

/** POST /api/auth/login — accepts email or username plus password. */
export async function login(req, res) {
  const { email, username, password } = req.body;
  const query = email ? { email } : { username };

  const user = await User.findOne(query).select('+passwordHash');
  if (!user) {
    return res.status(401).json({ message: 'Invalid email/username or password' });
  }

  const matches = await bcrypt.compare(password, user.passwordHash);
  if (!matches) {
    return res.status(401).json({ message: 'Invalid email/username or password' });
  }

  return res.json({
    token: signToken(user._id),
    user: user.toPublicJSON(),
  });
}

/** GET /api/auth/me — returns the authenticated user's public profile. */
export async function me(req, res) {
  const user = await User.findById(req.user.id);
  if (!user) return res.status(404).json({ message: 'User not found' });
  return res.json({ user: user.toPublicJSON() });
}
