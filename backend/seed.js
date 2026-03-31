require('dotenv').config();
const fetch = require('node-fetch');
const { getDb, saveDb, all, get, run } = require('./db');

const TMDB_TOKEN = process.env.TMDB_TOKEN;
const OMDB_KEY   = process.env.OMDB_KEY;
const REGION     = process.env.TMDB_REGION || 'IL';
const BASE_TMDB      = 'https://api.themoviedb.org/3';
const BASE_OMDB      = 'https://www.omdbapi.com';
const PAGES_PER_GENRE = 20;
const MIN_IMDB_VOTES  = 10000;

if (!TMDB_TOKEN) { console.error('ERROR: TMDB_TOKEN not set in .env'); process.exit(1); }
if (!OMDB_KEY)   { console.error('ERROR: OMDB_KEY not set in .env');   process.exit(1); }

// ── Genre Classification System ───────────────────────────────────────────────

// Manual overrides — checked first, always wins
const MANUAL_OVERRIDES = {
  637: { primary: 'drama', tone: 'pure', secondary: null }, // Life is Beautiful
};

// All known subgenre tags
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
  if (has('Western'))    return buildResult('action');

  // Step 13: Drama
  if (has('Drama')) return buildResult('drama');

  // Step 14: Music/Musical → Drama
  if (has('Music') || has('Musical')) return buildResult('drama');

  // Step 15: Family → Comedy
  if (has('Family')) return buildResult('comedy');

  // Step 16: Fallback for setting-only genre tags
   // Leone westerns → Action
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
    const normalized = g === 'Sci-Fi' ? 'sci-fi'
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

const TMDB_HEADERS = { Authorization: `Bearer ${TMDB_TOKEN}` };

// Israeli age rating system — order matters for "max rating" filtering
// Lower number = more permissive
const IL_RATING_ORDER = {
  'הכל': 1,   // All audiences
  'PG':  2,   // Parental guidance
  '12':  3,   // 12+
  '15':  4,   // 15+
  '18':  5,   // 18+ / adults only
};

// TMDB sometimes uses these Israeli certification strings
const IL_RATING_ALIASES = {
  'All': 'הכל',
  'הכל': 'הכל',
  'PG': 'PG',
  '12+': '12',
  '12': '12',
  '15+': '15',
  '15': '15',
  '18+': '18',
  '18': '18',
};

// TMDB genre IDs — we use these to discover films
// Primary genre is determined by IMDB (from OMDB), not TMDB
const GENRES = {
  action: 28, animation: 16, comedy: 35, crime: 80,
  drama: 18, fantasy: 14, history: 36, horror: 27,
  mystery: 9648, romance: 10749, 'sci-fi': 878,
  thriller: 53, war: 10752, western: 37,
};


async function tmdbGet(path, params = {}) {
  const url = new URL(`${BASE_TMDB}${path}`);
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  const res = await fetch(url.toString(), { headers: TMDB_HEADERS });
  if (!res.ok) throw new Error(`TMDB ${path} → ${res.status}`);
  return res.json();
}

async function omdbGet(imdbId) {
  const res = await fetch(`${BASE_OMDB}/?i=${imdbId}&apikey=${OMDB_KEY}`);
  if (!res.ok) throw new Error(`OMDB ${imdbId} → ${res.status}`);
  return res.json();
}

async function fetchFullMovieData(tmdbId) {
  try {
    const [details, providers, releaseDates] = await Promise.all([
      tmdbGet(`/movie/${tmdbId}`),
      tmdbGet(`/movie/${tmdbId}/watch/providers`),
      tmdbGet(`/movie/${tmdbId}/release_dates`),
    ]);

    if (details.adult === true) return null;
    if (!details.imdb_id) return null;

    // Extract Israeli age rating from TMDB release_dates
    let ageRating = null;
    let ageRatingOrder = 99;
    const ilRelease = (releaseDates?.results || []).find(r => r.iso_3166_1 === 'IL');
    if (ilRelease) {
      const cert = ilRelease.release_dates?.find(r => r.certification)?.certification;
      if (cert) {
        const normalized = IL_RATING_ALIASES[cert];
        if (normalized) {
          ageRating = normalized;
          ageRatingOrder = IL_RATING_ORDER[normalized] || 99;
        }
      }
    }
    // Fall back to US rating mapped to Israeli equivalent if no IL cert found
    if (!ageRating) {
      const usRelease = (releaseDates?.results || []).find(r => r.iso_3166_1 === 'US');
      const usCert = usRelease?.release_dates?.find(r => r.certification)?.certification;
      const US_TO_IL = { 'G': 'הכל', 'PG': 'PG', 'PG-13': '12', 'R': '15', 'NC-17': '18' };
      if (usCert && US_TO_IL[usCert]) {
        ageRating = US_TO_IL[usCert];
        ageRatingOrder = IL_RATING_ORDER[ageRating] || 99;
      }
    }

    const omdb = await omdbGet(details.imdb_id);
    if (omdb.Response === 'False') return null;

    const imdbRating = omdb.imdbRating !== 'N/A' ? parseFloat(omdb.imdbRating)            : null;
    const imdbVotes  = omdb.imdbVotes  !== 'N/A' ? parseInt(omdb.imdbVotes.replace(/,/g,'')): 0;
    const runtime    = omdb.Runtime    !== 'N/A' ? parseInt(omdb.Runtime)                  : details.runtime || null;

    if (!imdbRating || imdbVotes < MIN_IMDB_VOTES) return null;

    const director = omdb.Director && omdb.Director !== 'N/A' ? omdb.Director.trim() : null;

    const actorsList = omdb.Actors && omdb.Actors !== 'N/A'
      ? omdb.Actors.split(',').map(a => a.trim())
      : [];

    const actor1 = actorsList[0] || null;
    const actor2 = actorsList[1] || null;
    const actor3 = actorsList[2] || null;
    const actor4 = actorsList[3] || null;

    // ── Genre from IMDB ──────────────────────────────────────────────────────
    const { primary, tone, secondary, subgenres } = parseImdbGenres(omdb.Genre, tmdbId);

    // ── Collection / sequel info ─────────────────────────────────────────────
    // TMDB groups sequels into collections (e.g. "Lord of the Rings Collection")
    // collection_order is the film's position in the series (1, 2, 3...)
    let collectionId    = null;
    let collectionOrder = null;

    if (details.belongs_to_collection?.id) {
      collectionId = details.belongs_to_collection.id;
      try {
        const collection = await tmdbGet(`/collection/${collectionId}`);
        // Find this movie's position in the collection
        const parts = collection.parts || [];
        parts.sort((a, b) => {
          // Sort by release date to get chronological order
          return (a.release_date || '').localeCompare(b.release_date || '');
        });
        const idx = parts.findIndex(p => p.id === tmdbId);
        collectionOrder = idx >= 0 ? idx + 1 : null;
      } catch (e) {
        // If collection fetch fails, still save the collection ID
      }
    }

    // ── Streaming providers ──────────────────────────────────────────────────
    const regionProviders = providers.results?.[REGION];
    const streamingNames  = [];
    if (regionProviders?.flatrate) {
      regionProviders.flatrate.forEach(p => {
        if (!streamingNames.includes(p.provider_name)) streamingNames.push(p.provider_name);
      });
    }

    const country = details.production_countries?.[0]?.name || null;

    return {
      runtime, country, imdbRating, imdbVotes,
      primary, tone, secondary, subgenres,
      collectionId, collectionOrder,
      streamingNames,
      ageRating, ageRatingOrder,
      director, actor1, actor2, actor3, actor4,
    };

  } catch (e) {
    return null;
  }
}

async function seedGenre(db, genreName, genreId) {
  let inserted = 0, filtered = 0;

  for (let page = 1; page <= PAGES_PER_GENRE; page++) {
    process.stdout.write(`  ${genreName.padEnd(12)} page ${page}/${PAGES_PER_GENRE} | inserted: ${inserted} filtered: ${filtered}\r`);

    let data;
    try {
      data = await tmdbGet('/discover/movie', {
        with_genres:        genreId,
        sort_by:            'vote_count.desc',
        'vote_count.gte':   200,
        'vote_average.gte': 4.0,
        without_genres:     '99,10770',
        include_adult:      false,
        without_keywords:   '180547',
        page,
        language:           'en-US',
      });
    } catch (e) {
      console.error(`\n  Error on page ${page}:`, e.message);
      continue;
    }

    if (!data.results?.length) break;

    const BATCH = 3;
    for (let i = 0; i < data.results.length; i += BATCH) {
      const batch = data.results.slice(i, i + BATCH);

      await Promise.all(batch.map(async (movie) => {
        if (movie.adult === true)            { filtered++; return; }
        if ((movie.vote_count || 0) < 150)   { filtered++; return; }
        if (get(db, 'SELECT id FROM movies WHERE tmdb_id = ?', [movie.id])) return;

        const year    = movie.release_date ? parseInt(movie.release_date.slice(0, 4)) : null;
        const details = await fetchFullMovieData(movie.id);
        if (!details) { filtered++; return; }

        // Use IMDB primary genre, fall back to TMDB genre name
        const finalGenre = details.primary || genreName;

        const result = run(db, `
          INSERT OR IGNORE INTO movies
            (tmdb_id, title, genre, year, runtime, imdb_rating, vote_count,
             popularity, country, overview, poster_path, age_rating, age_rating_order,
             tone, secondary_genre, director, actor1, actor2, actor3, actor4,collection_id, collection_order)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,?,?)
        `, [
          movie.id, movie.title, finalGenre, year,
          details.runtime, details.imdbRating, details.imdbVotes,
          Math.round(movie.popularity * 10) / 10,
          details.country || 'Unknown',
          movie.overview || '',
          movie.poster_path || null,
          details.ageRating || null,
          details.ageRatingOrder,
          details.tone || 'pure',
          details.secondary || null,
          details.director || null,
          details.actor1 || null,
          details.actor2 || null,
          details.actor3 || null,
          details.actor4 || null,
          details.collectionId || null,    // ← add these two
          details.collectionOrder || null, 
        ]);

        if (result.changes > 0) {
          inserted++;
          const dbRow = get(db, 'SELECT id FROM movies WHERE tmdb_id = ?', [movie.id]);
          if (dbRow) {
            // Save subgenres
            details.subgenres.forEach(sub => {
              run(db, 'INSERT OR IGNORE INTO subgenres (movie_id, subgenre) VALUES (?, ?)', [dbRow.id, sub]);
            });
            // Save streaming providers
            details.streamingNames.forEach(name => {
              run(db, 'INSERT INTO streaming_providers (movie_id, provider_name) VALUES (?, ?)', [dbRow.id, name]);
            });
          }
          if (inserted % 10 === 0) saveDb();
        }
      }));

      await new Promise(r => setTimeout(r, 250));
    }
  }

  saveDb();
  console.log(`  done  ${genreName.padEnd(12)}  ${String(inserted).padStart(4)} inserted   ${filtered} filtered`);
}

async function main() {
  console.log('\nMovie Recommender - Database Seeder');
  console.log(`Region: ${REGION}  |  Min IMDB votes: ${MIN_IMDB_VOTES.toLocaleString()}  |  Pages/genre: ${PAGES_PER_GENRE}`);
  console.log('Genres are now from IMDB. Sequels tracked via TMDB collections.\n');

  const db = await getDb();

  for (const [name, id] of Object.entries(GENRES)) {
    await seedGenre(db, name, id);
  }

  const stats = all(db, 'SELECT genre, COUNT(*) as count FROM movies GROUP BY genre ORDER BY count DESC');
  const total = get(db, 'SELECT COUNT(*) as c FROM movies');

  console.log('\nDone!\n');
  stats.forEach(s => console.log(`  ${s.genre.padEnd(14)} ${s.count} films`));
  console.log(`\n  Total: ${total.c} movies`);
}

main().catch(err => { console.error('\nSeed failed:', err); process.exit(1); });
