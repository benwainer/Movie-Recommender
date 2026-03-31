const path      = require('path');
const fs        = require('fs');
const initSqlJs = require('sql.js');

const DB_PATH = path.join(__dirname, 'movies.db');
let db = null;

async function getDb() {
  if (db) return db;
  const SQL = await initSqlJs();
  if (fs.existsSync(DB_PATH)) {
    db = new SQL.Database(fs.readFileSync(DB_PATH));
  } else {
    db = new SQL.Database();
  }
  db.run('PRAGMA foreign_keys = ON;');
  initSchema();
  return db;
}

function saveDb() {
  if (!db) return;
  fs.writeFileSync(DB_PATH, Buffer.from(db.export()));
}

function initSchema() {
  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      username      TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      is_private    INTEGER DEFAULT 0,
      created_at    DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS movies (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      tmdb_id     INTEGER UNIQUE NOT NULL,
      title       TEXT NOT NULL,
      genre       TEXT NOT NULL,
      year        INTEGER,
      runtime     INTEGER,
      imdb_rating REAL    DEFAULT 0,
      vote_count  INTEGER DEFAULT 0,
      popularity  REAL    DEFAULT 0,
      country     TEXT,
      overview    TEXT,
      poster_path TEXT,
      collection_id    INTEGER,
      collection_order INTEGER,
      age_rating       TEXT,
      age_rating_order INTEGER DEFAULT 99,
      tone             TEXT DEFAULT 'pure',
      secondary_genre  TEXT,
      director TEXT,
      actor1   TEXT,
      actor2   TEXT,
      actor3   TEXT,
      actor4   TEXT
    );

    CREATE TABLE IF NOT EXISTS subgenres (
      id       INTEGER PRIMARY KEY AUTOINCREMENT,
      movie_id INTEGER NOT NULL,
      subgenre TEXT    NOT NULL,
      FOREIGN KEY (movie_id) REFERENCES movies(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS streaming_providers (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      movie_id      INTEGER NOT NULL,
      provider_name TEXT    NOT NULL,
      FOREIGN KEY (movie_id) REFERENCES movies(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS watched (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      movie_id   INTEGER UNIQUE NOT NULL,
      reason     TEXT    NOT NULL,
      marked_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (movie_id) REFERENCES movies(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS blocked_countries (
      country TEXT PRIMARY KEY
    );

    CREATE TABLE IF NOT EXISTS blocked_streaming (
      provider_name TEXT PRIMARY KEY
    );

    CREATE TABLE IF NOT EXISTS blocked_subgenres (
      subgenre TEXT PRIMARY KEY
    );

    CREATE TABLE IF NOT EXISTS preferences (
      key   TEXT PRIMARY KEY,
      value TEXT
    );

    CREATE TABLE IF NOT EXISTS movie_collections (
      id               INTEGER PRIMARY KEY AUTOINCREMENT,
      movie_id         INTEGER NOT NULL,
      collection_id    INTEGER NOT NULL,
      collection_name  TEXT NOT NULL,
      part_number      INTEGER NOT NULL,
      FOREIGN KEY (movie_id) REFERENCES movies(id)
    );

    CREATE INDEX IF NOT EXISTS idx_collections_movie ON movie_collections(movie_id);
    CREATE INDEX IF NOT EXISTS idx_collections_id ON movie_collections(collection_id);

    CREATE INDEX IF NOT EXISTS idx_movies_genre      ON movies(genre);
    CREATE INDEX IF NOT EXISTS idx_movies_year       ON movies(year);
    CREATE INDEX IF NOT EXISTS idx_movies_country    ON movies(country);
    CREATE INDEX IF NOT EXISTS idx_movies_rating     ON movies(imdb_rating);
    CREATE INDEX IF NOT EXISTS idx_movies_collection ON movies(collection_id);
    CREATE INDEX IF NOT EXISTS idx_subgenres_movie   ON subgenres(movie_id);
    CREATE INDEX IF NOT EXISTS idx_subgenres_sub     ON subgenres(subgenre);
  `);

  runMigrations();
}

function runMigrations() {
  const migrations = [
    // user_id columns
    "ALTER TABLE watched ADD COLUMN user_id INTEGER DEFAULT 1",
    "ALTER TABLE blocked_countries ADD COLUMN user_id INTEGER DEFAULT 1",
    "ALTER TABLE blocked_streaming ADD COLUMN user_id INTEGER DEFAULT 1",
    "ALTER TABLE blocked_subgenres ADD COLUMN user_id INTEGER DEFAULT 1",
    "ALTER TABLE preferences ADD COLUMN user_id INTEGER DEFAULT 1",
    // movies table new columns
    "ALTER TABLE movies ADD COLUMN age_rating TEXT",
    "ALTER TABLE movies ADD COLUMN age_rating_order INTEGER DEFAULT 99",
    "ALTER TABLE movies ADD COLUMN tone TEXT DEFAULT 'pure'",
    "ALTER TABLE movies ADD COLUMN secondary_genre TEXT",
    "ALTER TABLE movies ADD COLUMN director TEXT",
    "ALTER TABLE movies ADD COLUMN actor1 TEXT",
    "ALTER TABLE movies ADD COLUMN actor2 TEXT",
    "ALTER TABLE movies ADD COLUMN actor3 TEXT",
    "ALTER TABLE movies ADD COLUMN actor4 TEXT",
  ];

  migrations.forEach(sql => {
    try { db.run(sql); } catch(e) {}
  });

  // Add indexes after columns exist
  const indexes = [
    "CREATE INDEX IF NOT EXISTS idx_watched_user ON watched(user_id)",
    "CREATE INDEX IF NOT EXISTS idx_prefs_user ON preferences(user_id)",
  ];

  indexes.forEach(sql => {
    try { db.run(sql); } catch(e) {}
  });
}

function all(database, sql, params = []) {
  try {
    const stmt = database.prepare(sql);
    stmt.bind(params);
    const rows = [];
    while (stmt.step()) rows.push(stmt.getAsObject());
    stmt.free();
    return rows;
  } catch (e) {
    console.error('SQL all() error:', e.message, '\n', sql);
    return [];
  }
}

function get(database, sql, params = []) {
  return all(database, sql, params)[0] || null;
}

function run(database, sql, params = []) {
  try {
    database.run(sql, params);
    const changes = database.getRowsModified();
    const lastId  = all(database, 'SELECT last_insert_rowid() as id')[0]?.id ?? null;
    return { changes, lastInsertRowid: lastId };
  } catch (e) {
    if (e.message?.includes('UNIQUE constraint failed')) return { changes: 0, lastInsertRowid: null };
    console.error('SQL run() error:', e.message, '\n', sql);
    return { changes: 0, lastInsertRowid: null };
  }
}

module.exports = { getDb, saveDb, all, get, run };
