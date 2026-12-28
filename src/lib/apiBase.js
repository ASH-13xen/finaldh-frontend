// Where the API lives, for things fetch() doesn't load (an <img src>, a download link). Mirrors the fetch
// rewrite in main.jsx: VITE_API_URL in production, port 5000 on a local machine.
export function apiBase() {
  if (typeof window === 'undefined') return '';
  const { hostname, port, protocol } = window.location;
  if (hostname === 'localhost' || hostname === '127.0.0.1') return port === '5000' ? '' : `${protocol}//${hostname}:5000`;
  return (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
}

export const apiUrl = (path) => (!path || /^https?:/i.test(path) ? path : `${apiBase()}${path.startsWith('/') ? '' : '/'}${path}`);
