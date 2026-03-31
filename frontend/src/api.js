const BASE = '/api';

// ── Token management ──────────────────────────────────────────────────────────
export function getToken() {
  return localStorage.getItem('token');
}

export function setToken(token) {
  localStorage.setItem('token', token);
}

export function removeToken() {
  localStorage.removeItem('token');
}

export function getAuthHeaders() {
  const token = getToken();
  return token ? { 'Authorization': `Bearer ${token}` } : {};
}

// ── Auth API calls ────────────────────────────────────────────────────────────
export async function register(username, password) {
  const res = await fetch(`${BASE}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error);
  setToken(data.token);
  return data;
}

export async function login(username, password) {
  const res = await fetch(`${BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error);
  setToken(data.token);
  return data;
}

export async function logout() {
  removeToken();
}

export async function getMe() {
  const res = await fetch(`${BASE}/auth/me`, {
    headers: { ...getAuthHeaders() },
  });
  if (!res.ok) return null;
  return res.json();
}

export async function updatePrivacy(is_private) {
  const res = await fetch(`${BASE}/auth/privacy`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
    body: JSON.stringify({ is_private }),
  });
  return res.json();
}

// ── Community API calls ───────────────────────────────────────────────────────
export async function getCommunityFeed() {
  const res = await fetch(`${BASE}/community/feed`);
  return res.json();
}

export async function getCommunityUsers() {
  const res = await fetch(`${BASE}/community/users`);
  return res.json();
}

export async function getUserProfile(username) {
  const res = await fetch(`${BASE}/community/user/${username}`);
  return res.json();
}

// ── Movie recommendation ──────────────────────────────────────────────────────
export async function getRecommendation(genre, fromYear, subgenre, maxRating, streamingFilter = []) {
  let url = `${BASE}/recommend?genre=${encodeURIComponent(genre)}&fromYear=${fromYear}`;
  if (subgenre && subgenre !== 'all') url += `&subgenre=${encodeURIComponent(subgenre)}`;
  if (maxRating && maxRating !== 'all') url += `&maxRating=${encodeURIComponent(maxRating)}`;
  if (streamingFilter.length > 0) {
    url += `&streamingFilter=${streamingFilter.map(encodeURIComponent).join(',')}`;
  }
  const res = await fetch(url, { headers: { ...getAuthHeaders() } });
  if (!res.ok) throw new Error('Failed to fetch recommendation');
  return res.json();
}

export async function markWatched(movieId) {
  const res = await fetch(`${BASE}/watched`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
    body: JSON.stringify({ movie_id: movieId }),
  });
  return res.json();
}

export async function markSkip(movieId) {
  const res = await fetch(`${BASE}/skip`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
    body: JSON.stringify({ movie_id: movieId }),
  });
  return res.json();
}

export async function markTooLong(movieId, runtime) {
  const res = await fetch(`${BASE}/too-long`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
    body: JSON.stringify({ movie_id: movieId, runtime }),
  });
  return res.json();
}

export async function blockCountry(country, movieId) {
  const res = await fetch(`${BASE}/block-country`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
    body: JSON.stringify({ country, movie_id: movieId }),
  });
  return res.json();
}

export async function unblockCountry(country) {
  const res = await fetch(`${BASE}/block-country/${encodeURIComponent(country)}`, {
    method: 'DELETE',
    headers: { ...getAuthHeaders() },
  });
  return res.json();
}

export async function blockStreaming(providerName) {
  const res = await fetch(`${BASE}/block-streaming`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
    body: JSON.stringify({ provider_name: providerName }),
  });
  return res.json();
}

export async function unblockStreaming(providerName) {
  const res = await fetch(`${BASE}/block-streaming/${encodeURIComponent(providerName)}`, {
    method: 'DELETE',
    headers: { ...getAuthHeaders() },
  });
  return res.json();
}

export async function blockSubgenre(subgenre) {
  const res = await fetch(`${BASE}/block-subgenre`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
    body: JSON.stringify({ subgenre }),
  });
  return res.json();
}

export async function unblockSubgenre(subgenre) {
  const res = await fetch(`${BASE}/block-subgenre/${encodeURIComponent(subgenre)}`, {
    method: 'DELETE',
    headers: { ...getAuthHeaders() },
  });
  return res.json();
}

export async function getPreferences() {
  const res = await fetch(`${BASE}/preferences`, {
    headers: { ...getAuthHeaders() },
  });
  return res.json();
}

export async function patchPreferences(body) {
  const res = await fetch(`${BASE}/preferences`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
    body: JSON.stringify(body),
  });
  return res.json();
}

export async function resetPreferences() {
  const res = await fetch(`${BASE}/preferences`, {
    method: 'DELETE',
    headers: { ...getAuthHeaders() },
  });
  return res.json();
}

export async function getHistory() {
  const res = await fetch(`${BASE}/history`, {
    headers: { ...getAuthHeaders() },
  });
  return res.json();
}

export async function getMovieById(id) {
  const res = await fetch(`${BASE}/movie/${id}`, {
    headers: { ...getAuthHeaders() },
  });
  return res.json();
}

export async function getGenres() {
  const res = await fetch(`${BASE}/genres`);
  return res.json();
}

export async function getSubgenresForGenre(genre) {
  const res = await fetch(`${BASE}/subgenres?genre=${encodeURIComponent(genre)}`);
  return res.json();
}
