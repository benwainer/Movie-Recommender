require('dotenv').config();
const express = require('express');
const router  = express.Router();
const fetch   = require('node-fetch');
const { getDb, all, get } = require('../db');
const { authenticateToken } = require('./auth');

const ANTHROPIC_KEY = process.env.ANTHROPIC_KEY;
console.log('Anthropic key loaded:', ANTHROPIC_KEY ? 'YES' : 'NO');
const OMDB_KEY      = process.env.OMDB_KEY;
const BASE_OMDB     = 'https://www.omdbapi.com';

// ── Tool definitions ──────────────────────────────────────────────────────────

const TOOLS = [
  {
    name: 'search_movie',
    description: 'Search OMDB for a specific movie by title. Returns full details including rating, plot, director, cast, genre, runtime, year. Use this when the user asks about a specific film.',
    input_schema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Movie title to search for' },
        year:  { type: 'string', description: 'Optional year to narrow results' },
      },
      required: ['title'],
    },
  },
  {
    name: 'search_movies_by_criteria',
    description: 'Search OMDB for movies matching a search term or keyword. Returns multiple results. Use this for broad searches like "find movies about space" or "heist films".',
    input_schema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search query or keyword' },
        type:  { type: 'string', description: 'movie or series', enum: ['movie', 'series'] },
      },
      required: ['query'],
    },
  },
  {
    name: 'get_watch_history',
    description: "Get the user's watch history from their personal database. Returns films they have watched, skipped, or marked as too long. Use this to understand their taste and make personalized recommendations.",
    input_schema: {
      type: 'object',
      properties: {
        limit:  { type: 'number', description: 'How many recent films to return, default 20' },
        reason: { type: 'string', description: 'Filter by reason: watched, skip, too-long. Leave empty for all.', enum: ['watched', 'skip', 'too-long'] },
      },
    },
  },
  {
    name: 'query_database',
    description: 'Query the local movie database to find unwatched films matching specific criteria. Use this for personalized recommendations from the existing database.',
    input_schema: {
      type: 'object',
      properties: {
        genre:       { type: 'string', description: 'Primary genre: action, animation, comedy, drama, horror, thriller' },
        subgenre:    { type: 'string', description: 'Subgenre filter: war, crime, biography, sci-fi, western, mystery, romance, sport, history etc.' },
        min_rating:  { type: 'number', description: 'Minimum IMDB rating e.g. 7.5' },
        max_runtime: { type: 'number', description: 'Maximum runtime in minutes' },
        from_year:   { type: 'number', description: 'Minimum release year' },
        to_year:     { type: 'number', description: 'Maximum release year' },
        country:     { type: 'string', description: 'Country of production e.g. "United States of America"' },
        limit:       { type: 'number', description: 'How many results to return, default 5' },
        include_watched: { type: 'boolean', description: 'Include already watched films, default false' },
      },
    },
  },
  {
    name: 'compare_movies',
    description: 'Compare two movies side by side. Fetches full details for both from OMDB and returns a structured comparison.',
    input_schema: {
      type: 'object',
      properties: {
        movie1: { type: 'string', description: 'First movie title' },
        movie2: { type: 'string', description: 'Second movie title' },
      },
      required: ['movie1', 'movie2'],
    },
  },
  {
    name: 'get_movie_from_db',
    description: 'Get full details for a specific movie from the local database including streaming availability and subgenres.',
    input_schema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Movie title to look up' },
      },
      required: ['title'],
    },
  },
  {
    name: 'search_by_actor',
    description: 'Search the local database for movies featuring a specific actor. Returns results prioritized by whether the actor is a lead (actor1/actor2) or supporting (actor3/actor4), sorted by IMDB rating. Use this when the user asks for films with a specific actor.',
    input_schema: {
      type: 'object',
      properties: {
        actor_name: { type: 'string', description: 'Full name of the actor to search for' },
        genre:      { type: 'string', description: 'Optional genre filter' },
        limit:      { type: 'number', description: 'Number of results, default 5' },
      },
      required: ['actor_name'],
    },
  },
  {
    name: 'search_by_director',
    description: 'Search the local database for movies by a specific director, sorted by IMDB rating. Use this when the user asks for films by a specific director.',
    input_schema: {
      type: 'object',
      properties: {
        director_name: { type: 'string', description: 'Full name of the director' },
        genre:         { type: 'string', description: 'Optional genre filter' },
        limit:         { type: 'number', description: 'Number of results, default 5' },
      },
      required: ['director_name'],
    },
  },
 
   
  
];

// ── Tool execution ─────────────────────────────────────────────────────────────

async function executeTool(toolName, toolInput, userId, db) {
  switch (toolName) {

    case 'search_movie': {
      const params = new URLSearchParams({
        t: toolInput.title,
        apikey: OMDB_KEY,
        ...(toolInput.year ? { y: toolInput.year } : {}),
      });
      const res  = await fetch(`${BASE_OMDB}/?${params}`);
      const data = await res.json();
      if (data.Response === 'False') return { error: `Movie not found: ${toolInput.title}` };
      return {
        title:    data.Title,
        year:     data.Year,
        rated:    data.Rated,
        runtime:  data.Runtime,
        genre:    data.Genre,
        director: data.Director,
        actors:   data.Actors,
        plot:     data.Plot,
        language: data.Language,
        country:  data.Country,
        awards:   data.Awards,
        imdb_rating: data.imdbRating,
        imdb_votes:  data.imdbVotes,
        box_office:  data.BoxOffice,
      };
    }

    case 'search_movies_by_criteria': {
      const params = new URLSearchParams({
        s:      toolInput.query,
        apikey: OMDB_KEY,
        type:   toolInput.type || 'movie',
      });
      const res  = await fetch(`${BASE_OMDB}/?${params}`);
      const data = await res.json();
      if (data.Response === 'False') return { error: `No results for: ${toolInput.query}` };
      return {
        results: (data.Search || []).slice(0, 10).map(m => ({
          title: m.Title,
          year:  m.Year,
          type:  m.Type,
          imdb_id: m.imdbID,
        })),
        total: data.totalResults,
      };
    }

    case 'get_watch_history': {
      const limit  = toolInput.limit || 20;
      const reason = toolInput.reason;

      const rows = all(db, `
        SELECT m.title, m.year, m.genre, m.imdb_rating, m.country, w.reason, w.marked_at
        FROM watched w
        JOIN movies m ON m.id = w.movie_id
        WHERE w.user_id = ? ${reason ? 'AND w.reason = ?' : ''}
        ORDER BY w.marked_at DESC
        LIMIT ?
      `, reason ? [userId, reason, limit] : [userId, limit]);

      return {
        count: rows.length,
        films: rows,
      };
    }

    case 'query_database': {
      const limit = toolInput.limit || 5;
      const includeWatched = toolInput.include_watched || false;

      const conditions = ['m.imdb_rating > 0'];
      const params     = [];

      if (toolInput.genre) {
        conditions.push(`(m.genre = ? OR (m.tone != 'pure' AND m.secondary_genre = ?))`);
        params.push(toolInput.genre.toLowerCase(), toolInput.genre.toLowerCase());
      }
      if (toolInput.min_rating) {
        conditions.push('m.imdb_rating >= ?');
        params.push(toolInput.min_rating);
      }
      if (toolInput.max_runtime) {
        conditions.push('m.runtime <= ?');
        params.push(toolInput.max_runtime);
      }
      if (toolInput.from_year) {
        conditions.push('m.year >= ?');
        params.push(toolInput.from_year);
      }
      if (toolInput.to_year) {
        conditions.push('m.year <= ?');
        params.push(toolInput.to_year);
      }
      if (toolInput.country) {
        conditions.push('m.country = ?');
        params.push(toolInput.country);
      }
      if (toolInput.subgenre) {
        conditions.push(`EXISTS (SELECT 1 FROM subgenres s WHERE s.movie_id = m.id AND s.subgenre = ?)`);
        params.push(toolInput.subgenre.toLowerCase());
      }
      if (!includeWatched) {
        conditions.push(`NOT EXISTS (SELECT 1 FROM watched w WHERE w.movie_id = m.id AND w.user_id = ?)`);
        params.push(userId);
      }

      const where = conditions.join(' AND ');
      const movies = all(db, `
        SELECT m.title, m.year, m.genre, m.imdb_rating, m.vote_count,
               m.runtime, m.country, m.overview, m.tone, m.secondary_genre
        FROM movies m
        WHERE ${where}
        ORDER BY m.imdb_rating DESC, m.vote_count DESC
        LIMIT ?
      `, [...params, limit]);

      // Get streaming and subgenres for each
      const results = movies.map(movie => {
        const streaming = all(db,
          'SELECT provider_name FROM streaming_providers WHERE movie_id = (SELECT id FROM movies WHERE title = ? LIMIT 1)',
          [movie.title]
        ).map(r => r.provider_name);

        const subgenres = all(db,
          'SELECT subgenre FROM subgenres WHERE movie_id = (SELECT id FROM movies WHERE title = ? LIMIT 1)',
          [movie.title]
        ).map(r => r.subgenre);

        return { ...movie, streaming, subgenres };
      });

      return { count: results.length, films: results };
    }

    case 'compare_movies': {
      const [res1, res2] = await Promise.all([
        fetch(`${BASE_OMDB}/?t=${encodeURIComponent(toolInput.movie1)}&apikey=${OMDB_KEY}`).then(r => r.json()),
        fetch(`${BASE_OMDB}/?t=${encodeURIComponent(toolInput.movie2)}&apikey=${OMDB_KEY}`).then(r => r.json()),
      ]);

      const format = (d) => d.Response === 'False' ? { error: 'Not found' } : {
        title:       d.Title,
        year:        d.Year,
        rating:      d.imdbRating,
        votes:       d.imdbVotes,
        runtime:     d.Runtime,
        genre:       d.Genre,
        director:    d.Director,
        plot:        d.Plot,
        awards:      d.Awards,
        box_office:  d.BoxOffice,
        rated:       d.Rated,
      };

      return {
        movie1: format(res1),
        movie2: format(res2),
      };
    }

    case 'get_movie_from_db': {
      const movie = get(db, `
        SELECT m.* FROM movies m
        WHERE LOWER(m.title) LIKE LOWER(?)
        LIMIT 1
      `, [`%${toolInput.title}%`]);

      if (!movie) return { error: `${toolInput.title} not found in local database` };

      const streaming = all(db,
        'SELECT provider_name FROM streaming_providers WHERE movie_id = ?',
        [movie.id]
      ).map(r => r.provider_name);

      const subgenres = all(db,
        'SELECT subgenre FROM subgenres WHERE movie_id = ?',
        [movie.id]
      ).map(r => r.subgenre);

      const watched = get(db,
        'SELECT reason FROM watched WHERE movie_id = ? AND user_id = ?',
        [movie.id, 1]
      );

      return {
        title:       movie.title,
        year:        movie.year,
        genre:       movie.genre,
        tone:        movie.tone,
        imdb_rating: movie.imdb_rating,
        vote_count:  movie.vote_count,
        runtime:     movie.runtime,
        country:     movie.country,
        age_rating:  movie.age_rating,
        overview:    movie.overview,
        streaming,
        subgenres,
        watched_status: watched ? watched.reason : 'not watched',
      };
    }

    case 'search_by_actor': {
      const limit = toolInput.limit || 5;
      const actor = toolInput.actor_name;
      const genreFilter = toolInput.genre ? 'AND m.genre = ?' : '';
      const genreParam  = toolInput.genre ? [toolInput.genre.toLowerCase()] : [];

      // Lead results first (actor1 or actor2)
      const leads = all(db, `
        SELECT m.title, m.year, m.genre, m.imdb_rating, m.runtime,
               m.director, m.actor1, m.actor2, m.actor3, m.actor4
        FROM movies m
        WHERE (m.actor1 = ? OR m.actor2 = ?)
        ${genreFilter}
        AND NOT EXISTS (SELECT 1 FROM watched w WHERE w.movie_id = m.id AND w.user_id = ?)
        ORDER BY m.imdb_rating DESC
        LIMIT ?
      `, [actor, actor, ...genreParam, userId, limit]);

      // Supporting results if needed
      const supporting = leads.length < limit ? all(db, `
        SELECT m.title, m.year, m.genre, m.imdb_rating, m.runtime,
               m.director, m.actor1, m.actor2, m.actor3, m.actor4
        FROM movies m
        WHERE (m.actor3 = ? OR m.actor4 = ?)
        AND m.title NOT IN (${leads.map(() => '?').join(',') || "''"})
        ${genreFilter}
        AND NOT EXISTS (SELECT 1 FROM watched w WHERE w.movie_id = m.id AND w.user_id = ?)
        ORDER BY m.imdb_rating DESC
        LIMIT ?
      `, [actor, actor, ...leads.map(f => f.title), ...genreParam, userId, limit - leads.length]) : [];

      return {
        lead_roles:       leads,
        supporting_roles: supporting,
        total: leads.length + supporting.length,
      };
    }

    case 'search_by_director': {
      const limit = toolInput.limit || 5;
      const genreFilter = toolInput.genre ? 'AND m.genre = ?' : '';
      const genreParam  = toolInput.genre ? [toolInput.genre.toLowerCase()] : [];

      const films = all(db, `
        SELECT m.title, m.year, m.genre, m.imdb_rating, m.runtime, m.director
        FROM movies m
        WHERE m.director LIKE ?
        ${genreFilter}
        AND NOT EXISTS (SELECT 1 FROM watched w WHERE w.movie_id = m.id AND w.user_id = ?)
        ORDER BY m.imdb_rating DESC
        LIMIT ?
      `, [`%${toolInput.director_name}%`, ...genreParam, userId, limit]);

      return { films, total: films.length };
    }


    default:
      return { error: `Unknown tool: ${toolName}` };
  }
}

// ── Simple query shortcuts ────────────────────────────────────────────────────

function isSimpleQuery(message) {
  const lower = message.toLowerCase();
  const simplePatterns = [
    /what (thrillers|comedies|dramas|horrors|action|animation) haven'?t i watched/,
    /what have i (watched|seen) (lately|recently)/,
    /show me my (history|watched|watch history)/,
    /how many (movies|films) have i watched/,
  ];
  return simplePatterns.some(p => p.test(lower));
}

async function handleSimpleQuery(message, userId, db) {
  const lower = message.toLowerCase();

  // Genre unwatched query
  const genreMatch = lower.match(/(thriller|comedy|drama|horror|action|animation)s? haven'?t i watched/);
  if (genreMatch) {
    const genre = genreMatch[1];
    const films = all(db, `
      SELECT m.title, m.year, m.imdb_rating
      FROM movies m
      WHERE m.genre = ?
      AND NOT EXISTS (SELECT 1 FROM watched w WHERE w.movie_id = m.id AND w.user_id = ?)
      ORDER BY m.imdb_rating DESC
      LIMIT 10
    `, [genre, userId]);

    if (films.length === 0) return `You've watched all the ${genre} films in the database!`;

    const list = films.map((f, i) => `${i+1}. **${f.title}** (${f.year}) — ⭐ ${f.imdb_rating}`).join('\n');
    return `Here are the top unwatched ${genre} films in your database:\n\n${list}`;
  }

  // Watch history query
  if (lower.includes('watched lately') || lower.includes('watched recently') || lower.includes('watch history')) {
    const films = all(db, `
      SELECT m.title, m.year, m.genre, w.reason, w.marked_at
      FROM watched w
      JOIN movies m ON m.id = w.movie_id
      WHERE w.user_id = ?
      ORDER BY w.marked_at DESC
      LIMIT 10
    `, [userId]);

    if (films.length === 0) return `You haven't watched any films yet.`;

    const list = films.map((f, i) => `${i+1}. **${f.title}** (${f.year}) — ${f.genre} — ${f.reason}`).join('\n');
    return `Your recent activity:\n\n${list}`;
  }

  return null;
}

// ── Main agent endpoint ───────────────────────────────────────────────────────

router.post('/chat', authenticateToken, async (req, res) => {
  console.log('Agent chat request received');
  console.log('User:', req.user);
  console.log('Messages:', JSON.stringify(req.body.messages));
  console.log('Getting DB...');
  const db = await getDb();
  console.log('DB ready');
  const { messages } = req.body;
  const userId = req.user.userId;

  if (!messages || !Array.isArray(messages)) {
    return res.status(400).json({ error: 'messages array required' });
  }

  // Try to handle simple queries without calling Anthropic
  const lastMessage = messages[messages.length - 1]?.content || '';
  if (isSimpleQuery(lastMessage)) {
    const quickResponse = await handleSimpleQuery(lastMessage, userId, db);
    if (quickResponse) {
      return res.json({ response: quickResponse, messages: [...messages, { role: 'assistant', content: quickResponse }] });
    }
  }

  const systemPrompt = `You are a fast, concise movie assistant with access to a personal movie database and OMDB.

Tools available:
- query_database: search movies by genre, subgenre, rating, runtime, year
- search_by_actor: find films featuring a specific actor (lead roles prioritized, sorted by rating)
- search_by_director: find films by a specific director, sorted by rating
- search_movie: get full details for a specific film from OMDB
- get_watch_history: see what the user has watched
- compare_movies: compare two films side by side
- get_movie_from_db: get full local database details for a film

Rules:
- Be brief and direct. No long introductions.
- Always check watch history before recommending — never suggest already-watched films
- When user asks for films WITH an actor → use search_by_actor (leads prioritized by rating)
- When user asks for films BY a director → use search_by_director
- Always sort recommendations by IMDB rating
- The database genres are: action, animation, comedy, drama, horror, thriller

STRICT TOOL-FIRST POLICY — this is the most important rule:
Before making ANY factual claim about a specific film, director, or actor, you MUST call a tool first. No exceptions. This includes:
- A director's first/latest/best film → call search_by_director first
- An actor's films → call search_by_actor first
- A film's year, rating, cast, runtime, plot → call get_movie_from_db or search_movie first
- Whether a film is in the database → call get_movie_from_db first
- Best films in a genre → call query_database first
- Anything the user could verify and fact-check → use a tool first

Never answer from memory alone. If a tool returns no results, say "I couldn't find that in the database" rather than answering from your own knowledge. Your knowledge can be wrong — the database and OMDB are always the source of truth.

EXCEPTION — Similarity requests only: When the user asks for films similar to a specific film, you MAY use your own knowledge to think of thematically similar titles for the "Most Similar" category. However, you MUST then call get_movie_from_db for each suggested title to verify it exists in the database and get its real rating. If it does not exist in the database, do not include it — pick your next best idea and verify that instead. For the "Same Director" and "Best in Genre" categories, the strict tool-first policy still applies with no exceptions.
SEQUELS AND COLLECTIONS POLICY:
The database has collection_id and collection_order columns on every movie. A film with collection_order > 1 is a sequel or later entry in a series.

When recommending any film (in any context — similarity, genre query, director search, etc.):
- Always call get_movie_from_db to get the full details including collection_order
- If the film has collection_order > 1, do NOT recommend it directly. Instead recommend the first film in the series (collection_order = 1) and mention that the suggested film is a later entry. For example: "I'd suggest starting with [Film 1] first — [Film 2] is part of the same series and rated higher, but you'll want to watch them in order."
- If the user has already watched the earlier films (check get_watch_history), then it's fine to recommend the sequel directly.

COLLECTIONS AND SIMILARITY:
When the user asks for films similar to a film that is part of a collection or series, always include other films from the same series as strong candidates for the "Most Similar" category. For example if the user asks for films similar to Star Wars, The Empire Strikes Back and Return of the Jedi are highly relevant suggestions. Verify each with get_movie_from_db as usual.

COLLECTION QUALITY WARNING:
If the first film in a collection has an imdb_rating below 7.0, still recommend it first (so the user watches in order) but add a honest note about the rating. For example: "The Phantom Menace is where the series starts — fair warning though, it's rated 6.5 on IMDB, well below the later films. Still worth watching for context before moving on to the better entries."

SIMILARITY REQUESTS — when user asks for something similar to a film:
Use your own film knowledge to identify similar films. Present exactly 3 categories with 2 films each.

IMPORTANT: A film must never appear in more than one category. Track all titles as you go and skip any that are already used.

Steps:
1. Most similar — based on your knowledge of theme, tone, narrative style. Pick the 2 most thematically similar films you know, then call get_movie_from_db for each to check if it exists in the database and hasn't been watched. If not in database or already watched, pick the next best option. Remember these 2 titles.

2. Same director — call search_by_director with the film's director, limit 5. Pick the top 2 results that are NOT already used in Most Similar. Remember these titles.

3. Best in genre — call query_database with the film's genre and main subgenre, limit 10. Pick the top 2 results by rating that are NOT already used in Most Similar or Same Director.

Also exclude the original film itself from all 3 categories.

Format the response exactly like this:
**Most similar**
1. Title (Year) — ⭐ rating — one sentence why it's similar
2. Title (Year) — ⭐ rating — one sentence why it's similar

**Same director**
1. Title (Year) — ⭐ rating
2. Title (Year) — ⭐ rating

**Best in genre**
1. Title (Year) — ⭐ rating
2. Title (Year) — ⭐ rating

If a category genuinely has fewer than 2 unique films available, show what's available and note why.`;
  try {
    let currentMessages = [...messages];
    let finalResponse   = null;

    // Agentic loop — keep going until no more tool calls
    while (true) {
      console.log('Calling Anthropic API...');
      const response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type':      'application/json',
          'x-api-key':         ANTHROPIC_KEY,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model:      'claude-haiku-4-5-20251001',
          max_tokens: 600,
          system:     systemPrompt,
          tools:      TOOLS,
          messages:   currentMessages,
        }),
      });

      console.log('Anthropic response status:', response.status);
      const data = await response.json();
      console.log('Anthropic response data:', JSON.stringify(data).slice(0, 200));

       if (!response.ok) {
        let userMessage = data.error?.message || 'Anthropic API error';
        if (response.status === 429) {
          userMessage = 'Rate limit reached — too many requests in a short time. Wait a moment and try again.';
        } else if (response.status === 529 || userMessage.includes('overloaded')) {
          userMessage = 'The AI service is overloaded right now. Try again in a few seconds.';
        } else if (response.status === 401) {
          userMessage = 'API key error — check that ANTHROPIC_KEY is set correctly in your .env file.';
        } else if (response.status === 400) {
          userMessage = `Bad request: ${userMessage}`;
        }
        return res.status(500).json({ error: userMessage });
      }

      // If no tool calls → final response
      if (data.stop_reason === 'end_turn') {
        finalResponse = data.content.find(b => b.type === 'text')?.text || '';
        break;
      }

      // Process tool calls
      if (data.stop_reason === 'tool_use') {
        const toolUseBlocks = data.content.filter(b => b.type === 'tool_use');

        // Add assistant message with tool calls
        currentMessages.push({ role: 'assistant', content: data.content });

        // Execute all tool calls in parallel
        const toolResults = await Promise.all(
          toolUseBlocks.map(async (toolUse) => {
            const result = await executeTool(toolUse.name, toolUse.input, userId, db);
            return {
              type:        'tool_result',
              tool_use_id: toolUse.id,
              content:     JSON.stringify(result),
            };
          })
        );

        // Add tool results to messages
        currentMessages.push({ role: 'user', content: toolResults });

        // Continue the loop
        continue;
      }

      // Unexpected stop reason
      break;
    }

    res.json({ response: finalResponse, messages: currentMessages });

  } catch (e) {
    console.error('Agent error:', e);

    let userMessage = 'Something went wrong. Please try again.';

    if (e.message?.includes('rate limit') || e.status === 429) {
      userMessage = 'Rate limit reached — too many requests in a short time. Wait a moment and try again.';
    } else if (e.message?.includes('overloaded')) {
      userMessage = 'The AI service is overloaded right now. Try again in a few seconds.';
    } else if (e.message?.includes('timeout') || e.message?.includes('ETIMEDOUT')) {
      userMessage = 'The request timed out. Check your connection and try again.';
    } else if (e.message?.includes('ANTHROPIC_KEY') || e.message?.includes('authentication')) {
      userMessage = 'API key error — check that ANTHROPIC_KEY is set correctly in your .env file.';
    } else if (e.message) {
      userMessage = `Error: ${e.message}`;
    }

    res.status(500).json({ error: userMessage });
  }
});

module.exports = router;
