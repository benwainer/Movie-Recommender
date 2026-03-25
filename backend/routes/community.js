const express = require('express');
const router  = express.Router();
const { getDb, all, get } = require('../db');

// ── GET /api/community/feed ───────────────────────────────────────────────────
router.get('/feed', async (req, res) => {
  const db = await getDb();
  const rows = all(db, `
    SELECT
      u.username,
      u.id as user_id,
      m.title,
      m.year,
      m.genre,
      m.imdb_rating,
      m.country,
      m.poster_path,
      w.marked_at
    FROM watched w
    JOIN users u ON u.id = w.user_id
    JOIN movies m ON m.id = w.movie_id
    WHERE u.is_private = 0
    AND w.reason = 'watched'
    ORDER BY w.marked_at DESC
    LIMIT 50
  `);

  const feed = rows.map(r => ({
    ...r,
    poster: r.poster_path ? `https://image.tmdb.org/t/p/w200${r.poster_path}` : null,
  }));

  res.json(feed);
});

// ── GET /api/community/users ──────────────────────────────────────────────────
router.get('/users', async (req, res) => {
  const db = await getDb();
  const rows = all(db, `
    SELECT
      u.id,
      u.username,
      u.created_at,
      COUNT(w.id) as watched_count
    FROM users u
    LEFT JOIN watched w ON w.user_id = u.id AND w.reason = 'watched'
    WHERE u.is_private = 0
    GROUP BY u.id
    ORDER BY watched_count DESC
  `);
  res.json(rows);
});

// ── GET /api/community/user/:username ─────────────────────────────────────────
router.get('/user/:username', async (req, res) => {
  const db = await getDb();
  const user = get(db, 'SELECT id, username, is_private FROM users WHERE username = ?', [req.params.username]);
  if (!user) return res.status(404).json({ error: 'User not found' });
  if (user.is_private) return res.status(403).json({ error: 'This user has a private profile' });

  const watched = all(db, `
    SELECT m.title, m.year, m.genre, m.imdb_rating, m.country, m.poster_path, w.marked_at
    FROM watched w
    JOIN movies m ON m.id = w.movie_id
    WHERE w.user_id = ? AND w.reason = 'watched'
    ORDER BY w.marked_at DESC
  `, [user.id]);

  res.json({
    user: { id: user.id, username: user.username },
    watched: watched.map(r => ({
      ...r,
      poster: r.poster_path ? `https://image.tmdb.org/t/p/w200${r.poster_path}` : null,
    })),
  });
});

module.exports = router;
