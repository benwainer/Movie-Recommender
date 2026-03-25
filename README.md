# 🎬 Movie Recommender

A full-stack movie recommendation app powered by **TMDB API**, **SQLite**, **Node.js/Express**, and **React**.

## Features
- Filter by genre, release year, and country of origin
- Ranked by IMDB rating + popularity
- Mark films as **Watched**, **Too Long** (auto-shortens runtime ceiling by 20 min), or **Skip**
- Block entire countries from appearing in suggestions
- See which **streaming platforms** carry each film (Netflix, Prime, etc.)
- All preferences persist in a local SQLite database

---

## Project Structure

```
movie-recommender/
├── backend/          # Node.js + Express + SQLite
│   ├── db.js         # Database setup & migrations
│   ├── seed.js       # Fetch & seed movies from TMDB
│   ├── routes/
│   │   └── movies.js
│   └── server.js
├── frontend/         # React app (Vite)
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── hooks/
│   │   └── App.jsx
│   └── index.html
└── README.md
```

---

## Setup

### 1. Get a TMDB API Key (free)
1. Go to [https://www.themoviedb.org/signup](https://www.themoviedb.org/signup) and create a free account
2. Go to Settings → API → Request an API key (choose "Developer")
3. Copy your **API Read Access Token** (the long Bearer token)

### 2. Backend Setup

```bash
cd backend
npm install
```

Create a `.env` file in `/backend`:

```env
TMDB_TOKEN=your_tmdb_bearer_token_here
PORT=3001
```

Seed the database (fetches ~2000 movies from TMDB per genre):

```bash
npm run seed
```

This takes about 2–3 minutes and populates your local SQLite database.

Start the backend:

```bash
npm start
# or for development with auto-reload:
npm run dev
```

### 3. Frontend Setup

```bash
cd frontend
npm install
npm run dev
```

Visit [http://localhost:5173](http://localhost:5173)

---

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/recommend` | Get top recommendation |
| POST | `/api/watched` | Mark a movie as watched |
| POST | `/api/skip` | Skip a movie |
| POST | `/api/too-long` | Mark as too long (sets runtime ceiling) |
| POST | `/api/block-country` | Block a country |
| DELETE | `/api/block-country/:country` | Unblock a country |
| GET | `/api/preferences` | Get current user preferences |
| DELETE | `/api/preferences` | Reset all preferences |

### GET `/api/recommend`

Query params:
- `genre` — e.g. `comedy`, `war`, `action`
- `fromYear` — e.g. `2010`

Example: `GET /api/recommend?genre=comedy&fromYear=2010`

---

## Database Schema

```sql
-- Movies fetched from TMDB
CREATE TABLE movies (
  id INTEGER PRIMARY KEY,
  tmdb_id INTEGER UNIQUE,
  title TEXT NOT NULL,
  genre TEXT NOT NULL,
  year INTEGER,
  runtime INTEGER,
  imdb_rating REAL,
  popularity REAL,
  country TEXT,
  overview TEXT,
  poster_path TEXT
);

-- Streaming providers per movie
CREATE TABLE streaming_providers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  movie_id INTEGER,
  provider_name TEXT,
  FOREIGN KEY (movie_id) REFERENCES movies(id)
);

-- Movies the user has seen or skipped
CREATE TABLE watched (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  movie_id INTEGER UNIQUE,
  reason TEXT CHECK(reason IN ('watched','skip','too-long','country')),
  marked_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (movie_id) REFERENCES movies(id)
);

-- Blocked countries
CREATE TABLE blocked_countries (
  country TEXT PRIMARY KEY
);

-- User preferences (runtime ceiling, etc.)
CREATE TABLE preferences (
  key TEXT PRIMARY KEY,
  value TEXT
);
```

---

## Deploying to GitHub

```bash
git init
git add .
git commit -m "Initial commit"
git remote add origin https://github.com/YOUR_USERNAME/movie-recommender.git
git push -u origin main
```

> **Note:** The `.gitignore` excludes `.env`, `movies.db`, and `node_modules`. Never commit your TMDB token.
