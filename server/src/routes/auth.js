import express from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import ActivityLog from '../models/ActivityLog.js';
import { protect, signToken } from '../middleware/auth.js';
import { getClientIp, logActivity, parseUserAgent, pickAvatarColor } from '../utils/helpers.js';

const router = express.Router();

function createSessionRecord(req) {
  const sessionId = crypto.randomBytes(12).toString('hex');
  const { os, browser, deviceName } = parseUserAgent(req.headers['user-agent']);
  return {
    sessionId,
    deviceName,
    browser,
    os,
    ip: getClientIp(req),
    lastActiveAt: new Date(),
    createdAt: new Date(),
  };
}

// POST /api/auth/register
router.post('/register', async (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ message: 'Name, email, and password are required' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      return res.status(409).json({ message: 'An account with this email already exists' });
    }

    const passwordHash = await bcrypt.hash(String(password), 10);
    const session = createSessionRecord(req);

    // First ever registered user becomes admin if none exists; otherwise normal user
    const totalUsers = await User.countDocuments();
    const role = totalUsers === 0 ? 'admin' : 'user';

    const user = await User.create({
      name: String(name).trim(),
      email: normalizedEmail,
      password: passwordHash,
      role,
      avatarColor: pickAvatarColor(normalizedEmail),
      sessions: [session],
      lastLoginAt: new Date(),
    });

    const token = signToken(user._id, session.sessionId);

    await logActivity(req, {
      userId: user._id,
      action: 'register',
      targetType: 'user',
      targetName: user.email,
      details: `Registered new ${role} account`,
    });

    return res.status(201).json({
      token,
      sessionId: session.sessionId,
      user: user.toSafeJSON(),
    });
  } catch (error) {
    console.error('[Auth Register]', error);
    return res.status(500).json({ message: 'Failed to create account' });
  }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail }).select('+password');
    if (!user) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    if (user.status === 'suspended') {
      return res.status(403).json({ message: 'This account is suspended. Contact an administrator.' });
    }

    const valid = await bcrypt.compare(String(password), user.password);
    if (!valid) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    const session = createSessionRecord(req);
    user.sessions = [session, ...(user.sessions || [])].slice(0, 12);
    user.lastLoginAt = new Date();
    await user.save();

    const token = signToken(user._id, session.sessionId);

    await logActivity(req, {
      userId: user._id,
      action: 'login',
      targetType: 'user',
      targetName: user.email,
      details: `Signed in from ${session.deviceName}`,
    });

    return res.json({
      token,
      sessionId: session.sessionId,
      user: user.toSafeJSON(),
    });
  } catch (error) {
    console.error('[Auth Login]', error);
    return res.status(500).json({ message: 'Login failed' });
  }
});

// GET /api/auth/me
router.get('/me', protect, async (req, res) => {
  return res.json({
    user: req.user.toSafeJSON(),
    sessionId: req.sessionId,
  });
});

// PATCH /api/auth/profile
router.patch('/profile', protect, async (req, res) => {
  try {
    const { name, avatarColor } = req.body;
    if (name && String(name).trim().length >= 2) {
      req.user.name = String(name).trim().slice(0, 80);
    }
    if (avatarColor && /^#[0-9A-Fa-f]{6}$/.test(avatarColor)) {
      req.user.avatarColor = avatarColor;
    }
    await req.user.save();
    return res.json({ user: req.user.toSafeJSON() });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to update profile' });
  }
});

// PATCH /api/auth/password
router.patch('/password', protect, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword || String(newPassword).length < 6) {
      return res.status(400).json({ message: 'Valid current password and new password (min 6 chars) are required' });
    }
    const user = await User.findById(req.user._id).select('+password');
    const matches = await bcrypt.compare(String(currentPassword), user.password);
    if (!matches) {
      return res.status(400).json({ message: 'Current password is incorrect' });
    }
    user.password = await bcrypt.hash(String(newPassword), 10);
    await user.save();
    return res.json({ message: 'Password updated successfully' });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to update password' });
  }
});

// GET /api/auth/sessions — Multi-device access tracking
router.get('/sessions', protect, async (req, res) => {
  const sessions = (req.user.sessions || []).map((s) => ({
    ...s.toObject(),
    isCurrent: s.sessionId === req.sessionId,
  }));
  return res.json({ sessions });
});

// DELETE /api/auth/sessions/:sessionId — Revoke remote device session
router.delete('/sessions/:sessionId', protect, async (req, res) => {
  try {
    const { sessionId } = req.params;
    req.user.sessions = (req.user.sessions || []).filter((s) => s.sessionId !== sessionId);
    await req.user.save();
    return res.json({ message: 'Device session revoked', sessions: req.user.sessions });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to revoke session' });
  }
});

// GET /api/auth/activity — User activity pulse
router.get('/activity', protect, async (req, res) => {
  try {
    const logs = await ActivityLog.find({ user: req.user._id })
      .sort({ createdAt: -1 })
      .limit(40)
      .lean();
    return res.json({ logs });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to load activity' });
  }
});

// DELETE /api/auth/activity — Clear current user's activity history
router.delete('/activity', protect, async (req, res) => {
  try {
    const result = await ActivityLog.deleteMany({ user: req.user._id });
    return res.json({
      message: 'Activity history cleared',
      deletedCount: result.deletedCount || 0,
    });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to clear activity history' });
  }
});

export default router;
