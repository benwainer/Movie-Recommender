require('dotenv').config();
const { getDb, all, get } = require('./db');

async function main() {
  const db = await getDb();

  console.log('\n========================================');
  console.log('  DATABASE AUDIT REPORT');
  console.log('========================================\n');

  const total = get(db, 'SELECT COUNT(*) as c FROM movies');
  console.log(`Total movies: ${total?.c ?? 0}\n`);

  console.log('── Movies per genre ──');
  const byGenre = all(db, `
    SELECT genre, COUNT(*) as count,
      ROUND(AVG(imdb_rating), 2) as avg_rating,
      ROUND(AVG(vote_count)) as avg_votes
    FROM movies GROUP BY genre ORDER BY count DESC
  `);
  byGenre.forEach(r =>
    console.log(`  ${r.genre.padEnd(14)} ${String(r.count).padStart(4)} films   avg rating: ${r.avg_rating}   avg votes: ${Number(r.avg_votes).toLocaleString()}`)
  );

  console.log('\n── Films with under 1,000 IMDB votes (should be empty) ──');
  const lowVotes = all(db, 'SELECT title, genre, vote_count FROM movies WHERE vote_count < 1000 ORDER BY vote_count LIMIT 10');
  if (!lowVotes.length) console.log('  None. Good!');
  else lowVotes.forEach(r => console.log(`  [${r.vote_count}] ${r.title} (${r.genre})`));

  console.log('\n── Suspicious titles ──');
  const keywords = ['porn','xxx','erotic','nude','sex tape','playboy','adult film'];
  const suspicious = all(db, `SELECT title, genre, vote_count FROM movies WHERE ${keywords.map(() => 'LOWER(title) LIKE ?').join(' OR ')}`, keywords.map(k => `%${k}%`));
  if (!suspicious.length) console.log('  None. Good!');
  else suspicious.forEach(r => console.log(`  WARNING: "${r.title}" (${r.genre}, ${r.vote_count} votes)`));

  console.log('\n── Top 5 per genre ──');
  const genres = all(db, 'SELECT DISTINCT genre FROM movies ORDER BY genre').map(r => r.genre);
  for (const genre of genres) {
    const top = all(db, `SELECT title, year, imdb_rating, vote_count, country FROM movies WHERE genre = ? ORDER BY imdb_rating DESC, vote_count DESC LIMIT 5`, [genre]);
    console.log(`\n  ${genre.toUpperCase()}`);
    top.forEach(r => console.log(`    ${r.imdb_rating?.toFixed(1)}  [${Number(r.vote_count).toLocaleString()} votes]  ${r.title} (${r.year}, ${r.country})`));
  }

  console.log('\n========================================\n');
}

main().catch(console.error);
