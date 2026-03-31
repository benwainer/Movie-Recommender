const express = require('express');
const router  = express.Router();
const { getDb, saveDb, all, get, run } = require('../db');
const { authenticateToken } = require('./auth');

// Israeli rating order — used for "max rating" filtering
const IL_RATING_ORDER = { 'הכל': 1, 'PG': 2, '12': 3, '15': 4, '18': 5 };

const STREAMING_GROUPS = {
  'Netflix':           'Netflix%',
  'Disney Plus':       'Disney Plus',
  'Amazon Prime':      'Amazon Prime Video%',
  'HBO Max':           'HBO Max%',
  'Apple TV+':         'Apple TV%',
  'Hulu':              'Hulu',
  'Paramount+':        'Paramount%',
  'Peacock':           'Peacock%',
  'Starz':             'Starz%',
  'MUBI':              'MUBI%',
  'Shudder':           'Shudder%',
  'Criterion Channel': 'Criterion Channel',
};

// ── GET /api/recommend ────────────────────────────────────────────────────────
router.get('/recommend', authenticateToken, async (req, res) => {
  const db = await getDb();
  const { genre, fromYear = 1900, subgenre, maxRating } = req.query;
  const userId = req.user.userId;
  if (!genre) return res.status(400).json({ error: 'genre is required' });

  const prefRow          = get(db, "SELECT value FROM preferences WHERE key = 'max_runtime' AND user_id = ?", [userId]);
  const maxRuntime       = prefRow ? parseInt(prefRow.value) : null;
  const blocked          = all(db, 'SELECT country FROM blocked_countries WHERE user_id = ?', [userId]).map(r => r.country);
  const blockedStreaming  = all(db, 'SELECT provider_name FROM blocked_streaming WHERE user_id = ?', [userId]).map(r => r.provider_name);
  const blockedSubgenres = all(db, 'SELECT subgenre FROM blocked_subgenres WHERE user_id = ?', [userId]).map(r => r.subgenre);

  const conditions = [
    `(
      m.genre = ?
      OR (m.tone = 'comedy-drama'    AND ? = 'comedy')
      OR (m.tone = 'dramatic-comedy' AND ? = 'drama')
      OR (m.tone = 'action-comedy'   AND ? = 'comedy')
      OR (m.tone = 'action-comedy'   AND ? = 'action')
    )`,
    "m.year >= ?",
    "m.imdb_rating > 0",
    "w.movie_id IS NULL",
  ];
  const params = [genre.toLowerCase(), genre.toLowerCase(), genre.toLowerCase(), genre.toLowerCase(), genre.toLowerCase(), parseInt(fromYear)];

  if (maxRuntime !== null) {
    conditions.push("(m.runtime IS NULL OR m.runtime <= ?)");
    params.push(maxRuntime);
  }

  if (blocked.length > 0) {
    conditions.push(`(m.country IS NULL OR m.country NOT IN (${blocked.map(() => '?').join(',')}))`);
    params.push(...blocked);
  }

  if (blockedStreaming.length > 0) {
    const ph = blockedStreaming.map(() => '?').join(',');
    conditions.push(`(
      EXISTS (SELECT 1 FROM streaming_providers sp WHERE sp.movie_id = m.id AND sp.provider_name NOT IN (${ph}))
      OR NOT EXISTS (SELECT 1 FROM streaming_providers sp2 WHERE sp2.movie_id = m.id)
    )`);
    params.push(...blockedStreaming);
  }

  const streamingFilter = req.query.streamingFilter
    ? req.query.streamingFilter.split(',').map(s => s.trim()).filter(Boolean)
    : [];

  if (streamingFilter.length > 0) {
    const validKeys = streamingFilter.filter(k => STREAMING_GROUPS[k]);
    if (validKeys.length > 0) {
      const likeClauses = validKeys.map(() =>
        `EXISTS (SELECT 1 FROM streaming_providers sp WHERE sp.movie_id = m.id AND sp.provider_name LIKE ?)`
      ).join(' OR ');
      conditions.push(`(${likeClauses})`);
      validKeys.forEach(k => params.push(STREAMING_GROUPS[k]));
    }
  }

  if (blockedSubgenres.length > 0) {
    const ph = blockedSubgenres.map(() => '?').join(',');
    conditions.push(`NOT EXISTS (
      SELECT 1 FROM subgenres sg
      WHERE sg.movie_id = m.id AND sg.subgenre IN (${ph})
    )`);
    params.push(...blockedSubgenres);
  }

  if (subgenre && subgenre !== 'all') {
    conditions.push(`EXISTS (
      SELECT 1 FROM subgenres sg
      WHERE sg.movie_id = m.id AND sg.subgenre = ?
    )`);
    params.push(subgenre.toLowerCase());
  }

  const where = conditions.join(' AND ');

  // ── Sequel logic ─────────────────────────────────────────────────────────
  const candidate = get(db, `
    SELECT m.*
    FROM movies m
    LEFT JOIN watched w ON m.id = w.movie_id AND w.user_id = ?
    WHERE ${where}
    ORDER BY m.imdb_rating DESC, m.vote_count DESC, m.popularity DESC
    LIMIT 1
  `, [userId, ...params]);

  if (!candidate) {
    return res.json({ movie: null, preferences: buildPrefs(db, maxRuntime, blocked, blockedStreaming, blockedSubgenres, userId) });
  }

  let movie = candidate;
  let sequelWarning = null;

  if (candidate.collection_id && candidate.collection_order > 1) {
    const earlierUnwatched = get(db, `
      SELECT m.*
      FROM movies m
      LEFT JOIN watched w ON m.id = w.movie_id AND w.user_id = ?
      WHERE m.collection_id = ?
        AND m.collection_order < ?
        AND w.movie_id IS NULL
      ORDER BY m.collection_order ASC
      LIMIT 1
    `, [userId, candidate.collection_id, candidate.collection_order]);

    if (earlierUnwatched) {
      movie = earlierUnwatched;
      sequelWarning = `Part ${candidate.collection_order} of a series — suggesting part ${earlierUnwatched.collection_order} first`;
    }
  }

  const providers = all(db,
    'SELECT provider_name FROM streaming_providers WHERE movie_id = ?',
    [movie.id]
  ).map(r => r.provider_name);

  const movieSubgenres = all(db,
    'SELECT subgenre FROM subgenres WHERE movie_id = ?',
    [movie.id]
  ).map(r => r.subgenre);

  const remaining = get(db, `
    SELECT COUNT(*) as c FROM movies m
    LEFT JOIN watched w ON m.id = w.movie_id AND w.user_id = ?
    WHERE ${where}
  `, [userId, ...params])?.c ?? 0;

  res.json({
    movie: {
      id:           movie.id,
      tmdb_id:      movie.tmdb_id,
      title:        movie.title,
      genre:        movie.genre,
      year:         movie.year,
      runtime:      movie.runtime,
      imdb_rating:  movie.imdb_rating,
      vote_count:   movie.vote_count,
      country:      movie.country,
      overview:     movie.overview,
      poster:       movie.poster_path ? `https://image.tmdb.org/t/p/w500${movie.poster_path}` : null,
      streaming:    providers,
      subgenres:    movieSubgenres,
      collection_id:    movie.collection_id,
      collection_order: movie.collection_order,
      tone:             movie.tone || 'pure',
      secondary_genre:  movie.secondary_genre || null,
    },
    sequel_warning: sequelWarning,
    remaining,
    preferences: buildPrefs(db, maxRuntime, blocked, blockedStreaming, blockedSubgenres, userId),
  });
});

// ── POST /api/watched ─────────────────────────────────────────────────────────
router.post('/watched', authenticateToken, async (req, res) => {
  const db = await getDb();
  const { movie_id } = req.body;
  const userId = req.user.userId;
  if (!movie_id) return res.status(400).json({ error: 'movie_id required' });
  run(db, "INSERT OR REPLACE INTO watched (movie_id, reason, user_id) VALUES (?, 'watched', ?)", [movie_id, userId]);
  saveDb();
  res.json({ success: true });
});

// ── POST /api/skip ────────────────────────────────────────────────────────────
router.post('/skip', authenticateToken, async (req, res) => {
  const db = await getDb();
  const { movie_id } = req.body;
  const userId = req.user.userId;
  if (!movie_id) return res.status(400).json({ error: 'movie_id required' });
  run(db, "INSERT OR REPLACE INTO watched (movie_id, reason, user_id) VALUES (?, 'skip', ?)", [movie_id, userId]);
  saveDb();
  res.json({ success: true });
});

// ── POST /api/too-long ────────────────────────────────────────────────────────
router.post('/too-long', authenticateToken, async (req, res) => {
  const db = await getDb();
  const { movie_id, runtime } = req.body;
  const userId = req.user.userId;
  if (!movie_id || !runtime) return res.status(400).json({ error: 'movie_id and runtime required' });
  const newMax = parseInt(runtime) - 20;
  run(db, "INSERT OR REPLACE INTO watched (movie_id, reason, user_id) VALUES (?, 'too-long', ?)", [movie_id, userId]);
  run(db, "INSERT OR REPLACE INTO preferences (key, value, user_id) VALUES ('max_runtime', ?, ?)", [String(newMax), userId]);
  saveDb();
  res.json({ success: true, new_max_runtime: newMax });
});

// ── POST /api/block-country ───────────────────────────────────────────────────
router.post('/block-country', authenticateToken, async (req, res) => {
  const db = await getDb();
  const { country, movie_id } = req.body;
  const userId = req.user.userId;
  if (!country) return res.status(400).json({ error: 'country required' });
  run(db, 'INSERT OR IGNORE INTO blocked_countries (country, user_id) VALUES (?, ?)', [country, userId]);
  if (movie_id) run(db, "INSERT OR REPLACE INTO watched (movie_id, reason, user_id) VALUES (?, 'country', ?)", [movie_id, userId]);
  saveDb();
  res.json({ success: true });
});

// ── DELETE /api/block-country/:country ────────────────────────────────────────
router.delete('/block-country/:country', authenticateToken, async (req, res) => {
  const db = await getDb();
  const userId = req.user.userId;
  run(db, 'DELETE FROM blocked_countries WHERE country = ? AND user_id = ?', [decodeURIComponent(req.params.country), userId]);
  saveDb();
  res.json({ success: true });
});

// ── POST /api/block-streaming ─────────────────────────────────────────────────
router.post('/block-streaming', authenticateToken, async (req, res) => {
  const db = await getDb();
  const { provider_name } = req.body;
  const userId = req.user.userId;
  if (!provider_name) return res.status(400).json({ error: 'provider_name required' });
  run(db, 'INSERT OR IGNORE INTO blocked_streaming (provider_name, user_id) VALUES (?, ?)', [provider_name, userId]);
  saveDb();
  res.json({ success: true });
});

// ── DELETE /api/block-streaming/:provider ─────────────────────────────────────
router.delete('/block-streaming/:provider', authenticateToken, async (req, res) => {
  const db = await getDb();
  const userId = req.user.userId;
  run(db, 'DELETE FROM blocked_streaming WHERE provider_name = ? AND user_id = ?', [decodeURIComponent(req.params.provider), userId]);
  saveDb();
  res.json({ success: true });
});

// ── POST /api/block-subgenre ──────────────────────────────────────────────────
router.post('/block-subgenre', authenticateToken, async (req, res) => {
  const db = await getDb();
  const { subgenre, movie_id } = req.body;
  const userId = req.user.userId;
  if (!subgenre) return res.status(400).json({ error: 'subgenre required' });
  run(db, 'INSERT OR IGNORE INTO blocked_subgenres (subgenre, user_id) VALUES (?, ?)', [subgenre, userId]);
  if (movie_id) run(db, "INSERT OR REPLACE INTO watched (movie_id, reason, user_id) VALUES (?, 'subgenre', ?)", [movie_id, userId]);
  saveDb();
  res.json({ success: true });
});

// ── DELETE /api/block-subgenre/:subgenre ──────────────────────────────────────
router.delete('/block-subgenre/:subgenre', authenticateToken, async (req, res) => {
  const db = await getDb();
  const userId = req.user.userId;
  run(db, 'DELETE FROM blocked_subgenres WHERE subgenre = ? AND user_id = ?', [decodeURIComponent(req.params.subgenre), userId]);
  saveDb();
  res.json({ success: true });
});

// ── GET /api/preferences ──────────────────────────────────────────────────────
router.get('/preferences', authenticateToken, async (req, res) => {
  const db = await getDb();
  const userId = req.user.userId;
  const maxRuntimeRow    = get(db, "SELECT value FROM preferences WHERE key = 'max_runtime' AND user_id = ?", [userId]);
  const maxRuntime       = maxRuntimeRow ? parseInt(maxRuntimeRow.value) : null;
  const blocked          = all(db, 'SELECT country FROM blocked_countries WHERE user_id = ?', [userId]).map(r => r.country);
  const blockedStreaming  = all(db, 'SELECT provider_name FROM blocked_streaming WHERE user_id = ?', [userId]).map(r => r.provider_name);
  const blockedSubgenres = all(db, 'SELECT subgenre FROM blocked_subgenres WHERE user_id = ?', [userId]).map(r => r.subgenre);
  const watchedCount     = get(db, "SELECT COUNT(*) as c FROM watched WHERE reason = 'watched' AND user_id = ?", [userId])?.c ?? 0;
  res.json({ maxRuntime, blockedCountries: blocked, blockedStreaming, blockedSubgenres, watchedCount });
});

// ── PATCH /api/preferences ────────────────────────────────────────────────────
router.patch('/preferences', authenticateToken, async (req, res) => {
  const db = await getDb();
  const userId = req.user.userId;
  if (req.body.clear_runtime) run(db, "DELETE FROM preferences WHERE key = 'max_runtime' AND user_id = ?", [userId]);
  if (req.body.clear_rating)  run(db, "DELETE FROM preferences WHERE key = 'max_rating' AND user_id = ?",  [userId]);
  saveDb();
  res.json({ success: true });
});

// ── DELETE /api/preferences (reset all) ──────────────────────────────────────
router.delete('/preferences', authenticateToken, async (req, res) => {
  const db = await getDb();
  const userId = req.user.userId;
  run(db, 'DELETE FROM watched WHERE user_id = ?', [userId]);
  run(db, 'DELETE FROM blocked_countries WHERE user_id = ?', [userId]);
  run(db, 'DELETE FROM blocked_streaming WHERE user_id = ?', [userId]);
  run(db, 'DELETE FROM blocked_subgenres WHERE user_id = ?', [userId]);
  run(db, 'DELETE FROM preferences WHERE user_id = ?', [userId]);
  saveDb();
  res.json({ success: true });
});

// ── GET /api/history ──────────────────────────────────────────────────────────
router.get('/history', authenticateToken, async (req, res) => {
  const db = await getDb();
  const userId = req.user.userId;
  const rows = all(db, `
    SELECT w.reason, w.marked_at, m.id, m.title, m.year, m.country,
           m.genre, m.imdb_rating, m.runtime, m.poster_path
    FROM watched w JOIN movies m ON m.id = w.movie_id
    WHERE w.user_id = ?
    ORDER BY w.marked_at DESC
  `, [userId]);
  res.json(rows);
});

// ── GET /api/genres ───────────────────────────────────────────────────────────
router.get('/genres', async (req, res) => {
  const db = await getDb();
  res.json(all(db, 'SELECT DISTINCT genre FROM movies ORDER BY genre').map(r => r.genre));
});

// ── GET /api/subgenres ────────────────────────────────────────────────────────
router.get('/subgenres', async (req, res) => {
  const db = await getDb();
  res.json(all(db, 'SELECT DISTINCT subgenre FROM subgenres ORDER BY subgenre').map(r => r.subgenre));
});

// ── GET /api/ratings ─────────────────────────────────────────────────────────
router.get('/ratings', async (req, res) => {
  const db = await getDb();
  const rows = all(db, `
    SELECT age_rating, COUNT(*) as count
    FROM movies
    WHERE age_rating IS NOT NULL
    GROUP BY age_rating
    ORDER BY age_rating_order
  `);
  res.json(rows);
});

// ── GET /api/movie/:id ───────────────────────────────────────────────────────
router.get('/movie/:id', async (req, res) => {
  const db = await getDb();
  const movie = get(db, 'SELECT * FROM movies WHERE id = ?', [req.params.id]);
  if (!movie) return res.status(404).json({ error: 'Movie not found' });

  const providers = all(db, 'SELECT provider_name FROM streaming_providers WHERE movie_id = ?', [movie.id]).map(r => r.provider_name);
  const subgenres = all(db, 'SELECT subgenre FROM subgenres WHERE movie_id = ?', [movie.id]).map(r => r.subgenre);

  res.json({
    id:              movie.id,
    tmdb_id:         movie.tmdb_id,
    title:           movie.title,
    genre:           movie.genre,
    year:            movie.year,
    runtime:         movie.runtime,
    imdb_rating:     movie.imdb_rating,
    vote_count:      movie.vote_count,
    age_rating:      movie.age_rating,
    tone:            movie.tone || 'pure',
    secondary_genre: movie.secondary_genre || null,
    country:         movie.country,
    overview:        movie.overview,
    poster:          movie.poster_path ? `https://image.tmdb.org/t/p/w500${movie.poster_path}` : null,
    streaming:       providers,
    subgenres,
  });
});

// ── GET /api/stats ────────────────────────────────────────────────────────────
router.get('/stats', async (req, res) => {
  const db = await getDb();
  const total   = get(db, 'SELECT COUNT(*) as c FROM movies')?.c ?? 0;
  const byGenre = all(db, 'SELECT genre, COUNT(*) as count FROM movies GROUP BY genre ORDER BY count DESC');
  res.json({ total, byGenre });
});

function buildPrefs(db, maxRuntime, blockedCountries, blockedStreaming, blockedSubgenres, userId) {
  const watchedCount = get(db, 'SELECT COUNT(*) as c FROM watched WHERE user_id = ?', [userId])?.c ?? 0;
  return { maxRuntime, blockedCountries, blockedStreaming, blockedSubgenres, watchedCount };
}

module.exports = router;
