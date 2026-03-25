const express  = require('express');
const router   = express.Router();
const bcrypt   = require('bcryptjs');
const jwt      = require('jsonwebtoken');
const { getDb, saveDb, all, get, run } = require('../db');

const JWT_SECRET  = process.env.JWT_SECRET || 'movie-recommender-secret-key';
const JWT_EXPIRES = '30d';

// ── POST /api/auth/register ───────────────────────────────────────────────────
router.post('/register', async (req, res) => {
  const db = await getDb();
  const { username, password } = req.body;

  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password required' });
  }
  if (username.length < 3) {
    return res.status(400).json({ error: 'Username must be at least 3 characters' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters' });
  }

  const existing = get(db, 'SELECT id FROM users WHERE username = ?', [username]);
  if (existing) {
    return res.status(409).json({ error: 'Username already taken' });
  }

  const password_hash = await bcrypt.hash(password, 10);

  const result = run(db, `
    INSERT INTO users (username, password_hash) VALUES (?, ?)
  `, [username, password_hash]);

  saveDb();

  const userId = result.lastInsertRowid;
  const token = jwt.sign({ userId, username }, JWT_SECRET, { expiresIn: JWT_EXPIRES });

  res.json({ token, user: { id: userId, username, is_private: 0 } });
});

// ── POST /api/auth/login ──────────────────────────────────────────────────────
router.post('/login', async (req, res) => {
  const db = await getDb();
  const { username, password } = req.body;

  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password required' });
  }

  const user = get(db, 'SELECT * FROM users WHERE username = ?', [username]);
  if (!user) {
    return res.status(401).json({ error: 'Invalid username or password' });
  }

  const valid = await bcrypt.compare(password, user.password_hash);
  if (!valid) {
    return res.status(401).json({ error: 'Invalid username or password' });
  }

  const token = jwt.sign(
    { userId: user.id, username: user.username },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES }
  );

  res.json({
    token,
    user: { id: user.id, username: user.username, is_private: user.is_private }
  });
});

// ── GET /api/auth/me ──────────────────────────────────────────────────────────
router.get('/me', authenticateToken, async (req, res) => {
  const db = await getDb();
  const user = get(db, 'SELECT id, username, is_private, created_at FROM users WHERE id = ?', [req.user.userId]);
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json(user);
});

// ── PATCH /api/auth/privacy ───────────────────────────────────────────────────
router.patch('/privacy', authenticateToken, async (req, res) => {
  const db = await getDb();
  const { is_private } = req.body;
  run(db, 'UPDATE users SET is_private = ? WHERE id = ?', [is_private ? 1 : 0, req.user.userId]);
  saveDb();
  res.json({ success: true });
});

// ── Middleware: verify JWT token ──────────────────────────────────────────────
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Login required' });
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (e) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

module.exports = { router, authenticateToken };
