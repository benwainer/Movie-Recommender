require('dotenv').config();
const fetch = require('node-fetch');
const { getDb, saveDb, all, get, run } = require('./db');

const TMDB_TOKEN = process.env.TMDB_TOKEN;
const OMDB_KEY   = process.env.OMDB_KEY;
const BASE_TMDB  = 'https://api.themoviedb.org/3';
const BASE_OMDB  = 'https://www.omdbapi.com';

if (!TMDB_TOKEN) { console.error('ERROR: TMDB_TOKEN not set'); process.exit(1); }
if (!OMDB_KEY)   { console.error('ERROR: OMDB_KEY not set');   process.exit(1); }

const TMDB_HEADERS = { Authorization: `Bearer ${TMDB_TOKEN}` };

// ── Genre Classification System ───────────────────────────────────────────────

const MANUAL_OVERRIDES = {
  637: { primary: 'drama', tone: 'pure', secondary: null }, // Life is Beautiful
};

const SUBGENRE_TAGS = new Set([
  'action', 'adventure', 'animation', 'biography', 'comedy', 'crime',
  'documentary', 'drama', 'family', 'fantasy', 'film-noir', 'history',
  'horror', 'music', 'musical', 'mystery', 'romance', 'sci-fi', 'sport',
  'thriller', 'war', 'western',
]);

function buildResult(primary, tone = 'pure', secondary = null) {
  return { primary, tone, secondary };
}

function classifyGenre(omdbGenreString, tmdbId) {
  if (MANUAL_OVERRIDES[tmdbId]) return MANUAL_OVERRIDES[tmdbId];
  if (!omdbGenreString || omdbGenreString === 'N/A') return null;

  const genres = omdbGenreString.split(',').map(g => g.trim());
  const has = (g) => genres.includes(g);

  // Step 1: Animation always wins
  if (has('Animation')) return buildResult('animation');

  // Step 2: Documentary always wins
  if (has('Documentary')) return buildResult('documentary');

  // Step 3: Horror
  if (has('Horror')) {
    if (has('Comedy')) return buildResult('comedy');                       // Shaun of the Dead, The Menu
    if (has('Thriller') && has('Crime')) return buildResult('thriller');   // Silence of the Lambs, American Psycho
    return buildResult('horror');                                          // The Shining, Psycho, Get Out
  }

  // Step 4: War
  // Comedy beats War+Action (Tropic Thunder)
  if (has('War')) {
    if (has('Comedy')) return buildResult('comedy');                       // MASH, Jojo Rabbit, Great Dictator, Tropic Thunder
    if (has('Action')) return buildResult('action');                       // Fury, Hacksaw Ridge
    return buildResult('drama');                                           // 1917, Schindler's List, Dunkirk
  }

  // Step 5: Action + Comedy → dual appearance (action-comedy)
  if (has('Action') && has('Comedy')) {
    const actionFirst = genres[0] === 'Action';
    if (actionFirst) return buildResult('action', 'action-comedy', 'comedy');   // Rush Hour, Lethal Weapon
    return buildResult('comedy', 'action-comedy', 'action');                    // Comedy-first action comedies
  }

  // Step 6: Action alone
  if (has('Action')) {
    // Sport OR Biography → Drama (Creed II, Dangal, Ford v Ferrari)
    if (has('Sport') || has('Biography')) return buildResult('drama');
    return buildResult('action');
  }

  // Step 7: Thriller — Comedy always beats Thriller (checked above)
  if (has('Thriller') && !has('Comedy')) {
    if (has('Biography')) return buildResult('drama');                     // Captain Phillips, Argo
    return buildResult('thriller');                                        // Se7en, No Country, Gone Girl
  }

  // Step 7b: Mystery — Comedy always beats it — before Crime
  // This fixes Prisoners (Crime+Drama+Mystery → Thriller)
  if (has('Mystery') && !has('Comedy')) return buildResult('thriller');

  // Step 8: Crime
  if (has('Crime')) {
    if (has('Comedy'))   return buildResult('comedy');                     // Wolf of Wall Street, Lock Stock, Snatch
    if (has('Thriller')) return buildResult('thriller');                   // Se7en, Zodiac, Usual Suspects
    return buildResult('drama');                                           // Godfather, Goodfellas, Shawshank
  }

  // Step 10: Comedy — BEFORE Biography/History/Sport
  if (has('Comedy')) {
    if (has('Romance')) return buildResult('comedy');  // Silver Linings, 50 First Dates
    if (has('Family'))  return buildResult('comedy');  // Mrs Doubtfire, Elf
    if (has('Drama')) {
      const hasSerious = has('Biography') || has('History') ||
                         has('War')       || has('Crime')   ||
                         has('Thriller')  || has('Sci-Fi');
      if (!hasSerious) return buildResult('comedy');   // Don't Look Up, The Intern
      const comedyFirst = genres[0] === 'Comedy';
      if (comedyFirst) return buildResult('comedy', 'dramatic-comedy', 'drama');  // Last Vegas, Birdman
      return buildResult('drama', 'comedy-drama', 'comedy');                      // Green Book, Bucket List
    }
    return buildResult('comedy');
  }

  // Step 11: Biography, History, Sport → Drama
  // Only reached if no Comedy tag present
  if (has('Biography') || has('History') || has('Sport')) return buildResult('drama');

  // Step 12: Romance alone → Drama
  if (has('Romance')) return buildResult('drama');

  // Step 12b: Adventure + Fantasy → Action (LOTR, Narnia, Thor, Hobbit)
  if (has('Adventure') && has('Fantasy') && !has('Comedy')) return buildResult('action');

  //step 12c: Western=Action
  if (has('Western'))    return buildResult('action'); // Leone westerns → Action

  // Step 13: Drama
  if (has('Drama')) return buildResult('drama');

  // Step 14: Music/Musical → Drama
  if (has('Music') || has('Musical')) return buildResult('drama');

  // Step 15: Family → Comedy
  if (has('Family')) return buildResult('comedy');

  // Step 16: Fallback for setting-only genre tags
  
  if (has('Sci-Fi') || has('Fantasy') || has('Adventure')) return buildResult('drama'); // 2001 → Drama

  return null;
}

function parseImdbGenres(omdbGenreString, tmdbId) {
  const classification = classifyGenre(omdbGenreString, tmdbId);
  if (!classification) return { primary: null, tone: 'pure', secondary: null, subgenres: [] };

  const genres = omdbGenreString
    ? omdbGenreString.split(',').map(g => g.trim())
    : [];

  const subgenreSet = new Set();
  genres.forEach(g => {
    const normalized = g === 'Sci-Fi'    ? 'sci-fi'
                     : g === 'Film-Noir' ? 'film-noir'
                     : g.toLowerCase();
    if (SUBGENRE_TAGS.has(normalized)) subgenreSet.add(normalized);
  });

  if (classification.secondary) subgenreSet.add(classification.secondary);

  return {
    primary:   classification.primary,
    tone:      classification.tone,
    secondary: classification.secondary,
    subgenres: [...subgenreSet],
  };
}

async function getImdbId(tmdbId) {
  try {
    const res = await fetch(`${BASE_TMDB}/movie/${tmdbId}`, { headers: TMDB_HEADERS });
    if (!res.ok) return null;
    const data = await res.json();
    return data.imdb_id || null;
  } catch (e) { return null; }
}

async function getOmdbData(imdbId) {
  try {
    const res = await fetch(`${BASE_OMDB}/?i=${imdbId}&apikey=${OMDB_KEY}`);
    if (!res.ok) return null;
    const data = await res.json();
    if (data.Response === 'False') return null;
    return data.Genre || null;
  } catch (e) { return null; }
}

async function main() {
  const db = await getDb();

  // Add columns if they don't exist yet
  try { run(db, "ALTER TABLE movies ADD COLUMN tone TEXT DEFAULT 'pure'"); } catch(e) {}
  try { run(db, "ALTER TABLE movies ADD COLUMN secondary_genre TEXT"); } catch(e) {}

  const movies = all(db, 'SELECT id, tmdb_id, title, genre, tone FROM movies ORDER BY id');
  const total = movies.length;
  console.log(`\nFix-genres: processing ${total} movies...\n`);

  let changed   = 0;
  let unchanged = 0;
  let failed    = 0;
  const changes = {};
  let processed = 0;

  const BATCH = 3;
  for (let i = 0; i < movies.length; i += BATCH) {
    const batch = movies.slice(i, i + BATCH);

    await Promise.all(batch.map(async (movie, batchIdx) => {
      const globalIdx = i + batchIdx + 1;

      const imdbId = await getImdbId(movie.tmdb_id);
      if (!imdbId) { failed++; return; }

      const omdbGenres = await getOmdbData(imdbId);
      if (!omdbGenres) { failed++; return; }

      const { primary, tone, secondary, subgenres } = parseImdbGenres(omdbGenres, movie.tmdb_id);
      if (!primary) { unchanged++; return; }

      // Update genre, tone, secondary_genre
      run(db, 'UPDATE movies SET genre = ?, tone = ?, secondary_genre = ? WHERE id = ?',
        [primary, tone, secondary || null, movie.id]);

      // Re-insert subgenres
      run(db, 'DELETE FROM subgenres WHERE movie_id = ?', [movie.id]);
      [...new Set(subgenres)].forEach(sg => {
        run(db, 'INSERT OR IGNORE INTO subgenres (movie_id, subgenre) VALUES (?, ?)',
          [movie.id, sg]);
      });

      const prevTone = movie.tone || 'pure';
      if (primary !== movie.genre || tone !== prevTone) {
        const key = `${movie.genre} → ${primary}${tone !== 'pure' ? ` (${tone})` : ''}`;
        changes[key] = (changes[key] || 0) + 1;
        changed++;
        console.log(`[${globalIdx}/${total}] ${movie.title}: ${movie.genre} → ${primary}${tone !== 'pure' ? ` (${tone})` : ''}`);
      } else {
        unchanged++;
      }
    }));

    processed += batch.length;
    if (Math.floor(processed / 50) > Math.floor((processed - batch.length) / 50)) saveDb();
    await delay(200);
  }

  saveDb();

  console.log(`\nDone!`);
  console.log(`  Changed:   ${changed}`);
  console.log(`  Unchanged: ${unchanged}`);
  console.log(`  Failed:    ${failed}`);

  if (Object.keys(changes).length > 0) {
    console.log(`\nBreakdown:`);
    Object.entries(changes)
      .sort((a, b) => b[1] - a[1])
      .forEach(([k, v]) => console.log(`  ${k.padEnd(40)} ${v} films`));
  }
}

function delay(ms) { return new Promise(r => setTimeout(r, ms)); }
main().catch(err => { console.error('\nFailed:', err); process.exit(1); });
