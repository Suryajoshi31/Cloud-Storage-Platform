import jwt from 'jsonwebtoken';
import User from '../models/User.js';

export function signToken(userId, sessionId) {
  return jwt.sign(
    { id: userId.toString(), sid: sessionId },
    process.env.JWT_SECRET || 'stratavault_fallback_secret',
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
}

export async function protect(req, res, next) {
  try {
    let token = null;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7);
    } else if (req.query?.token) {
      token = String(req.query.token);
    }

    if (!token) {
      return res.status(401).json({ message: 'Authentication required' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'stratavault_fallback_secret');
    const user = await User.findById(decoded.id);

    if (!user) {
      return res.status(401).json({ message: 'User account not found' });
    }

    if (user.status === 'suspended') {
      return res.status(403).json({ message: 'Account has been suspended by an administrator' });
    }

    if (decoded.sid && user.sessions?.length > 0) {
      const session = user.sessions.find((s) => s.sessionId === decoded.sid);
      if (!session) {
        return res.status(401).json({ message: 'Session was revoked from another device. Please sign in again.' });
      }
      // Periodically touch lastActiveAt (every 2 minutes)
      if (Date.now() - new Date(session.lastActiveAt).getTime() > 120000) {
        session.lastActiveAt = new Date();
        await user.save();
      }
    }

    req.user = user;
    req.sessionId = decoded.sid || null;
    next();
  } catch (error) {
    return res.status(401).json({ message: 'Invalid or expired session token' });
  }
}

export function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ message: 'Administrator privileges required' });
  }
  next();
}
