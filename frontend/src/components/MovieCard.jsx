import React from 'react';

const COUNTRY_FLAGS = {
  'United States of America':'🇺🇸','United Kingdom':'🇬🇧','India':'🇮🇳',
  'South Korea':'🇰🇷','France':'🇫🇷','Italy':'🇮🇹','Japan':'🇯🇵',
  'Australia':'🇦🇺','Ireland':'🇮🇪','Mexico':'🇲🇽','Denmark':'🇩🇰',
  'Germany':'🇩🇪','Spain':'🇪🇸','Canada':'🇨🇦','New Zealand':'🇳🇿',
  'China':'🇨🇳','Hong Kong':'🇭🇰','Sweden':'🇸🇪','Norway':'🇳🇴',
  'Brazil':'🇧🇷','Argentina':'🇦🇷','Russia':'🇷🇺','Israel':'🇮🇱',
  'Austria':'🇦🇹','Belgium':'🇧🇪','Netherlands':'🇳🇱','Poland':'🇵🇱',
  'Czech Republic':'🇨🇿','Thailand':'🇹🇭','Taiwan':'🇹🇼',
};

export function getFlag(country) { return COUNTRY_FLAGS[country] || '🏳️'; }


const STREAMING_COLORS = {
  'Netflix':             { bg: 'rgba(229,9,20,0.14)',   color: '#e5091f', border: 'rgba(229,9,20,0.28)' },
  'Amazon Prime Video':  { bg: 'rgba(0,168,225,0.12)',  color: '#00a8e1', border: 'rgba(0,168,225,0.25)' },
  'Apple TV+':           { bg: 'rgba(200,200,210,0.08)',color: '#c8c8d0', border: 'rgba(255,255,255,0.15)' },
  'Disney Plus':         { bg: 'rgba(17,60,207,0.14)',  color: '#6b8af5', border: 'rgba(107,138,245,0.28)' },
  'Disney+':             { bg: 'rgba(17,60,207,0.14)',  color: '#6b8af5', border: 'rgba(107,138,245,0.28)' },
  'HBO Max':             { bg: 'rgba(155,135,245,0.12)',color: '#9b87f5', border: 'rgba(155,135,245,0.25)' },
  'Max':                 { bg: 'rgba(155,135,245,0.12)',color: '#9b87f5', border: 'rgba(155,135,245,0.25)' },
  'Hulu':                { bg: 'rgba(28,231,131,0.10)', color: '#1ce783', border: 'rgba(28,231,131,0.22)' },
  'Paramount+':          { bg: 'rgba(0,100,255,0.12)',  color: '#5b8af5', border: 'rgba(91,138,245,0.25)' },
  'Peacock':             { bg: 'rgba(150,150,200,0.10)',color: '#aaa',    border: 'rgba(170,170,200,0.2)' },
  'Showtime':            { bg: 'rgba(200,0,0,0.12)',    color: '#e06060', border: 'rgba(224,96,96,0.25)' },
  'Mubi':                { bg: 'rgba(100,100,120,0.12)',color: '#999',    border: 'rgba(150,150,170,0.2)' },
};

function Stars({ rating }) {
  const filled = Math.round(rating / 2);
  return (
    <div className="stars">
      {Array.from({ length: 5 }, (_, i) => (
        <span key={i} className={i < filled ? '' : 'stars__empty'}>★</span>
      ))}
    </div>
  );
}


function StreamingChip({ name, onBlock, blocked }) {
  const style = STREAMING_COLORS[name] || { bg: 'rgba(100,100,120,0.12)', color: '#999', border: 'rgba(150,150,170,0.2)' };
  return (
    <span
      className={`chip chip--streaming${blocked ? ' chip--blocked' : ''}`}
      style={blocked ? {} : { background: style.bg, color: style.color, borderColor: style.border }}
    >
      {name}
      {!blocked && onBlock && (
        <button
          className="chip__remove"
          onClick={() => onBlock(name)}
          title={`I don't have ${name}`}
        >×</button>
      )}
    </span>
  );
}

function SubgenreChip({ name, onBlock }) {
  return (
    <span className="chip chip--genre" style={{ textTransform: 'capitalize' }}>
      {name}
      {onBlock && (
        <button className="chip__remove" onClick={() => onBlock(name)} title={`Block ${name} films`}>
          ×
        </button>
      )}
    </span>
  );
}

export default function MovieCard({
  movie, remaining, sequelWarning,
  onWatched, onSkip, onTooLong, onBlockCountry,
  onBlockStreaming, blockedStreaming = [],
  onBlockSubgenre,
  loading,
}) {
  const flag     = getFlag(movie.country);
  const runtimeH = movie.runtime ? `${Math.floor(movie.runtime / 60)}h ${movie.runtime % 60}m` : '—';

  return (
    <div className="movie-card">
      {/* Hero poster */}
      <div className="movie-hero">
        {movie.poster && (
          <div
            className="movie-hero__backdrop"
            style={{ backgroundImage: `url(${movie.poster})` }}
          />
        )}
        {movie.poster
          ? <img className="movie-hero__poster" src={movie.poster} alt={movie.title} />
          : <div className="movie-hero__fallback">🎬</div>
        }
        <div className="movie-hero__scrim" />

        <div className="movie-hero__title-block">
          <div className="movie-title">{movie.title}</div>
          <div className="movie-meta-row">
            <span className="meta-item">{flag} {movie.country}</span>
            <span className="meta-dot" />
            <span className="meta-item">{movie.year || '—'}</span>
            <span className="meta-dot" />
            <span className="meta-item" style={{ textTransform: 'capitalize' }}>{movie.genre}</span>
            {movie.runtime && (
              <>
                <span className="meta-dot" />
                <span className="meta-item">{runtimeH}</span>
              </>
            )}
            {movie.tone && movie.tone !== 'pure' && (
              <span style={{
                fontSize: 11,
                padding: '2px 8px',
                borderRadius: 4,
                background: movie.tone === 'comedy-drama'
                  ? 'rgba(155,135,245,0.15)'
                  : movie.tone === 'dramatic-comedy'
                  ? 'rgba(232,201,109,0.15)'
                  : 'rgba(232,153,90,0.15)',
                border: `1px solid ${
                  movie.tone === 'comedy-drama'    ? '#9b87f544' :
                  movie.tone === 'dramatic-comedy' ? '#e8c96d44' :
                                                     '#e8995a44'
                }`,
                color: movie.tone === 'comedy-drama'    ? '#9b87f5' :
                       movie.tone === 'dramatic-comedy' ? '#e8c96d' :
                                                          '#e8995a',
                fontWeight: 500,
                letterSpacing: '0.02em',
              }}>
                {movie.tone === 'comedy-drama'    ? 'Comedic Drama'    :
                 movie.tone === 'dramatic-comedy' ? 'Dramatic Comedy'  :
                                                    'Action Comedy'}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Sequel teaser */}
      {sequelWarning && (
        <div className="sequel-banner">
          <span>🎬</span>
          <span>This is an earlier film in a series — a highly-rated sequel awaits once you've seen this one.</span>
        </div>
      )}

      {/* Body */}
      <div className="movie-body">
        {/* Primary stats: Rating + Stars */}
        <div className="stats-primary">
          <div className="stat-card stat-card--imdb">
            <div className="stat-card__label">IMDB Rating</div>
            <div className="stat-card__value">{movie.imdb_rating?.toFixed(1) ?? '—'}</div>
            <Stars rating={movie.imdb_rating || 0} />
          </div>
          <div className="stat-card">
            <div className="stat-card__label">Popularity</div>
            <div className="stat-card__value" style={{ fontSize: 16 }}>
              {movie.vote_count ? movie.vote_count.toLocaleString() : '—'}
            </div>
            <div style={{ fontSize: 10, color: 'var(--text3)', marginTop: 5 }}>votes</div>
          </div>
        </div>

        {/* Secondary stats row */}
        <div className="stats-secondary">
          <div className="stat-inline">
            <div className="stat-inline__label">Runtime</div>
            <div className="stat-inline__value">{runtimeH}</div>
          </div>
          <div className="stat-inline">
            <div className="stat-inline__label">Year</div>
            <div className="stat-inline__value">{movie.year || '—'}</div>
          </div>
          <div className="stat-inline">
            <div className="stat-inline__label">Country</div>
            <div className="stat-inline__value">{flag} {movie.country}</div>
          </div>
        </div>

        {/* Plot */}
        <p className="movie-plot">{movie.overview || 'No description available.'}</p>

        {movie.tone === 'comedy-drama' && (
          <p style={{ fontSize:13, color:'#9b87f5', fontStyle:'italic', marginBottom:12, marginTop:-8 }}>
            Primarily a drama with strong comedic elements — also appears in Comedy search.
          </p>
        )}
        {movie.tone === 'dramatic-comedy' && (
          <p style={{ fontSize:13, color:'#e8c96d', fontStyle:'italic', marginBottom:12, marginTop:-8 }}>
            Primarily a comedy with significant dramatic weight — also appears in Drama search.
          </p>
        )}
        {movie.tone === 'action-comedy' && (
          <p style={{ fontSize:13, color:'#e8995a', fontStyle:'italic', marginBottom:12, marginTop:-8 }}>
            Action and comedy in equal measure — also appears in {movie.genre === 'action' ? 'Comedy' : 'Action'} search.
          </p>
        )}

        {/* Subgenres */}
        {movie.subgenres?.length > 0 && (
          <>
            <div className="chip-section-label">Subgenres — × to block</div>
            <div className="chip-row">
              {movie.subgenres.map(s => (
                <SubgenreChip key={s} name={s} onBlock={onBlockSubgenre ? () => onBlockSubgenre(s, movie.id) : null} />
              ))}
            </div>
          </>
        )}

        {/* Streaming */}
        <div className="chip-section-label">Streaming — × if you don't have it</div>
        {movie.streaming?.length > 0
          ? (
            <div className="chip-row">
              {movie.streaming.map(s => (
                <StreamingChip key={s} name={s} onBlock={onBlockStreaming} blocked={blockedStreaming.includes(s)} />
              ))}
            </div>
          )
          : <p style={{ fontSize: 13, color: 'var(--text3)', marginBottom: 16 }}>Not on major streaming platforms</p>
        }

        {/* Action buttons */}
        <hr className="divider" />
        <div className="action-grid">
          <button
            className="action-btn action-btn--watched"
            disabled={loading}
            onClick={() => onWatched(movie.id)}
          >
            <span className="action-btn__icon">✓</span>
            Watched
          </button>
          <button
            className="action-btn action-btn--skip"
            disabled={loading}
            onClick={() => onSkip(movie.id)}
          >
            <span className="action-btn__icon">→</span>
            Skip
          </button>
          <button
            className="action-btn action-btn--toolong"
            disabled={loading}
            onClick={() => onTooLong(movie.id, movie.runtime)}
          >
            <span className="action-btn__icon">⏱</span>
            Too long
          </button>
          <button
            className="action-btn action-btn--country"
            disabled={loading}
            onClick={() => onBlockCountry(movie.country, movie.id)}
            title={`No more ${movie.country} films`}
          >
            <span className="action-btn__icon">{flag}</span>
            Block country
          </button>
        </div>
      </div>

      {/* Footer */}
      {remaining !== undefined && (
        <div className="movie-footer">
          <span className="remaining-count">
            <strong>{remaining}</strong> film{remaining !== 1 ? 's' : ''} remaining
          </span>
        </div>
      )}
    </div>
  );
}
