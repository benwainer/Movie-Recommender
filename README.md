# 🎬 Movie Recommender

A full-stack movie recommendation app powered by TMDB, OMDB, SQLite, Node.js/Express, React, and Claude AI.

---

## Features

- Filter by genre, subgenre, release year, age rating, and streaming service
- Ranked by IMDB rating + popularity
- Mark films as **Watched**, **Too Long** (auto-shortens runtime ceiling by 20 min), or **Skip**
- Block entire countries or streaming platforms from appearing in suggestions
- Block subgenres you're not in the mood for
- Sequel awareness — automatically suggests earlier films in a series first
- See which streaming platforms carry each film (Netflix, Prime, etc.)
- **AI Movie Assistant** — chat with a Claude-powered agent to get personalized recommendations, compare films, and explore your watch history
- Community page to see what other users are watching
- User authentication with JWT tokens
- All preferences persist in a local SQLite database per user

---

## Project Structure

```
movie-recommender/
├── backend/
│   ├── db.js               # Database setup & migrations
│   ├── seed.js             # Fetch & seed movies from TMDB + OMDB
│   ├── routes/
│   │   ├── movies.js       # Recommendation + preference endpoints
│   │   ├── agent.js        # Claude AI assistant endpoint
│   │   ├── auth.js         # JWT authentication
│   │   └── community.js    # Community feed
│   └── server.js
├── frontend/
│   ├── src/
│   │   ├── components/     # FilterBar, MovieCard, HistoryPanel
│   │   ├── pages/          # LoginPage, AgentPage, CommunityPage
│   │   ├── api.js          # API client
│   │   └── App.jsx
│   └── index.html
└── README.md
```

---

## Setup

### 1. Get API Keys

**TMDB** (free):
1. Create an account at https://www.themoviedb.org/signup
2. Go to Settings → API → Request an API key (choose "Developer")
3. Copy your **API Read Access Token** (the long Bearer token)

**OMDB** (free tier available):
1. Register at https://www.omdbapi.com/apikey.aspx
2. Copy your API key from the confirmation email

**Anthropic** (for AI Assistant):
1. Sign up at https://console.anthropic.com
2. Go to API Keys and create a new key

---

### 2. Backend Setup

```bash
cd backend
npm install
```

Create a `.env` file in `/backend`:

```
TMDB_TOKEN=your_tmdb_bearer_token_here
OMDB_KEY=your_omdb_key_here
ANTHROPIC_KEY=your_anthropic_key_here
JWT_SECRET=any_random_secret_string
PORT=3001
TMDB_REGION=IL   # Change to your country code (US, GB, etc.)
```

Seed the database (fetches movies from TMDB + enriches with OMDB data):

```bash
npm run seed
```

This takes about 20–30 minutes and populates your local SQLite database with ~2000+ films including ratings, streaming providers, cast, director, and collection data.

Start the backend:

```bash
npm start
# or for development with auto-reload:
npm run dev
```

---

### 3. Frontend Setup

```bash
cd frontend
npm install
npm run dev
```

Visit **http://localhost:5173**

---

## AI Assistant

The app includes a Claude-powered movie assistant accessible from the **AI Assistant** tab.

### What it can do

- **Similarity search** — ask "find me something like Interstellar" and it returns 3 categories: Most Similar, Same Director, Best in Genre
- **Personalized recommendations** — checks your watch history before suggesting anything
- **Director & actor search** — "show me Christopher Nolan films" or "films with Tom Hanks"
- **Film comparison** — "compare The Godfather and Goodfellas"
- **Watch history** — "what have I watched lately?"
- **Genre exploration** — "what thrillers haven't I seen yet?"

### How it works

The assistant uses **Claude Haiku** with 8 tools that query both your local database and OMDB:

| Tool | Description |
|------|-------------|
| `query_database` | Search local DB by genre, subgenre, rating, year, runtime |
| `search_by_director` | Find films by a specific director |
| `search_by_actor` | Find films featuring a specific actor |
| `get_movie_from_db` | Get full details for a film from local DB |
| `search_movie` | Look up a specific film on OMDB |
| `search_movies_by_criteria` | Broad keyword search on OMDB |
| `get_watch_history` | Retrieve the user's watch history |
| `compare_movies` | Side-by-side comparison of two films via OMDB |

### Sequel awareness

The agent is aware of film collections. If it recommends a sequel it will suggest you watch the earlier films first. If the first film in a series is rated below 7.0 on IMDB, it will flag that honestly.

---

## API Endpoints

### Movies & Recommendations

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/recommend` | Get top recommendation |
| POST | `/api/watched` | Mark a movie as watched |
| POST | `/api/skip` | Skip a movie |
| POST | `/api/too-long` | Mark as too long (sets runtime ceiling) |
| POST | `/api/block-country` | Block a country |
| DELETE | `/api/block-country/:country` | Unblock a country |
| POST | `/api/block-streaming` | Block a streaming provider |
| DELETE | `/api/block-streaming/:provider` | Unblock a streaming provider |
| POST | `/api/block-subgenre` | Block a subgenre |
| DELETE | `/api/block-subgenre/:subgenre` | Unblock a subgenre |
| GET | `/api/preferences` | Get current user preferences |
| PATCH | `/api/preferences` | Update preferences |
| DELETE | `/api/preferences` | Reset all preferences |
| GET | `/api/history` | Get watch history |
| GET | `/api/movie/:id` | Get a specific movie |

### AI Assistant

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/agent/chat` | Send a message to the AI assistant |

### Auth

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/register` | Register a new user |
| POST | `/api/auth/login` | Login and receive JWT token |
| GET | `/api/auth/me` | Get current user info |

### `GET /api/recommend` Query Params

| Param | Example | Description |
|-------|---------|-------------|
| `genre` | `comedy` | Primary genre |
| `fromYear` | `2010` | Minimum release year |
| `subgenre` | `crime` | Subgenre filter |
| `maxRating` | `15` | Max age rating |
| `streamingFilter` | `Netflix,Hulu` | Only show films on these services |

Example: `GET /api/recommend?genre=thriller&fromYear=2000&streamingFilter=Netflix`

---

## Database Schema

```sql
CREATE TABLE movies (
  id INTEGER PRIMARY KEY,
  tmdb_id INTEGER UNIQUE,
  title TEXT NOT NULL,
  genre TEXT NOT NULL,
  year INTEGER,
  runtime INTEGER,
  imdb_rating REAL,
  vote_count INTEGER,
  popularity REAL,
  country TEXT,
  overview TEXT,
  poster_path TEXT,
  age_rating TEXT,
  age_rating_order INTEGER,
  tone TEXT,
  secondary_genre TEXT,
  director TEXT,
  actor1 TEXT, actor2 TEXT, actor3 TEXT, actor4 TEXT,
  collection_id INTEGER,
  collection_order INTEGER
);

CREATE TABLE streaming_providers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  movie_id INTEGER,
  provider_name TEXT,
  FOREIGN KEY (movie_id) REFERENCES movies(id)
);

CREATE TABLE subgenres (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  movie_id INTEGER,
  subgenre TEXT,
  FOREIGN KEY (movie_id) REFERENCES movies(id)
);

CREATE TABLE watched (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  movie_id INTEGER,
  reason TEXT CHECK(reason IN ('watched','skip','too-long','country','subgenre')),
  marked_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  user_id INTEGER,
  FOREIGN KEY (movie_id) REFERENCES movies(id)
);

CREATE TABLE users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  is_private INTEGER DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE blocked_countries (
  country TEXT,
  user_id INTEGER,
  PRIMARY KEY (country, user_id)
);

CREATE TABLE blocked_streaming (
  provider_name TEXT,
  user_id INTEGER,
  PRIMARY KEY (provider_name, user_id)
);

CREATE TABLE blocked_subgenres (
  subgenre TEXT,
  user_id INTEGER,
  PRIMARY KEY (subgenre, user_id)
);

CREATE TABLE preferences (
  key TEXT,
  value TEXT,
  user_id INTEGER,
  PRIMARY KEY (key, user_id)
);
```

---

> **Note:** The `.gitignore` excludes `.env`, `movies.db`, and `node_modules`. Never commit your API keys.
