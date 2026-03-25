import React, { useEffect, useState } from 'react';
import { getCommunityFeed, getCommunityUsers, getUserProfile } from '../api';
import { getFlag } from '../components/MovieCard';

export default function CommunityPage({ currentUser }) {
  const [feed, setFeed]                 = useState([]);
  const [users, setUsers]               = useState([]);
  const [selectedUser, setSelectedUser] = useState(null);
  const [userProfile, setUserProfile]   = useState(null);
  const [loading, setLoading]           = useState(true);
  const [tab, setTab]                   = useState('feed');

  useEffect(() => {
    Promise.all([getCommunityFeed(), getCommunityUsers()])
      .then(([feedData, usersData]) => {
        setFeed(feedData);
        setUsers(usersData);
        setLoading(false);
      });
  }, []);

  const viewUser = async (username) => {
    setSelectedUser(username);
    const profile = await getUserProfile(username);
    setUserProfile(profile);
  };

  const s = {
    page:     { maxWidth: 800, margin: '0 auto', padding: '32px 20px' },
    title:    { fontFamily: 'var(--font-display)', fontSize: 28, fontWeight: 400, marginBottom: 4 },
    sub:      { fontSize: 14, color: 'var(--text2)', marginBottom: 24 },
    tabs:     { display: 'flex', gap: 8, marginBottom: 20 },
    tab:      (active) => ({
      padding: '8px 20px',
      borderRadius: 'var(--radius-sm)',
      border: `1px solid ${active ? 'var(--accent)' : 'var(--border)'}`,
      background: active ? 'var(--accent-bg)' : 'transparent',
      color: active ? 'var(--accent)' : 'var(--text2)',
      cursor: 'pointer',
      fontSize: 13,
      fontWeight: active ? 600 : 400,
    }),
    card:     {
      background: 'var(--bg2)',
      border: '1px solid var(--border)',
      borderRadius: 'var(--radius)',
      padding: '16px',
      marginBottom: 12,
      display: 'flex',
      gap: 14,
      alignItems: 'center',
    },
    poster:   {
      width: 48,
      height: 72,
      objectFit: 'cover',
      borderRadius: 4,
      background: 'var(--bg3)',
      flexShrink: 0,
    },
    movieTitle: { fontSize: 15, fontWeight: 500, color: 'var(--text)', marginBottom: 3 },
    meta:     { fontSize: 12, color: 'var(--text2)' },
    username: { fontSize: 13, color: 'var(--accent)', marginBottom: 4, cursor: 'pointer' },
    backBtn:  {
      background: 'none',
      border: '1px solid var(--border)',
      borderRadius: 'var(--radius-sm)',
      color: 'var(--text2)',
      padding: '6px 14px',
      cursor: 'pointer',
      fontSize: 13,
      marginBottom: 20,
    },
    userCard: {
      background: 'var(--bg2)',
      border: '1px solid var(--border)',
      borderRadius: 'var(--radius)',
      padding: '16px 20px',
      marginBottom: 10,
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      cursor: 'pointer',
    },
  };

  if (loading) return (
    <div style={{ padding: 40, color: 'var(--text2)', textAlign: 'center' }}>Loading community...</div>
  );

  // User profile view
  if (selectedUser && userProfile) {
    if (userProfile.error) return (
      <div style={s.page}>
        <button style={s.backBtn} onClick={() => { setSelectedUser(null); setUserProfile(null); }}>← Back</button>
        <div style={{ color: 'var(--text2)' }}>{userProfile.error}</div>
      </div>
    );

    return (
      <div style={s.page}>
        <button style={s.backBtn} onClick={() => { setSelectedUser(null); setUserProfile(null); }}>← Back</button>
        <div style={s.title}>{userProfile.user.username}</div>
        <div style={s.sub}>{userProfile.watched.length} films watched</div>
        {userProfile.watched.map((item, i) => (
          <div key={i} style={s.card}>
            {item.poster
              ? <img src={item.poster} alt={item.title} style={s.poster} />
              : <div style={{ ...s.poster, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20 }}>🎬</div>
            }
            <div>
              <div style={s.movieTitle}>{item.title}</div>
              <div style={s.meta}>{getFlag(item.country)} {item.country} · {item.year} · {item.genre} · ⭐ {item.imdb_rating?.toFixed(1)}</div>
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div style={s.page}>
      <div style={s.title}>Community</div>
      <div style={s.sub}>See what others are watching</div>

      <div style={s.tabs}>
        <button style={s.tab(tab === 'feed')}  onClick={() => setTab('feed')}>Recent Watches</button>
        <button style={s.tab(tab === 'users')} onClick={() => setTab('users')}>Members</button>
      </div>

      {tab === 'feed' && (
        feed.length === 0
          ? <div style={{ color: 'var(--text2)', textAlign: 'center', padding: 40 }}>No public watches yet.</div>
          : feed.map((item, i) => (
            <div key={i} style={s.card}>
              {item.poster
                ? <img src={item.poster} alt={item.title} style={s.poster} />
                : <div style={{ ...s.poster, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20 }}>🎬</div>
              }
              <div>
                <div style={s.username} onClick={() => viewUser(item.username)}>@{item.username}</div>
                <div style={s.movieTitle}>{item.title}</div>
                <div style={s.meta}>{getFlag(item.country)} {item.country} · {item.year} · {item.genre} · ⭐ {item.imdb_rating?.toFixed(1)}</div>
              </div>
            </div>
          ))
      )}

      {tab === 'users' && (
        users.length === 0
          ? <div style={{ color: 'var(--text2)', textAlign: 'center', padding: 40 }}>No public members yet.</div>
          : users.map((user, i) => (
            <div key={i} style={s.userCard} onClick={() => viewUser(user.username)}>
              <div>
                <div style={{ fontSize: 15, fontWeight: 500, color: 'var(--text)' }}>@{user.username}</div>
                <div style={{ fontSize: 12, color: 'var(--text2)' }}>Member since {new Date(user.created_at).getFullYear()}</div>
              </div>
              <div style={{ fontSize: 13, color: 'var(--text2)' }}>{user.watched_count} watched</div>
            </div>
          ))
      )}
    </div>
  );
}
