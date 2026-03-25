import React from 'react';
import { getFlag } from './MovieCard';

const REASON_MAP = {
  watched:    { label: 'Watched',         cls: 'watched' },
  skip:       { label: 'Skipped',         cls: 'skip' },
  'too-long': { label: 'Too long',        cls: 'toolong' },
  country:    { label: 'Country blocked', cls: 'country' },
};

export default function HistoryPanel({ history, onReset, open, onClose, onSelectMovie }) {
  return (
    <>
      {/* Overlay */}
      <div
        className={`history-overlay${open ? ' open' : ''}`}
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer */}
      <div className={`history-drawer${open ? ' open' : ''}`} role="dialog" aria-label="Watch history">
        <div className="history-drawer__header">
          <div>
            <div className="history-drawer__title">History</div>
            <div className="history-drawer__subtitle">{history.length} film{history.length !== 1 ? 's' : ''} reviewed</div>
          </div>
          <div className="history-drawer__actions">
            {history.length > 0 && (
              <button className="reset-btn" onClick={onReset}>Reset all</button>
            )}
            <button className="icon-btn" onClick={onClose} aria-label="Close history">×</button>
          </div>
        </div>

        <div className="history-drawer__list" style={{ maxHeight: 'calc(100vh - 150px)', overflowY: 'auto' }}>
          {history.length === 0 && (
            <div style={{ textAlign: 'center', color: 'var(--text3)', fontSize: 13, padding: '32px 0' }}>
              No history yet
            </div>
          )}
          {history.map((item, i) => {
            const { label, cls } = REASON_MAP[item.reason] || REASON_MAP.skip;
            return (
              <div
                key={i}
                style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '8px 0', borderBottom: '1px solid var(--border)', cursor: onSelectMovie ? 'pointer' : 'default' }}
                onClick={() => { if (onSelectMovie) { onSelectMovie(item); onClose(); } }}
              >
                {item.poster_path
                  ? <img src={`https://image.tmdb.org/t/p/w92${item.poster_path}`} alt={item.title} style={{ width: 36, height: 54, objectFit: 'cover', borderRadius: 3, flexShrink: 0 }} />
                  : <div style={{ width: 36, height: 54, borderRadius: 3, flexShrink: 0, background: 'var(--bg3)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14 }}>🎬</div>
                }
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {item.title}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 2, textTransform: 'capitalize' }}>
                    {item.year}{item.genre ? ` · ${item.genre}` : ''}
                  </div>
                </div>
                <span className={`history-item__chip history-item__chip--${cls}`} style={{ fontSize: 11, flexShrink: 0 }}>{label}</span>
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}
