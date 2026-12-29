// Fetch wrapper for the Master Files: /api/economy for Economy, /api/master/<subject> for the
// others (same API). Throws Error(message) on non-2xx, same as studyApi.js.
//
// The Master File hub shows one subject at a time, so the subject is module state: the hub calls
// setMasterSubject() before rendering a subject, and every helper below (and every component
// that uses them — topic PYQs, source pages, the admin screen) follows it.

let subject = { key: 'economy', title: 'Economy' };
export const setMasterSubject = (s) => { subject = { key: s?.key || 'economy', title: s?.title || 'Economy' }; };
export const getMasterSubject = () => subject;
export const isEconomySubject = () => subject.key === 'economy';
const base = () => (subject.key === 'economy' ? '/api/economy' : `/api/master/${encodeURIComponent(subject.key)}`);

/** The hub: every subject with its counts. `topic` asks which subject a topic belongs to. */
export const listMasterSubjects = async ({ topic } = {}) => {
  const token = localStorage.getItem('token');
  const res = await fetch(`/api/master/subjects${topic ? `?topic=${encodeURIComponent(topic)}` : ''}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
};

/** Create a new subject in the Master File hub (admin only). */
export const adminCreateMasterSubject = async ({ title, blurb, color }) => {
  const token = localStorage.getItem('token');
  const res = await fetch('/api/master/subjects', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ title, blurb, color }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
};

const request = async (path, { method = 'GET', body, form } = {}) => {
  const token = localStorage.getItem('token');
  const res = await fetch(`${base()}${path}`, {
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

export const SOURCE_LABEL = { forum: 'Forum', partB: 'Part B', vision: 'Vision' };

export const listThemes = () => request('/themes');
export const getPyqStats = () => request('/pyq-stats');
export const getTheme = (key) => request(`/themes/${encodeURIComponent(key)}`);
export const getTopic = (id) => request(`/topics/${id}`);
export const getThemePyqs = (key) => request(`/themes/${encodeURIComponent(key)}/pyqs`);
export const getTopicPyqs = (id) => request(`/topics/${id}/pyqs`);
export const checkPyq = (id, key) => request(`/pyqs/${id}/check`, { method: 'POST', body: { key } });
export const searchTopics = (q) => request(`/search${qs({ q })}`);
export const getRevision = () => request('/revision');
export const setProgress = (topicId, status) => request(`/progress/${topicId}`, { method: 'PUT', body: { status } });
export const sourcePageUrl = (page) => `${base()}/source-page/${page}`;
/** A topic diagram as an object URL (fetched with the login header; revoke it when done). */
export const fetchTopicImage = async (key) => {
  const token = localStorage.getItem('token');
  const res = await fetch(`${base()}/images/${encodeURIComponent(key)}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!res.ok) throw new Error(`Image failed (${res.status})`);
  return URL.createObjectURL(await res.blob());
};

export const adminStatus = () => request('/admin/status');
/** Which parts of this subject's Master File are shown: { total, visible, parts: [{ key, label, hint, on, topics }] } */
export const adminGetVisibility = () => request('/admin/visibility');
export const adminSetVisibility = (patch) => request('/admin/visibility', { method: 'PUT', body: patch });
export const adminListTopics = (params = {}) => request(`/admin/topics${qs(params)}`);
export const adminUpdateTopic = (id, patch) => request(`/admin/topics/${id}`, { method: 'PATCH', body: patch });
export const adminAiExtras = (id) => request(`/admin/topics/${id}/ai-extras`, { method: 'POST' });
export const adminThemeAiExtras = (key, { redraft = false } = {}) => request(`/admin/themes/${encodeURIComponent(key)}/ai-extras`, { method: 'POST', body: { redraft } });
export const adminStopThemeAiExtras = (key) => request(`/admin/themes/${encodeURIComponent(key)}/ai-extras/stop`, { method: 'POST' });
export const adminAiExtrasJobs = () => request('/admin/ai-extras-jobs');
export const adminPublishThemeExtras = (key) => request(`/admin/themes/${encodeURIComponent(key)}/publish-extras`, { method: 'POST' });
export const adminUpdateTheme = (key, patch) => request(`/admin/themes/${encodeURIComponent(key)}`, { method: 'PATCH', body: patch });
export const adminImport = (file, { mode, dryRun, overwriteEdited }) => {
  const form = new FormData();
  form.append('file', file);
  return request(`/admin/import${qs({ mode, dryRun: dryRun ? 'true' : '', overwriteEdited: overwriteEdited ? 'true' : '' })}`, { method: 'POST', form });
};
export const adminListPyqs = (params = {}) => request(`/admin/pyqs${qs(params)}`);
export const adminPlacePyq = (id, topicIds) => request(`/admin/pyqs/${id}`, { method: 'PATCH', body: { topicIds } });
export const adminStartPyqTagging = ({ retag = false, limit = 0 } = {}) => request('/admin/pyq-tagging', { method: 'POST', body: { retag, limit } });
export const adminStopPyqTagging = () => request('/admin/pyq-tagging/stop', { method: 'POST' });
export const adminPyqTagging = () => request('/admin/pyq-tagging');
export const adminUploadSourcePdf = (file) => {
  const form = new FormData();
  form.append('file', file);
  return request('/admin/source-pdf', { method: 'POST', form });
};
export const adminUploadDocxBundle = ({ files = {}, options = {} }) => {
  const form = new FormData();
  for (const k of ['notes', 'peripheral', 'pyqsArranged', 'pyqsCompilation']) {
    if (files[k]) form.append(k, files[k]);
  }
  for (const [k, v] of Object.entries(options)) {
    if (v !== undefined && v !== null) form.append(k, String(v));
  }
  return request('/admin/upload-docx', { method: 'POST', form });
};
export const adminGetUploadDocxStatus = () => request('/admin/upload-docx');
export const adminStopUploadDocx = () => request('/admin/upload-docx/stop', { method: 'POST' });
