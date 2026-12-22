// Everything that talks to Google: owner sign-in, and the Drive calls for listing, uploading,
// renaming and removing videos. Visitors read the public folder with the API key; only the
// signed-in owner can write.
import { CLIENT_ID, SCOPE, FOLDER_NAME, API_KEY, FOLDER_ID, APP_ID } from './config.js';

const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
const FILE_FIELDS = 'id,name,size,mimeType,createdTime,thumbnailLink,videoMediaMetadata(durationMillis,width,height),appProperties';
const FOLDER_TYPE = 'application/vnd.google-apps.folder';
const CHUNK = 16 * 1024 * 1024; // must be a multiple of 256 KB

const K_TOKEN = 'reelbox.token';
const K_HINT = 'reelbox.hint';
// The service worker reads the token from here so it can stream videos (see sw.js).
export const AUTH_CACHE = 'reelbox-auth';
export const AUTH_KEY = '/reelbox-auth/token';

export class AuthError extends Error {}

let token = null;
let tokenClient = null;
let pending = null;
const listeners = new Set();

export const onAuthChange = fn => listeners.add(fn);
export const isSignedIn = () => !!token && token.expires_at > Date.now();
export const isConfigured = () => !!CLIENT_ID;
// True once the gallery can be read by anyone.
export const isPublic = !!(API_KEY && FOLDER_ID);

async function shareToken() {
  try {
    const cache = await caches.open(AUTH_CACHE);
    if (token) await cache.put(AUTH_KEY, new Response(JSON.stringify(token)));
    else await cache.delete(AUTH_KEY);
  } catch { /* no Cache API: playback falls back to a full download */ }
}

async function setToken(next) {
  const changed = !!token !== !!next;
  token = next;
  try {
    if (next) localStorage.setItem(K_TOKEN, JSON.stringify(next));
    else localStorage.removeItem(K_TOKEN);
  } catch { /* private window */ }
  await shareToken();
  if (changed) listeners.forEach(fn => fn(isSignedIn()));
}

function loadGis() {
  return new Promise((resolve, reject) => {
    if (window.google?.accounts?.oauth2) return resolve();
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = resolve;
    s.onerror = () => reject(new Error("Couldn't reach Google sign-in. Check your connection or ad blocker."));
    document.head.appendChild(s);
  });
}

// Restores a still-valid session from an earlier visit. Returns true when signed in.
export async function initAuth() {
  try {
    const saved = JSON.parse(localStorage.getItem(K_TOKEN) || 'null');
    if (saved && saved.expires_at > Date.now()) token = saved;
  } catch { /* ignore */ }
  await shareToken();
  return isSignedIn();
}

// Opens Google's sign-in popup. Must be called from a click, or the browser blocks the popup.
export async function signIn() {
  await loadGis();
  tokenClient ??= google.accounts.oauth2.initTokenClient({
    client_id: CLIENT_ID,
    scope: SCOPE,
    callback: res => {
      const p = pending; pending = null;
      if (res.error) return p?.reject(new AuthError(res.error_description || res.error));
      if (!google.accounts.oauth2.hasGrantedAllScopes(res, SCOPE)) {
        return p?.reject(new AuthError('Reelbox needs permission to save videos to your Google Drive. Please tick the box when signing in.'));
      }
      p?.resolve({ access_token: res.access_token, expires_at: Date.now() + (Number(res.expires_in) - 60) * 1000 });
    },
    error_callback: err => {
      const p = pending; pending = null;
      const msg = err.type === 'popup_failed_to_open' ? 'Your browser blocked the sign-in window. Allow pop-ups for this page and try again.'
        : err.type === 'popup_closed' ? 'Sign-in was cancelled.' : (err.message || 'Sign-in failed.');
      p?.reject(new AuthError(msg));
    },
  });
  const next = await new Promise((resolve, reject) => {
    pending = { resolve, reject };
    let hint;
    try { hint = localStorage.getItem(K_HINT) || undefined; } catch { /* ignore */ }
    tokenClient.requestAccessToken({ prompt: '', hint });
  });
  // Only the person who owns the gallery folder may sign in to a public gallery.
  if (FOLDER_ID) {
    const res = await fetch(`${API}/files/${FOLDER_ID}?fields=capabilities(canAddChildren)`, { headers: { Authorization: `Bearer ${next.access_token}` } });
    const info = res.ok ? await res.json() : null;
    if (!info?.capabilities?.canAddChildren) throw new AuthError('Only the owner of this gallery can sign in to upload.');
  }
  await setToken(next);
}

export async function signOut() {
  await setToken(null);
}

// Reads work for anyone on a public gallery (API key). Everything else needs the owner's token.
async function api(path, { method = 'GET', body, params } = {}) {
  const url = new URL(path.startsWith('http') ? path : API + path);
  Object.entries(params || {}).forEach(([k, v]) => url.searchParams.set(k, v));
  const headers = body ? { 'Content-Type': 'application/json' } : {};
  if (isSignedIn()) headers.Authorization = `Bearer ${token.access_token}`;
  else if (method === 'GET' && API_KEY) url.searchParams.set('key', API_KEY);
  else { if (token) await setToken(null); throw new AuthError('Signed out'); }
  const res = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined });
  if (res.status === 401) { await setToken(null); throw new AuthError('Session expired'); }
  if (!res.ok) {
    const detail = await res.json().catch(() => null);
    throw new Error(detail?.error?.message || `Google Drive error ${res.status}`);
  }
  return res.status === 204 ? null : res.json();
}

export async function getAccount() {
  const about = await api('/about', { params: { fields: 'user(displayName,emailAddress,photoLink),storageQuota(limit,usage)' } });
  try { localStorage.setItem(K_HINT, about.user.emailAddress); } catch { /* ignore */ }
  return about;
}

// The owner's upload folder. Created on first use and opened to "anyone with the link" as a
// viewer, which is what makes the gallery public. Nothing outside this folder is exposed.
let folderId = FOLDER_ID || null;
export async function getFolder() {
  if (folderId) return folderId;
  const q = `mimeType='${FOLDER_TYPE}' and trashed=false and appProperties has { key='reelbox' and value='root' }`;
  const found = await api('/files', { params: { q, fields: 'files(id)', pageSize: 1 } });
  let id = found.files[0]?.id;
  if (!id) id = (await api('/files', { method: 'POST', params: { fields: 'id' }, body: { name: FOLDER_NAME, mimeType: FOLDER_TYPE, appProperties: { reelbox: 'root' } } })).id;
  await api(`/files/${id}/permissions`, { method: 'POST', params: { fields: 'id' }, body: { role: 'reader', type: 'anyone' } });
  folderId = id;
  return id;
}

// The gallery itself is one small file, gallery.json, in the folder: the list of videos with
// their titles, descriptions, thumbnails and subtitles. Visitors read it; the owner rewrites it.
let manifestId = null;
export async function loadManifest() {
  const empty = { version: 1, videos: [] };
  const folder = FOLDER_ID || (isSignedIn() ? await getFolder() : null);
  if (!folder) return empty;
  const found = await api('/files', { params: { q: `'${folder}' in parents and name='gallery.json' and trashed=false`, fields: 'files(id)', pageSize: 1 } });
  manifestId = found.files[0]?.id || null;
  if (!manifestId) return empty;
  const data = JSON.parse(await fetchText(manifestId));
  return { ...empty, ...data, videos: data.videos || [] };
}

export async function saveManifest(data) {
  if (!isSignedIn()) { if (token) await setToken(null); throw new AuthError('Session expired'); }
  const json = JSON.stringify(data);
  if (!manifestId) { manifestId = (await uploadFile(new Blob([json]), { name: 'gallery.json', type: 'application/json' })).id; return; }
  const res = await fetch(`${UPLOAD}/${manifestId}?uploadType=media`, { method: 'PATCH', headers: { Authorization: `Bearer ${token.access_token}`, 'Content-Type': 'application/json' }, body: json });
  if (res.status === 401) { await setToken(null); throw new AuthError('Session expired'); }
  if (!res.ok) throw new Error(`Couldn't save the gallery (${res.status}).`);
}

export const getMeta = id => api(`/files/${id}`, { params: { fields: FILE_FIELDS } });
// "Anyone with the link can view", for one file. Needed for videos picked from elsewhere in Drive.
export const makePublic = id => api(`/files/${id}/permissions`, { method: 'POST', params: { fields: 'id' }, body: { role: 'reader', type: 'anyone' } });
export const makePrivate = id => api(`/files/${id}/permissions/anyoneWithLink`, { method: 'DELETE' });
// Moves to the Drive bin rather than deleting outright, so a mistake can be undone for 30 days.
export const removeFile = id => api(`/files/${id}`, { method: 'PATCH', params: { fields: 'id' }, body: { trashed: true } });

export const restoreFile = id => api(`/files/${id}`, { method: 'PATCH', params: { fields: 'id' }, body: { trashed: false } });

// Google's own file chooser. With the drive.file permission the app can only use a Drive file
// once the owner has picked it here, so this is how existing videos join the gallery.
export async function pickVideos() {
  if (!API_KEY) throw new Error('Choosing from Drive needs the API key in js/config.js first.');
  if (!isSignedIn()) { if (token) await setToken(null); throw new AuthError('Session expired'); }
  if (!window.google?.picker) {
    await new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://apis.google.com/js/api.js';
      s.onload = resolve; s.onerror = () => reject(new Error("Couldn't load the Google Drive chooser."));
      document.head.appendChild(s);
    });
    await new Promise(resolve => gapi.load('picker', resolve));
  }
  return new Promise(resolve => {
    const view = new google.picker.DocsView(google.picker.ViewId.DOCS_VIDEOS).setIncludeFolders(true).setMode(google.picker.DocsViewMode.LIST);
    new google.picker.PickerBuilder()
      .addView(view).enableFeature(google.picker.Feature.MULTISELECT_ENABLED)
      .setOAuthToken(token.access_token).setDeveloperKey(API_KEY).setAppId(APP_ID).setTitle('Choose videos for the gallery')
      .setCallback(res => {
        if (res.action === google.picker.Action.PICKED) resolve(res.docs.map(d => d.id));
        else if (res.action === google.picker.Action.CANCEL) resolve([]);
      })
      .build().setVisible(true);
  });
}

// Pictures (custom thumbnails) come straight from Google once the gallery is public.
export const imageUrl = id => (API_KEY ? `${API}/files/${id}?alt=media&key=${API_KEY}` : '');

// Where the <video> tag loads from. Public files come straight from Google; before the gallery
// is public, the owner's own files go through the service worker (./stream/<id>, see sw.js).
export const mediaUrl = f => (isPublic
  ? `${API}/files/${f.id}?alt=media&key=${API_KEY}`
  : `stream/${f.id}?size=${f.size}&type=${encodeURIComponent(f.mimeType)}`);

async function mediaFetch(id) {
  const url = new URL(`${API}/files/${id}`);
  url.searchParams.set('alt', 'media');
  const headers = {};
  if (isSignedIn()) headers.Authorization = `Bearer ${token.access_token}`;
  else if (API_KEY) url.searchParams.set('key', API_KEY);
  else throw new AuthError('Signed out');
  const res = await fetch(url, { headers, cache: 'no-store' });
  if (res.status === 401) { await setToken(null); throw new AuthError('Session expired'); }
  if (!res.ok) throw new Error(`Couldn't load the file (${res.status}).`);
  return res;
}

export const fetchText = async id => (await mediaFetch(id)).text();

// Used when the service worker isn't available: pulls the whole file down before playing.
export async function downloadBlob(id, onProgress) {
  const res = await mediaFetch(id);
  const total = Number(res.headers.get('Content-Length')) || 0;
  const reader = res.body.getReader();
  const parts = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value); got += value.length;
    if (total) onProgress?.(got / total);
  }
  return new Blob(parts, { type: res.headers.get('Content-Type') || 'video/mp4' });
}

const TYPES = { mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', mkv: 'video/x-matroska', avi: 'video/x-msvideo', ogv: 'video/ogg', mpg: 'video/mpeg', mpeg: 'video/mpeg', '3gp': 'video/3gpp', ts: 'video/mp2t', wmv: 'video/x-ms-wmv', flv: 'video/x-flv' };
export const videoType = file => ((file.type || '').startsWith('video/') ? file.type : TYPES[(file.name || '').split('.').pop().toLowerCase()] || '');

function putChunk(url, blob, start, total, onProgress, signal) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    xhr.setRequestHeader('Content-Range', blob ? `bytes ${start}-${start + blob.size - 1}/${total}` : `bytes */${total}`);
    xhr.upload.onprogress = e => onProgress?.(start + e.loaded);
    xhr.onload = () => resolve(xhr);
    xhr.onerror = () => reject(new Error('network'));
    xhr.onabort = () => reject(new DOMException('Upload cancelled', 'AbortError'));
    signal?.addEventListener('abort', () => xhr.abort(), { once: true });
    xhr.send(blob || null);
  });
}

// "Range: bytes=0-N" on a 308 says how much Google has received so far.
function receivedBytes(xhr, fallback) {
  const m = /-(\d+)$/.exec(xhr.getResponseHeader('Range') || '');
  return m ? Number(m[1]) + 1 : fallback;
}

// Uploads in pieces so a dropped connection resumes instead of starting over.
export async function uploadFile(file, { name = file.name, type = videoType(file), appProperties = {}, onProgress, signal } = {}) {
  if (!isSignedIn()) { if (token) await setToken(null); throw new AuthError('Session expired'); }
  const parent = await getFolder();
  const start = await fetch(`${UPLOAD}?uploadType=resumable&fields=${encodeURIComponent(FILE_FIELDS)}`, {
    method: 'POST', signal,
    headers: {
      Authorization: `Bearer ${token.access_token}`,
      'Content-Type': 'application/json; charset=UTF-8',
      'X-Upload-Content-Type': type,
      'X-Upload-Content-Length': String(file.size),
    },
    body: JSON.stringify({ name, mimeType: type, parents: [parent], appProperties }),
  });
  if (start.status === 401) { await setToken(null); throw new AuthError('Session expired'); }
  if (!start.ok) {
    const detail = await start.json().catch(() => null);
    const reason = detail?.error?.errors?.[0]?.reason;
    throw new Error(reason === 'storageQuotaExceeded' ? 'Your Google Drive is full.' : detail?.error?.message || `Upload refused (${start.status}).`);
  }
  const session = start.headers.get('Location');
  if (!session) throw new Error("Google didn't return an upload address.");

  let offset = 0;
  let failures = 0;
  while (offset < file.size) {
    const blob = file.slice(offset, Math.min(offset + CHUNK, file.size));
    let xhr;
    try {
      xhr = await putChunk(session, blob, offset, file.size, onProgress, signal);
    } catch (err) {
      if (err.name === 'AbortError') throw err;
      xhr = null;
    }
    if (xhr && (xhr.status === 200 || xhr.status === 201)) { onProgress?.(file.size); return JSON.parse(xhr.responseText); }
    if (xhr && xhr.status === 308) { offset = receivedBytes(xhr, offset + blob.size); failures = 0; continue; }
    if (xhr && xhr.status >= 400 && xhr.status < 500 && xhr.status !== 408 && xhr.status !== 429) {
      throw new Error(xhr.status === 403 ? 'Your Google Drive is full, or the upload was refused.' : `Upload failed (${xhr.status}).`);
    }
    // Network drop or server hiccup: wait, ask Google how far it got, carry on from there.
    if (++failures > 6) throw new Error('The connection kept dropping. Try again when your internet is steadier.');
    await new Promise(r => setTimeout(r, Math.min(30000, 1000 * 2 ** failures)));
    try {
      const status = await putChunk(session, null, 0, file.size, null, signal);
      if (status.status === 200 || status.status === 201) return JSON.parse(status.responseText);
      if (status.status === 308) offset = receivedBytes(status, 0);
    } catch (err) {
      if (err.name === 'AbortError') throw err;
    }
  }
  throw new Error('Upload ended unexpectedly.');
}
