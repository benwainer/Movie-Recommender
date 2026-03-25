import React, { useState } from 'react';
import { login, register } from '../api';

export default function LoginPage({ onLogin }) {
  const [mode, setMode]         = useState('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError]       = useState('');
  const [loading, setLoading]   = useState(false);

  const handle = async () => {
    setLoading(true);
    setError('');
    try {
      const data = mode === 'login'
        ? await login(username, password)
        : await register(username, password);
      onLogin(data.user);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const s = {
    page: {
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'var(--bg)',
    },
    card: {
      background: 'var(--bg2)',
      border: '1px solid var(--border)',
      borderRadius: 'var(--radius)',
      padding: '40px',
      width: '100%',
      maxWidth: '400px',
    },
    title: {
      fontFamily: 'var(--font-display)',
      fontSize: 28,
      fontWeight: 400,
      marginBottom: 8,
      color: 'var(--text)',
    },
    sub: {
      fontSize: 14,
      color: 'var(--text2)',
      marginBottom: 28,
    },
    label: {
      fontSize: 12,
      color: 'var(--text3)',
      textTransform: 'uppercase',
      letterSpacing: '0.05em',
      marginBottom: 6,
      display: 'block',
    },
    input: {
      width: '100%',
      background: 'var(--bg3)',
      border: '1px solid var(--border)',
      borderRadius: 'var(--radius-sm)',
      color: 'var(--text)',
      padding: '10px 14px',
      fontSize: 14,
      marginBottom: 16,
      boxSizing: 'border-box',
    },
    btn: {
      width: '100%',
      background: 'var(--accent-bg)',
      border: '1px solid var(--accent)',
      borderRadius: 'var(--radius-sm)',
      color: 'var(--accent)',
      padding: '11px',
      fontSize: 14,
      fontWeight: 600,
      cursor: 'pointer',
      opacity: loading ? 0.5 : 1,
      marginBottom: 16,
    },
    toggle: {
      textAlign: 'center',
      fontSize: 13,
      color: 'var(--text2)',
    },
    toggleBtn: {
      background: 'none',
      border: 'none',
      color: 'var(--accent)',
      cursor: 'pointer',
      fontSize: 13,
      padding: '0 4px',
    },
    error: {
      background: 'var(--red-bg)',
      border: '1px solid var(--red)',
      borderRadius: 'var(--radius-sm)',
      color: 'var(--red)',
      padding: '10px 14px',
      fontSize: 13,
      marginBottom: 16,
    },
  };

  return (
    <div style={s.page}>
      <div style={s.card}>
        <div style={s.title}>🎬 Movie Recommender</div>
        <div style={s.sub}>
          {mode === 'login' ? 'Sign in to your account' : 'Create a new account'}
        </div>

        {error && <div style={s.error}>{error}</div>}

        <label style={s.label}>Username</label>
        <input
          style={s.input}
          type="text"
          value={username}
          onChange={e => setUsername(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && handle()}
          placeholder="Enter username"
          autoFocus
        />

        <label style={s.label}>Password</label>
        <input
          style={s.input}
          type="password"
          value={password}
          onChange={e => setPassword(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && handle()}
          placeholder="Enter password"
        />

        <button style={s.btn} onClick={handle} disabled={loading}>
          {loading ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Account'}
        </button>

        <div style={s.toggle}>
          {mode === 'login' ? "Don't have an account?" : 'Already have an account?'}
          <button
            style={s.toggleBtn}
            onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); }}
          >
            {mode === 'login' ? 'Register' : 'Sign In'}
          </button>
        </div>
      </div>
    </div>
  );
}
