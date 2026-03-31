import React, { useState, useEffect, useCallback } from 'react';
import LoginPage     from './pages/LoginPage';
import CommunityPage from './pages/CommunityPage';
import AgentPage     from './pages/AgentPage';
import FilterBar     from './components/FilterBar';
import MovieCard     from './components/MovieCard';
import HistoryPanel  from './components/HistoryPanel';
import {
  getMe, logout, updatePrivacy,
  getRecommendation, markWatched, markSkip, markTooLong,
  blockCountry, unblockCountry,
  blockStreaming, unblockStreaming,
  blockSubgenre, unblockSubgenre,
  getPreferences, patchPreferences, resetPreferences, getHistory, getMovieById,
} from './api';

// ── Main recommendation UI ────────────────────────────────────────────────────
function MainApp() {
  const [genre, setGenre]       = useState('drama');
  const [fromYear, setFromYear] = useState('2000');
  const [subgenre, setSubgenre] = useState('all');
  const [maxRating, setMaxRating] = useState('all');
  const [movie, setMovie]       = useState(null);
  const [remaining, setRemaining]     = useState(null);
  const [sequelWarning, setSequelWarning] = useState(null);
  const [loading, setLoading]   = useState(false);
  const [error, setError]       = useState(null);
  const [noMore, setNoMore]     = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);

  const [streamingFilter, setStreamingFilter] = useState([]);

  const [maxRuntime,       setMaxRuntime]       = useState(null);
  const [blockedCountries, setBlockedCountries] = useState([]);
  const [blockedStreaming,  setBlockedStreaming] = useState([]);
  const [blockedSubgenres, setBlockedSubgenres] = useState([]);
  const [history, setHistory] = useState([]);
  const [pinnedMovie, setPinnedMovie] = useState(null); // movie loaded from history

  const refreshPrefs = useCallback(async () => {
    try {
      const p = await getPreferences();
      setMaxRuntime(p.maxRuntime);
      setBlockedCountries(p.blockedCountries || []);
      setBlockedStreaming(p.blockedStreaming || []);
      setBlockedSubgenres(p.blockedSubgenres || []);
    } catch {}
  }, []);

  const refreshHistory = useCallback(async () => {
    try { setHistory(await getHistory()); } catch {}
  }, []);

  const handleSearch = useCallback(async () => {
    setLoading(true); setError(null); setNoMore(false); setPinnedMovie(null);
    try {
      const data = await getRecommendation(genre, fromYear, subgenre, maxRating, streamingFilter);
      if (!data.movie) {
        setNoMore(true); setMovie(null); setSequelWarning(null);
      } else {
        setMovie(data.movie);
        setRemaining(data.remaining);
        setSequelWarning(data.sequel_warning || null);
        setMaxRuntime(data.preferences?.maxRuntime ?? null);
        setBlockedCountries(data.preferences?.blockedCountries ?? []);
        setBlockedStreaming(data.preferences?.blockedStreaming ?? []);
        setBlockedSubgenres(data.preferences?.blockedSubgenres ?? []);
      }
    } catch (e) {
      setError('Could not connect to the backend. Is the server running?');
    } finally { setLoading(false); }
  }, [genre, fromYear, subgenre, maxRating, streamingFilter]);

  const handleWatched = async (id) => { setLoading(true); await markWatched(id); await refreshHistory(); await handleSearch(); };
  const handleSkip    = async (id) => { setLoading(true); await markSkip(id);    await refreshHistory(); await handleSearch(); };
  const handleTooLong = async (id, runtime) => {
    setLoading(true);
    const r = await markTooLong(id, runtime);
    setMaxRuntime(r.new_max_runtime);
    await refreshHistory(); await handleSearch();
  };
  const handleBlockCountry = async (country, id) => {
    setLoading(true);
    await blockCountry(country, id);
    setBlockedCountries(prev => [...new Set([...prev, country])]);
    await refreshHistory(); await handleSearch();
  };
  const handleBlockStreaming = async (provider) => {
    setLoading(true);
    await blockStreaming(provider);
    setBlockedStreaming(prev => [...new Set([...prev, provider])]);
    await handleSearch();
  };
  const handleBlockSubgenre = async (sub, id) => {
    setLoading(true);
    await blockSubgenre(sub, id);
    setBlockedSubgenres(prev => [...new Set([...prev, sub])]);
    await refreshHistory(); await handleSearch();
  };
  const handleUnblockCountry  = async (c) => { await unblockCountry(c);  setBlockedCountries(prev => prev.filter(x => x !== c)); };
  const handleUnblockStreaming = async (p) => { await unblockStreaming(p); setBlockedStreaming(prev => prev.filter(x => x !== p)); };
  const handleUnblockSubgenre  = async (g) => { await unblockSubgenre(g); setBlockedSubgenres(prev => prev.filter(x => x !== g)); };
  const handleClearRuntime = async () => {
    await patchPreferences({ clear_runtime: true });
    setMaxRuntime(null);
  };
  const handleSelectMovie = async (item) => {
    setLoading(true);
    try {
      const data = await getMovieById(item.id);
      setPinnedMovie(data);
      setMovie(null);
      setNoMore(false);
      setError(null);
    } catch {}
    finally { setLoading(false); }
  };

  const handleReset = async () => {
    await resetPreferences();
    setMaxRuntime(null); setBlockedCountries([]); setBlockedStreaming([]); setBlockedSubgenres([]);
    setHistory([]); setMovie(null); setNoMore(false); setSequelWarning(null); setPinnedMovie(null);
  };

  useEffect(() => { refreshPrefs(); refreshHistory(); }, []);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') setHistoryOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="app-shell">
      <FilterBar
        genre={genre} setGenre={setGenre}
        subgenre={subgenre} setSubgenre={setSubgenre}
        fromYear={fromYear} setFromYear={setFromYear}
        maxRating={maxRating} setMaxRating={setMaxRating}
        onSearch={handleSearch} loading={loading}
        maxRuntime={maxRuntime}
        blockedCountries={blockedCountries}
        blockedStreaming={blockedStreaming}
        blockedSubgenres={blockedSubgenres}
        onUnblockCountry={handleUnblockCountry}
        onUnblockStreaming={handleUnblockStreaming}
        onUnblockSubgenre={handleUnblockSubgenre}
        onClearRuntime={handleClearRuntime}
        historyCount={history.length}
        onOpenHistory={() => setHistoryOpen(true)}
        streamingFilter={streamingFilter}
        setStreamingFilter={setStreamingFilter}
      />

      <div className="main-content">
        {error && <div className="error-box">{error}</div>}

        {pinnedMovie && (
          <>
            <button
              onClick={() => setPinnedMovie(null)}
              style={{
                background: 'none', border: '1px solid var(--border)',
                borderRadius: 'var(--radius-sm)', color: 'var(--text2)',
                padding: '6px 14px', cursor: 'pointer', fontSize: 13,
                marginBottom: 16,
              }}
            >
              ← Back to suggestions
            </button>
            <MovieCard
              movie={pinnedMovie}
              loading={loading}
              onWatched={handleWatched} onSkip={handleSkip}
              onTooLong={handleTooLong} onBlockCountry={handleBlockCountry}
              onBlockStreaming={handleBlockStreaming} blockedStreaming={blockedStreaming}
              onBlockSubgenre={handleBlockSubgenre}
            />
          </>
        )}

        {!pinnedMovie && !error && !movie && !noMore && !loading && (
          <div className="empty-state">Choose a genre and year, then click "Suggest →"</div>
        )}
        {!pinnedMovie && loading && !movie && (
          <div className="empty-state">Loading…</div>
        )}

        {!pinnedMovie && noMore && (
          <div className="no-more-state">
            <div className="no-more-state__title">No more films found</div>
            <div className="no-more-state__sub">Try adjusting filters or clearing some blocks.</div>
            <div className="no-more-state__actions">
              {maxRuntime !== null && (
                <button className="restore-btn restore-btn--orange" onClick={handleClearRuntime}>
                  Clear runtime filter
                </button>
              )}
              {blockedSubgenres.length > 0 && (
                <button className="restore-btn restore-btn--accent" onClick={() => blockedSubgenres.forEach(handleUnblockSubgenre)}>
                  Unblock all subgenres
                </button>
              )}
              {blockedCountries.length > 0 && (
                <button className="restore-btn restore-btn--purple" onClick={() => blockedCountries.forEach(handleUnblockCountry)}>
                  Unblock all countries
                </button>
              )}
            </div>
          </div>
        )}

        {!pinnedMovie && movie && (
          <MovieCard
            movie={movie} remaining={remaining} sequelWarning={sequelWarning}
            loading={loading}
            onWatched={handleWatched} onSkip={handleSkip}
            onTooLong={handleTooLong} onBlockCountry={handleBlockCountry}
            onBlockStreaming={handleBlockStreaming} blockedStreaming={blockedStreaming}
            onBlockSubgenre={handleBlockSubgenre}
          />
        )}
      </div>

      <HistoryPanel
        history={history}
        onReset={handleReset}
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        onSelectMovie={handleSelectMovie}
      />
    </div>
  );
}

// ── Root app with auth + navigation ──────────────────────────────────────────
export default function App() {
  const [user, setUser]               = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [page, setPage]               = useState('home');

  useEffect(() => {
    getMe()
      .then(u => setUser(u))
      .catch(() => setUser(null))
      .finally(() => setAuthLoading(false));
  }, []);

  const handleLogin = (userData) => setUser(userData);

  const handleLogout = () => {
    logout();
    setUser(null);
  };

  const handlePrivacyToggle = async () => {
    const newPrivacy = !user.is_private;
    await updatePrivacy(newPrivacy);
    setUser({ ...user, is_private: newPrivacy });
  };

  if (authLoading) return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text2)' }}>
      Loading...
    </div>
  );

  if (!user) return <LoginPage onLogin={handleLogin} />;

  const headerStyle = {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '12px 20px',
    borderBottom: '1px solid var(--border)',
    background: 'var(--bg2)',
  };

  const navBtnStyle = (active) => ({
    background: 'none',
    border: 'none',
    color: active ? 'var(--accent)' : 'var(--text2)',
    cursor: 'pointer',
    fontSize: 14,
    fontWeight: active ? 600 : 400,
    padding: '4px 8px',
  });

  return (
    <div>
      <div style={headerStyle}>
        <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
          <span style={{ fontFamily: 'var(--font-display)', fontSize: 18, color: 'var(--text)' }}>🎬 Movie Recommender</span>
          <button style={navBtnStyle(page === 'home')}      onClick={() => setPage('home')}>Home</button>
          <button style={navBtnStyle(page === 'community')} onClick={() => setPage('community')}>Community</button>
          <button style={navBtnStyle(page === 'agent')}     onClick={() => setPage('agent')}>AI Assistant</button>
        </div>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <span style={{ fontSize: 13, color: 'var(--text2)' }}>@{user.username}</span>
          <button
            onClick={handlePrivacyToggle}
            style={{ fontSize: 12, padding: '4px 10px', borderRadius: 6, border: '1px solid var(--border)', background: 'none', color: 'var(--text2)', cursor: 'pointer' }}
          >
            {user.is_private ? '🔒 Private' : '🌐 Public'}
          </button>
          <button
            onClick={handleLogout}
            style={{ fontSize: 12, padding: '4px 10px', borderRadius: 6, border: '1px solid var(--border)', background: 'none', color: 'var(--text2)', cursor: 'pointer' }}
          >
            Sign Out
          </button>
        </div>
      </div>

      {page === 'community' ? <CommunityPage currentUser={user} />
        : page === 'agent'   ? <AgentPage currentUser={user} />
        : <MainApp />
      }
    </div>
  );
}
