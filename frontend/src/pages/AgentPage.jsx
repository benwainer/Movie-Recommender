import React, { useState, useRef, useEffect } from 'react';
import { getAuthHeaders } from '../api';

const BASE = '/api';

export default function AgentPage({ currentUser }) {
  const [messages,    setMessages]    = useState([]);
  const [input,       setInput]       = useState('');
  const [loading,     setLoading]     = useState(false);
  const [apiMessages, setApiMessages] = useState([]);
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const sendMessage = async () => {
    if (!input.trim() || loading) return;

    const userMessage = input.trim();
    setInput('');
    setLoading(true);

    // Add user message to display
    setMessages(prev => [...prev, { role: 'user', content: userMessage }]);

    // Add to API messages history
    const newApiMessages = [...apiMessages, { role: 'user', content: userMessage }];

    try {
      const res = await fetch(`${BASE}/agent/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({ messages: newApiMessages }),
      });

      const data = await res.json();

      if (!res.ok) throw new Error(data.error || 'Failed');

      // Update API message history with full conversation including tool calls
      setApiMessages(data.messages);

      // Add assistant response to display
      setMessages(prev => [...prev, { role: 'assistant', content: data.response }]);

    } catch (e) {
      setMessages(prev => [...prev, {
        role: 'assistant',
        content: 'Sorry, something went wrong. Please try again.',
        error: true,
      }]);
    } finally {
      setLoading(false);
    }
  };

  const clearChat = () => {
    setMessages([]);
    setApiMessages([]);
  };

  const s = {
    page: {
      maxWidth: 800,
      margin: '0 auto',
      padding: '24px 20px',
      display: 'flex',
      flexDirection: 'column',
      height: 'calc(100vh - 80px)',
    },
    header: {
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 20,
    },
    title: {
      fontFamily: 'var(--font-display)',
      fontSize: 24,
      fontWeight: 400,
      color: 'var(--text)',
    },
    clearBtn: {
      background: 'none',
      border: '1px solid var(--border)',
      borderRadius: 'var(--radius-sm)',
      color: 'var(--text3)',
      padding: '6px 14px',
      cursor: 'pointer',
      fontSize: 13,
    },
    messagesContainer: {
      flex: 1,
      overflowY: 'auto',
      marginBottom: 16,
      display: 'flex',
      flexDirection: 'column',
      gap: 16,
    },
    emptyState: {
      flex: 1,
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      color: 'var(--text3)',
      gap: 12,
    },
    emptyIcon: {
      fontSize: 40,
    },
    emptyTitle: {
      fontSize: 18,
      color: 'var(--text2)',
    },
    suggestions: {
      display: 'flex',
      flexWrap: 'wrap',
      gap: 8,
      justifyContent: 'center',
      marginTop: 8,
    },
    suggestionBtn: {
      background: 'var(--bg2)',
      border: '1px solid var(--border)',
      borderRadius: 'var(--radius-sm)',
      padding: '8px 14px',
      cursor: 'pointer',
      fontSize: 13,
      color: 'var(--text2)',
    },
    message: (role) => ({
      display: 'flex',
      gap: 12,
      alignItems: 'flex-start',
      flexDirection: role === 'user' ? 'row-reverse' : 'row',
    }),
    avatar: (role) => ({
      width: 32,
      height: 32,
      borderRadius: '50%',
      background: role === 'user' ? 'var(--accent-bg)' : 'var(--bg3)',
      border: `1px solid ${role === 'user' ? 'var(--accent)' : 'var(--border)'}`,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      fontSize: 14,
      flexShrink: 0,
    }),
    bubble: (role, error) => ({
      maxWidth: '80%',
      padding: '12px 16px',
      borderRadius: 'var(--radius)',
      background: role === 'user' ? 'var(--accent-bg)' : 'var(--bg2)',
      border: `1px solid ${error ? 'var(--red)' : role === 'user' ? 'var(--accent)' : 'var(--border)'}`,
      color: error ? 'var(--red)' : 'var(--text)',
      fontSize: 14,
      lineHeight: 1.7,
      whiteSpace: 'pre-wrap',
    }),
    inputRow: {
      display: 'flex',
      gap: 10,
    },
    input: {
      flex: 1,
      background: 'var(--bg2)',
      border: '1px solid var(--border)',
      borderRadius: 'var(--radius-sm)',
      color: 'var(--text)',
      padding: '12px 16px',
      fontSize: 14,
      outline: 'none',
    },
    sendBtn: {
      background: 'var(--accent-bg)',
      border: '1px solid var(--accent)',
      borderRadius: 'var(--radius-sm)',
      color: 'var(--accent)',
      padding: '12px 20px',
      cursor: 'pointer',
      fontSize: 14,
      fontWeight: 600,
      opacity: loading ? 0.5 : 1,
    },
    loadingDots: {
      display: 'flex',
      gap: 4,
      padding: '12px 16px',
      background: 'var(--bg2)',
      border: '1px solid var(--border)',
      borderRadius: 'var(--radius)',
    },
    dot: (delay) => ({
      width: 8,
      height: 8,
      borderRadius: '50%',
      background: 'var(--text3)',
      animation: 'bounce 1.2s infinite',
      animationDelay: delay,
    }),
  };

  const SUGGESTIONS = [
    "What thrillers haven't I watched yet?",
    "Suggest a comedy under 2 hours",
    "Compare The Godfather and Goodfellas",
    "What are the best war films in the database?",
    "Find me something like No Country for Old Men",
    "What have I been watching lately?",
  ];

  return (
    <div style={s.page}>
      <style>{`
        @keyframes bounce {
          0%, 60%, 100% { transform: translateY(0); }
          30% { transform: translateY(-6px); }
        }
      `}</style>

      <div style={s.header}>
        <div style={s.title}>🎬 Movie Assistant</div>
        {messages.length > 0 && (
          <button style={s.clearBtn} onClick={clearChat}>Clear chat</button>
        )}
      </div>

      <div style={s.messagesContainer}>
        {messages.length === 0 ? (
          <div style={s.emptyState}>
            <div style={s.emptyIcon}>🎥</div>
            <div style={s.emptyTitle}>Ask me anything about movies</div>
            <div style={{ fontSize: 13, color: 'var(--text3)' }}>
              I can search OMDB, check your watch history, and recommend films
            </div>
            <div style={s.suggestions}>
              {SUGGESTIONS.map((suggestion, i) => (
                <button key={i} style={s.suggestionBtn} onClick={() => setInput(suggestion)}>
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            {messages.map((msg, i) => (
              <div key={i} style={s.message(msg.role)}>
                <div style={s.avatar(msg.role)}>
                  {msg.role === 'user' ? '👤' : '🎬'}
                </div>
                <div style={s.bubble(msg.role, msg.error)}>
                  {msg.content}
                </div>
              </div>
            ))}
            {loading && (
              <div style={s.message('assistant')}>
                <div style={s.avatar('assistant')}>🎬</div>
                <div style={s.loadingDots}>
                  <div style={s.dot('0s')} />
                  <div style={s.dot('0.2s')} />
                  <div style={s.dot('0.4s')} />
                </div>
              </div>
            )}
          </>
        )}
        <div ref={bottomRef} />
      </div>

      <div style={s.inputRow}>
        <input
          style={s.input}
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && !e.shiftKey && sendMessage()}
          placeholder="Ask about movies, get recommendations, compare films..."
          disabled={loading}
          autoFocus
        />
        <button style={s.sendBtn} onClick={sendMessage} disabled={loading}>
          {loading ? '...' : 'Send'}
        </button>
      </div>
    </div>
  );
}
