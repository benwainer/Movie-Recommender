require('dotenv').config();
const express = require('express');
const cors    = require('cors');
const { getDb } = require('./db');

const app  = express();
const PORT = process.env.PORT || 3001;

app.use(cors({ origin: ['http://localhost:5173', 'http://localhost:3000'] }));
app.use(express.json());

async function start() {
  await getDb();
  console.log('Database ready');

  const moviesRouter              = require('./routes/movies');
  const { router: authRouter }    = require('./routes/auth');
  const communityRouter           = require('./routes/community');
  const agentRouter               = require('./routes/agent');

  app.use('/api/movies',    moviesRouter);
  app.use('/api/auth',      authRouter);
  app.use('/api/community', communityRouter);
  app.use('/api/agent',     agentRouter);
  app.use('/api',           moviesRouter); // keep existing /api routes working

  app.get('/health', (req, res) => res.json({ status: 'ok' }));

  app.listen(PORT, () => {
    console.log(`Movie Recommender API → http://localhost:${PORT}`);
  });
}

start().catch(err => { console.error('Failed to start:', err); process.exit(1); });
