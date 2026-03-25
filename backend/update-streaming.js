/**
 * update-streaming.js — Updates streaming providers for all movies in the DB
 * Run with: node update-streaming.js
 * 
 * This is separate from seed.js so you can refresh streaming data anytime
 * without re-seeding everything. Safe to run multiple times.
 * Does NOT use OMDB so no daily limit concerns.
 */

require('dotenv').config();
const fetch = require('node-fetch');
const { getDb, saveDb, all, get, run } = require('./db');

const TMDB_TOKEN = process.env.TMDB_TOKEN;
const REGION     = process.env.TMDB_REGION || 'IL';
const BASE_TMDB  = 'https://api.themoviedb.org/3';

if (!TMDB_TOKEN) { console.error('ERROR: TMDB_TOKEN not set in .env'); process.exit(1); }

const HEADERS = { Authorization: `Bearer ${TMDB_TOKEN}` };

async function getProviders(tmdbId) {
  try {
    const url = `${BASE_TMDB}/movie/${tmdbId}/watch/providers`;
    const res = await fetch(url, { headers: HEADERS });
    if (!res.ok) return [];
    const data = await res.json();

    // Try IL first
    let regionData = data.results?.[REGION];
    let isUS = false;

    // Fall back to US if IL has nothing
    if (!regionData?.flatrate?.length && REGION !== 'US') {
      regionData = data.results?.['US'];
      isUS = true;
    }

    const names = [];
    if (regionData?.flatrate) {
      regionData.flatrate.forEach(p => {
        // Don't label as (US) — Disney+, Netflix etc. work in Israel too
        // TMDB just doesn't have complete IL data
        const name = p.provider_name;
        if (!names.includes(name)) names.push(name);
      });
    }
    return names;
  } catch (e) {
    return [];
  }
}

async function main() {
  const db = await getDb();

  const movies = all(db, 'SELECT id, tmdb_id, title FROM movies ORDER BY id');
  console.log(`\nUpdating streaming for ${movies.length} movies (region: ${REGION})...\n`);

  let updated = 0;
  let withStreaming = 0;

  for (let i = 0; i < movies.length; i++) {
    const movie = movies[i];
    process.stdout.write(`  [${i + 1}/${movies.length}] ${movie.title.substring(0, 40).padEnd(40)} \r`);

    // Delete existing streaming data for this movie
    run(db, 'DELETE FROM streaming_providers WHERE movie_id = ?', [movie.id]);

    // Fetch fresh streaming data
    const providers = await getProviders(movie.tmdb_id);

    if (providers.length > 0) {
      providers.forEach(name => {
        run(db, 'INSERT INTO streaming_providers (movie_id, provider_name) VALUES (?, ?)', [movie.id, name]);
      });
      withStreaming++;
    }

    updated++;

    // Save every 50 movies
    if (updated % 50 === 0) {
      saveDb();
      console.log(`  Saved progress (${updated}/${movies.length}, ${withStreaming} with streaming)`);
    }

    // Small delay to respect TMDB rate limits
    await new Promise(r => setTimeout(r, 100));
  }

  saveDb();

  console.log(`\nDone!`);
  console.log(`  Total movies:        ${movies.length}`);
  console.log(`  With streaming data: ${withStreaming}`);
  console.log(`  No streaming (${REGION}): ${movies.length - withStreaming}`);

  // Show top streaming services
  const topServices = all(db, `
    SELECT provider_name, COUNT(*) as count
    FROM streaming_providers
    GROUP BY provider_name
    ORDER BY count DESC
    LIMIT 10
  `);
  console.log(`\nTop streaming services in your DB:`);
  topServices.forEach(s => console.log(`  ${s.provider_name.padEnd(30)} ${s.count} films`));
}

main().catch(err => { console.error('\nFailed:', err); process.exit(1); });
