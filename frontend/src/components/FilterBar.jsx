import React, { useEffect, useState } from 'react';
import { getFlag } from './MovieCard';
import { getSubgenresForGenre } from '../api';

const GENRES = [
  'action',
  'animation',
  'comedy',
  'drama',
  'horror',
  'thriller',
];

const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

export default function FilterBar({
  genre, setGenre,
  subgenre, setSubgenre,
  fromYear, setFromYear,
  onSearch, loading,
  maxRating, setMaxRating,
  maxRuntime,
  blockedCountries, onUnblockCountry,
  blockedStreaming, onUnblockStreaming,
  blockedSubgenres, onUnblockSubgenre,
  onClearRuntime,
  historyCount, onOpenHistory,
}) {
  const [availableSubgenres, setAvailableSubgenres] = useState([]);
  const [loadingSubgenres, setLoadingSubgenres] = useState(false);

  useEffect(() => {
    if (!genre) return;
    if (typeof setSubgenre === 'function') setSubgenre('all');
    setLoadingSubgenres(true);
    getSubgenresForGenre(genre)
      .then(sgs => setAvailableSubgenres(sgs))
      .catch(() => setAvailableSubgenres([]))
      .finally(() => setLoadingSubgenres(false));
  }, [genre]);

  const hasFilters = maxRuntime !== null
    || (blockedCountries && blockedCountries.length > 0)
    || (blockedStreaming && blockedStreaming.length > 0)
    || (blockedSubgenres && blockedSubgenres.length > 0);

  return (
    <aside className="filter-sidebar">
      {/* Brand */}
      <div className="sidebar-brand">
        <div className="sidebar-brand__title">Movie Recommender</div>
        <div className="sidebar-brand__subtitle">Ranked by IMDB rating</div>
      </div>

      {/* Genre */}
      <div className="filter-group">
        <div className="filter-group__label">Genre</div>
        <select className="filter-select" value={genre} onChange={e => setGenre(e.target.value)}>
          {GENRES.map(g => <option key={g} value={g}>{cap(g)}</option>)}
        </select>

        {availableSubgenres.length > 0 && (
          <select
            className="filter-select"
            style={{ opacity: loadingSubgenres ? 0.5 : 1 }}
            value={subgenre}
            onChange={e => setSubgenre(e.target.value)}
            disabled={loadingSubgenres}
          >
            <option value="all">All {cap(genre)}</option>
            {availableSubgenres.map(sg => (
              <option key={sg} value={sg}>{cap(sg)}</option>
            ))}
          </select>
        )}

        {subgenre && subgenre !== 'all' && (
          <div className="subgenre-note">
            Showing "{cap(subgenre)}" films ·{' '}
            <button onClick={() => setSubgenre('all')}>clear</button>
          </div>
        )}
      </div>

      {/* Year */}
      <div className="filter-group">
        <div className="filter-group__label">From year</div>
        <input
          type="number"
          className="filter-input"
          value={fromYear}
          min={1920} max={2025}
          onChange={e => setFromYear(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && onSearch()}
        />
      </div>

      {/* Age rating */}
      <div className="filter-group">
        <div className="filter-group__label">Max age rating</div>
        <select className="filter-select" value={maxRating} onChange={e => setMaxRating(e.target.value)}>
          <option value="all">Any rating</option>
          <option value="הכל">הכל — All ages</option>
          <option value="PG">PG</option>
          <option value="12">12+</option>
          <option value="15">15+</option>
          <option value="18">18+</option>
        </select>
      </div>

      {/* CTA */}
      <div className="filter-group">
        <button className="suggest-btn" onClick={onSearch} disabled={loading}>
          {loading ? 'Loading…' : 'Suggest →'}
        </button>
      </div>

      {/* Active filters */}
      {hasFilters && (
        <div className="filter-group">
          <div className="filter-group__label">Active filters</div>
          <div className="filter-pills">
            {maxRuntime !== null && (
              <span className="filter-pill filter-pill--orange">
                Max {maxRuntime} min
                <button className="pill-remove" onClick={onClearRuntime}>×</button>
              </span>
            )}
            {(blockedCountries || []).map(c => (
              <span key={c} className="filter-pill filter-pill--purple">
                {getFlag(c)} {c} blocked
                <button className="pill-remove" onClick={() => onUnblockCountry(c)}>×</button>
              </span>
            ))}
            {(blockedStreaming || []).map(p => (
              <span key={p} className="filter-pill filter-pill--red">
                {p} blocked
                <button className="pill-remove" onClick={() => onUnblockStreaming(p)}>×</button>
              </span>
            ))}
            {(blockedSubgenres || []).map(sg => (
              <span key={sg} className="filter-pill filter-pill--orange" style={{ textTransform:'capitalize' }}>
                No {sg}
                <button className="pill-remove" onClick={() => onUnblockSubgenre(sg)}>×</button>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* History trigger */}
      {historyCount > 0 && (
        <div className="filter-group">
          <button className="history-trigger" onClick={onOpenHistory} style={{ width: '100%', justifyContent: 'space-between' }}>
            <span>View history</span>
            <span className="history-badge">{historyCount}</span>
          </button>
        </div>
      )}
    </aside>
  );
}
