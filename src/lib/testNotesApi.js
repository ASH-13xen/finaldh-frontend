// Fetch wrapper for /api/test-notes — Test Notes (each Prelims test's notes, filed by syllabus).
// Throws Error(message) on non-2xx, same as economyApi.js.

const request = async (path, { method = 'GET', body, form } = {}) => {
  const token = localStorage.getItem('token');
  const res = await fetch(`/api/test-notes${path}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    ...(form ? { body: form } : {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
};

const qs = (params) => {
  const s = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ''));
  return s.toString() ? `?${s}` : '';
};

export const OTHER = 'other';

export const getOverview = (subject) => request(`/${qs({ subject })}`);
export const getChapter = (key, { subject, set } = {}) => request(`/chapters/${encodeURIComponent(key || '_unplaced')}${qs({ subject, set })}`);
export const searchNotes = (subject, q) => request(`/search${qs({ subject, q })}`);
export const getTopicPyqs = (id) => request(`/topics/${id}/pyqs`);
export const checkPyq = (id, key) => request(`/pyqs/${id}/check`, { method: 'POST', body: { key } });

export const adminSets = () => request('/admin/sets');
export const adminUpload = ({ subject, title, file }) => {
  const form = new FormData();
  form.append('subject', subject);
  form.append('title', title);
  form.append('file', file);
  return request('/admin/sets', { method: 'POST', form });
};
export const adminUpdateSet = (id, patch) => request(`/admin/sets/${id}`, { method: 'PATCH', body: patch });
export const adminDeleteSet = (id) => request(`/admin/sets/${id}`, { method: 'DELETE' });
export const adminRun = (id, { steps = 'all', redo = false } = {}) => request(`/admin/sets/${id}/run`, { method: 'POST', body: { steps, redo } });
export const adminStop = (id) => request(`/admin/sets/${id}/stop`, { method: 'POST' });
export const adminTopics = (id) => request(`/admin/sets/${id}/topics`);
export const adminUpdateTopic = (id, patch) => request(`/admin/topics/${id}`, { method: 'PATCH', body: patch });
