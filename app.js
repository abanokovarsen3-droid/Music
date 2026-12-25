/* MUSICA v11.29.0 — Main Application Script (extracted from index.html) */

const DB_NAME = 'musica-db';
const DB_VER = 3;
const STORE_TRACKS = 'tracks';
const STORE_PLAYLISTS = 'playlists';
const STORE_AUDIO = 'audio';
const audioBlobCache = new Map();

const SPEEDS = [0.75, 1, 1.25, 1.5, 2];

const ICON_NOTE = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 4v10.12a3.3 3.3 0 1 0 2 3V8.2l5-1.2V4l-7 1.7z"/></svg>';
const ICON_PLAY = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 5l12 7-12 7V5z"/></svg>';
const ICON_PAUSE = '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4.5" width="4.5" height="15" rx="1.2"/><rect x="13.5" y="4.5" width="4.5" height="15" rx="1.2"/></svg>';
const ICON_MORE = '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="6" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="18" cy="12" r="1.7"/></svg>';
const ICON_HEART_OUT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20.5s-7-4.5-9.2-9.1C1.3 9.1 3.1 5 6.8 5c2.1 0 3.6 1.2 5.2 3 1.6-1.8 3.1-3 5.2-3 3.7 0 5.5 3.8 4 6.9-2.2 4.1-9.2 9.1-9.2 9.1z"/></svg>';
const ICON_HEART_FILL = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 20.5s-7-4.5-9.2-9.1C1.3 9.1 3.1 5 6.8 5c2.1 0 3.6 1.2 5.2 3 1.6-1.8 3.1-3 5.2-3 3.7 0 5.5 3.8 4 6.9-2.2 4.1-9.2 9.1-9.2 9.1z"/></svg>';

let db;
let tracks = [];
let playlists = [];
let queue = [];
let currentTrackId = null;
let objectUrl = null;
let coverObjectUrl = null;
let shuffleOn = false;
let repeatMode = 'off';
let activeGenre = '';
let libView = null;
let sortMode = localStorage.getItem('musica_sort') || 'added';
let menuTrackId = null;
let editCoverData = null;
let editCoverThumbData = null;
let lastRenderedPlayerTrackKey = '';
let lastMiniScale = -1;
let lastSeekVal = -1;
let lastSeekPct = '';
let lastElapsedStr = '';
let lastRemainStr = '';
let lastActiveLyricIdx = -1;
let toastTimer = null;
let playbackSpeed = 1;
let resetSpeedOnChange = localStorage.getItem('musica_reset_speed') === '1';
let sleepEndTime = null;
let sleepEndTrack = false;
let autoCompress = localStorage.getItem('musica_auto_compress') === '1';
let compressBitrate = Number(localStorage.getItem('musica_compress_kbps') || 128);
let isCompressing = false;
let activeMenuPlaylistId = null;
let sleepTimerId = null;
let parsedLyrics = [];

const $ = (id) => document.getElementById(id);
const audio = $('audio');

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function fmtTime(sec) {
  if (!isFinite(sec) || sec < 0) return '0:00';
  return Math.floor(sec / 60) + ':' + String(Math.floor(sec % 60)).padStart(2, '0');
}
function guessAudioMime(name, fallback) {
  if (fallback && fallback.startsWith('audio/')) return fallback;
  const ext = (name || '').toLowerCase().split('.').pop();
  const map = { mp3: 'audio/mpeg', m4a: 'audio/mp4', mp4: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav', flac: 'audio/flac', ogg: 'audio/ogg', opus: 'audio/ogg', webm: 'audio/webm' };
  return map[ext] || 'audio/mpeg';
}
function hasLocalAudio(t) { return !!(t && (t._hasLocal || t.buffer || t.blob || t.data)); }
function getTrackByteSize(t) {
  if (!t) return 0;
  if (t.size) return t.size;
  if (t.buffer) return t.buffer.byteLength || 0;
  if (t.blob) return t.blob.size || 0;
  return 0;
}
function cacheAudioBlob(id, blob) {
  if (!id || !blob) return;
  audioBlobCache.delete(id);
  audioBlobCache.set(id, blob);
  if (audioBlobCache.size > 6) {
    const oldest = audioBlobCache.keys().next().value;
    audioBlobCache.delete(oldest);
  }
}
async function trackToFreshBlob(t, mimeOverride) {
  if (!t) return null;
  const mime = mimeOverride || guessAudioMime(t.title, t.type);
  if (t.buffer && (t.buffer.byteLength || t.buffer.length)) {
    return new Blob([t.buffer], { type: mime });
  }
  if (t.data) {
    if (t.data instanceof ArrayBuffer || ArrayBuffer.isView(t.data)) {
      return new Blob([t.data], { type: mime });
    }
    if (typeof t.data === 'string' && t.data.startsWith('data:')) {
      try { return await (await fetch(t.data)).blob(); } catch (_) {}
    }
  }
  if (t.blob) {
    try {
      const ab = await t.blob.arrayBuffer();
      if (ab && ab.byteLength > 0 && t.id != null) {
        // Properly migrate legacy Blob -> separate audio store as ArrayBuffer
        await idbPut(STORE_AUDIO, { id: t.id, buffer: ab, type: mime, size: ab.byteLength });
        const metaRec = await idbGet(STORE_TRACKS, t.id);
        if (metaRec) {
          delete metaRec.blob;
          delete metaRec.buffer;
          delete metaRec.data;
          metaRec._hasLocal = true;
          metaRec._byteSize = ab.byteLength;
          metaRec.type = mime;
          metaRec.size = ab.byteLength;
          await idbPut(STORE_TRACKS, metaRec);
        }
        return new Blob([ab], { type: mime });
      }
    } catch (_) {}
    return new Blob([t.blob], { type: mime });
  }
  return null;
}
function fmtBytes(bytes) {
  if (!bytes || bytes <= 0) return '0 МБ';
  const mb = bytes / (1024 * 1024);
  if (mb < 0.1) return Math.max(1, Math.round(bytes / 1024)) + ' КБ';
  if (mb >= 1024) return (mb / 1024).toFixed(1).replace('.', ',') + ' ГБ';
  return mb.toFixed(1).replace('.', ',') + ' МБ';
}
function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

/* Theme & Accent */
let _themeSwitchTimer = null;
function applyTheme(pref) {
  localStorage.setItem('musica_theme', pref);
  const sysDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const resolved = pref === 'auto' ? (sysDark ? 'dark' : 'light') : pref;
  document.documentElement.classList.add('theme-switching');
  document.documentElement.setAttribute('data-theme', resolved);
  clearTimeout(_themeSwitchTimer);
  _themeSwitchTimer = setTimeout(() => {
    document.documentElement.classList.remove('theme-switching');
  }, 90);
  const topColor = resolved === 'dark' ? '#000000' : '#f6f6f8';
  document.documentElement.style.colorScheme = resolved;
  document.documentElement.style.backgroundColor = topColor;
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.remove());
  const metaTc = document.createElement('meta');
  metaTc.setAttribute('name', 'theme-color');
  metaTc.setAttribute('id', 'metaThemeColor');
  metaTc.setAttribute('content', topColor);
  document.head.appendChild(metaTc);
  const ms = $('metaStatusBar');
  if (ms) {
    const newMs = document.createElement('meta');
    newMs.setAttribute('name', 'apple-mobile-web-app-status-bar-style');
    newMs.setAttribute('id', 'metaStatusBar');
    newMs.setAttribute('content', resolved === 'dark' ? 'black' : 'default');
    ms.replaceWith(newMs);
  }
  document.querySelectorAll('[data-theme-choice]').forEach((b) => b.classList.toggle('active', b.dataset.themeChoice === pref));
  const tSel = $('themeSelect'), tVal = $('themeSelectVal');
  if (tSel && tSel.value !== pref) tSel.value = pref;
  if (tVal) tVal.textContent = pref === 'light' ? 'Светлая' : pref === 'dark' ? 'Тёмная' : 'Авто';
}

const DEFAULT_ACCENT = '#fa243c';
function computeContrastColor(hex) {
  const h = (hex || '').replace('#', '').trim();
  if (h.length !== 6) return '#ffffff';
  const r = parseInt(h.slice(0, 2), 16) || 0;
  const g = parseInt(h.slice(2, 4), 16) || 0;
  const b = parseInt(h.slice(4, 6), 16) || 0;
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.62 ? '#111113' : '#ffffff';
}
function applyAccent(color) {
  const norm = (color || DEFAULT_ACCENT).toLowerCase();
  localStorage.setItem('musica_accent', norm);
  document.documentElement.style.setProperty('--accent', norm);
  document.documentElement.style.setProperty('--accent-contrast', computeContrastColor(norm));
  let matchedPreset = false;
  document.querySelectorAll('[data-accent]').forEach((s) => {
    const match = s.dataset.accent.toLowerCase() === norm;
    if (match) matchedPreset = true;
    s.classList.toggle('active', match);
  });
  const customSwatch = $('customAccentSwatch');
  const customInput = $('customAccentInput');
  if (customInput && /^#[0-9a-f]{6}$/i.test(norm)) customInput.value = norm;
  if (customSwatch) customSwatch.classList.toggle('active', !matchedPreset);
}
function applyCoverTintPref(enabled) {
  localStorage.setItem('musica_cover_tint', enabled ? '1' : '0');
  document.documentElement.classList.toggle('no-cover-tint', !enabled);
  const tg = $('coverTintToggle');
  if (tg) tg.checked = !!enabled;
}
if (window.matchMedia) {
  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  if (mq.addEventListener) mq.addEventListener('change', () => {
    if ((localStorage.getItem('musica_theme') || 'auto') === 'auto') applyTheme('auto');
  });
}

/* MP3 Compression helper (loads local ./lame.min.js or CDN fallback when online) */
function loadLameJs() {
  if (window.lamejs && window.lamejs.Mp3Encoder) return Promise.resolve(true);
  const tryLoad = (src) => new Promise((res) => {
    const s = document.createElement('script');
    s.src = src;
    if (/^https?:\/\//.test(src)) { s.crossOrigin = 'anonymous'; s.referrerPolicy = 'no-referrer'; }
    s.onload = () => res(!!(window.lamejs && window.lamejs.Mp3Encoder));
    s.onerror = () => res(false);
    document.head.appendChild(s);
  });
  return tryLoad('./lame.min.js').then((ok) => ok ? true : (navigator.onLine ? tryLoad('https://cdn.jsdelivr.net/npm/lamejs/lame.min.js') : false));
}

function showCompressBanner(text) {
  const b = $('compressBanner');
  if (!text) { b.classList.remove('show'); return; }
  b.textContent = text;
  b.classList.add('show');
}

async function compressAudioBlob(blob, kbps = 128, label = '') {
  if (isCompressing) { toast('Дождитесь окончания текущего сжатия'); return null; }
  isCompressing = true;
  try {
    showCompressBanner(`Подготовка кодера…`);
    const ok = await loadLameJs();
    if (!ok) {
      showCompressBanner('');
      toast('Для офлайн-сжатия нужен файл lame.min.js или интернет');
      return null;
    }
    showCompressBanner(`Декодирую ${label || 'трек'}…`);
    const AC = window.AudioContext || window.webkitAudioContext;
    const ctx = new AC();
    const ab = await blob.arrayBuffer();
    const decoded = await ctx.decodeAudioData(ab);
    try { await ctx.close(); } catch (e) {}

    const ch = Math.min(2, decoded.numberOfChannels);
    const sr = decoded.sampleRate;
    const leftF = decoded.getChannelData(0);
    const rightF = ch === 2 ? decoded.getChannelData(1) : leftF;
    const toI16 = (f) => {
      const i16 = new Int16Array(f.length);
      for (let i = 0; i < f.length; i++) {
        const s = Math.max(-1, Math.min(1, f[i]));
        i16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
      }
      return i16;
    };
    const left = toI16(leftF);
    const right = ch === 2 ? toI16(rightF) : left;
    const enc = new lamejs.Mp3Encoder(ch, sr, kbps);
    const block = 1152;
    const chunks = [];
    for (let i = 0; i < left.length; i += block) {
      const l = left.subarray(i, i + block);
      const buf = ch === 2 ? enc.encodeBuffer(l, right.subarray(i, i + block)) : enc.encodeBuffer(l);
      if (buf.length > 0) chunks.push(buf);
      if (i % (block * 60) === 0) {
        const pct = Math.min(99, Math.round((i / left.length) * 100));
        showCompressBanner(`Сжатие ${label || 'трека'}: ${pct}%`);
        await new Promise((r) => setTimeout(r, 0));
      }
    }
    const end = enc.flush();
    if (end.length > 0) chunks.push(end);
    showCompressBanner('');
    return new Blob(chunks, { type: 'audio/mpeg' });
  } catch (err) {
    showCompressBanner('');
    toast('Не удалось сжать этот файл в Safari');
    return null;
  } finally {
    isCompressing = false;
  }
}

async function readM4ATags(file) {
  const out = {};
  try {
    const ab = await file.slice(0, Math.min(file.size, 2 * 1024 * 1024)).arrayBuffer();
    const u = new Uint8Array(ab);
    const dec = new TextDecoder('utf-8', { fatal: false });
    const findAtom = (nameBytes, start, end) => {
      for (let i = start; i + 8 <= end; i++) {
        if (u[i+4] === nameBytes[0] && u[i+5] === nameBytes[1] && u[i+6] === nameBytes[2] && u[i+7] === nameBytes[3]) {
          const sz = ((u[i] << 24) | (u[i+1] << 16) | (u[i+2] << 8) | u[i+3]) >>> 0;
          if (sz >= 8 && i + sz <= u.length) return { pos: i, size: sz };
        }
      }
      return null;
    };
    const readTextAtom = (tag, ilstStart, ilstEnd) => {
      const a = findAtom(tag, ilstStart, ilstEnd);
      if (!a) return '';
      const d = findAtom([0x64,0x61,0x74,0x61], a.pos + 8, a.pos + a.size);
      if (!d || d.size <= 16) return '';
      return dec.decode(u.subarray(d.pos + 16, d.pos + d.size)).trim();
    };
    const ilst = findAtom([0x69,0x6c,0x73,0x74], 0, u.length);
    if (!ilst) return out;
    const is = ilst.pos + 8, ie = ilst.pos + ilst.size;
    out.title = readTextAtom([0xa9,0x6e,0x61,0x6d], is, ie);
    out.artist = readTextAtom([0xa9,0x41,0x52,0x54], is, ie);
    out.album = readTextAtom([0xa9,0x61,0x6c,0x62], is, ie);
    const covr = findAtom([0x63,0x6f,0x76,0x72], is, ie);
    if (covr) {
      const d = findAtom([0x64,0x61,0x74,0x61], covr.pos + 8, covr.pos + covr.size);
      if (d && d.size > 16) {
        const typeFlag = u[d.pos + 11];
        const mime = typeFlag === 14 ? 'image/png' : 'image/jpeg';
        out.coverBlob = new Blob([u.subarray(d.pos + 16, d.pos + d.size)], { type: mime });
      }
    }
  } catch (e) {}
  return out;
}

/* Pure-JS offline ID3v2.3 / v2.4 parser (title, artist, album, genre, APIC cover) */
async function readID3(file) {
  const out = {};
  try {
    const slice = await file.slice(0, Math.min(file.size, 2 * 1024 * 1024)).arrayBuffer();
    const u = new Uint8Array(slice);
    if (u.length < 10 || u[0] !== 0x49 || u[1] !== 0x44 || u[2] !== 0x33) return out; // "ID3"
    const ver = u[3];
    if (ver !== 3 && ver !== 4) return out;
    const tagSize = ((u[6] & 0x7f) << 21) | ((u[7] & 0x7f) << 14) | ((u[8] & 0x7f) << 7) | (u[9] & 0x7f);
    const limit = Math.min(u.length, 10 + tagSize);
    let pos = 10;

    // Skip extended header if flag set
    if (u[5] & 0x40 && pos + 4 <= limit) {
      const extSize = ver === 4
        ? (((u[pos] & 0x7f) << 21) | ((u[pos+1] & 0x7f) << 14) | ((u[pos+2] & 0x7f) << 7) | (u[pos+3] & 0x7f))
        : ((u[pos] << 24) | (u[pos+1] << 16) | (u[pos+2] << 8) | u[pos+3]) + 4;
      pos += extSize;
    }

    const decodeText = (bytes) => {
      if (!bytes.length) return '';
      const enc = bytes[0];
      const data = bytes.subarray(1);
      try {
        if (enc === 0) return new TextDecoder('iso-8859-1').decode(data).replace(/\0+$/, '').trim();
        if (enc === 1) return new TextDecoder('utf-16').decode(data).replace(/\0+$/, '').trim();
        if (enc === 2) return new TextDecoder('utf-16be').decode(data).replace(/\0+$/, '').trim();
        return new TextDecoder('utf-8').decode(data).replace(/\0+$/, '').trim();
      } catch (e) {
        return new TextDecoder('utf-8', { fatal: false }).decode(data).replace(/\0+$/, '').trim();
      }
    };

    while (pos + 10 <= limit) {
      const id = String.fromCharCode(u[pos], u[pos+1], u[pos+2], u[pos+3]);
      if (!/^[A-Z0-9]{4}$/.test(id)) break;
      const size = ver === 4
        ? (((u[pos+4] & 0x7f) << 21) | ((u[pos+5] & 0x7f) << 14) | ((u[pos+6] & 0x7f) << 7) | (u[pos+7] & 0x7f))
        : ((u[pos+4] << 24) | (u[pos+5] << 16) | (u[pos+6] << 8) | u[pos+7]);
      if (size <= 0 || pos + 10 + size > limit) break;
      const frame = u.subarray(pos + 10, pos + 10 + size);
      if (id === 'TIT2') out.title = decodeText(frame);
      else if (id === 'TPE1') out.artist = decodeText(frame);
      else if (id === 'TALB') out.album = decodeText(frame);
      else if (id === 'TCON') out.genre = decodeText(frame).replace(/^\(\d+\)\s*/, '');
      else if (id === 'APIC' && !out.coverBlob) {
        const enc = frame[0];
        let p = 1;
        while (p < frame.length && frame[p] !== 0) p++;
        const mime = new TextDecoder('ascii').decode(frame.subarray(1, p)) || 'image/jpeg';
        p += 2; // null + picture type
        if (enc === 1 || enc === 2) {
          while (p + 1 < frame.length && !(frame[p] === 0 && frame[p+1] === 0)) p += 2;
          p += 2;
        } else {
          while (p < frame.length && frame[p] !== 0) p++;
          p += 1;
        }
        if (p < frame.length) {
          out.coverBlob = new Blob([frame.subarray(p)], { type: mime.startsWith('image/') ? mime : 'image/jpeg' });
        }
      }
      pos += 10 + size;
    }
  } catch (e) {}
  return out;
}

/* IndexedDB v2 */
/* Global stability guards */
window.addEventListener('unhandledrejection', (e) => {
  try { console.warn('Unhandled rejection:', e.reason); } catch (_) {}
});
window.addEventListener('error', (e) => {
  try { console.warn('Runtime error:', e.message); } catch (_) {}
});
function openDB() {
  return new Promise((res, rej) => {
    const req = indexedDB.open(DB_NAME, DB_VER);
    req.onupgradeneeded = (e) => {
      const d = e.target.result;
      if (!d.objectStoreNames.contains(STORE_TRACKS)) {
        d.createObjectStore(STORE_TRACKS, { keyPath: 'id', autoIncrement: true });
      }
      if (!d.objectStoreNames.contains(STORE_PLAYLISTS)) {
        d.createObjectStore(STORE_PLAYLISTS, { keyPath: 'id', autoIncrement: true });
      }
      if (!d.objectStoreNames.contains(STORE_AUDIO)) {
        d.createObjectStore(STORE_AUDIO, { keyPath: 'id' });
      }
    };
    req.onblocked = () => { toast('Закройте другие вкладки с Музыкой'); };
    req.onsuccess = () => {
      db = req.result;
      db.onversionchange = () => { try { db.close(); } catch (e) {} };
      res();
    };
    req.onerror = () => rej(req.error);
  });
}
function store(name, mode = 'readonly') { return db.transaction(name, mode).objectStore(name); }
function idbGet(name, id) { return new Promise((res, rej) => { const r = store(name).get(id); r.onsuccess = () => res(r.result || null); r.onerror = () => rej(r.error); }); }
function idbGetAll(name) { return new Promise((res, rej) => { const r = store(name).getAll(); r.onsuccess = () => res(r.result || []); r.onerror = () => rej(r.error); }); }
function idbAdd(name, val) { return new Promise((res, rej) => { const r = store(name, 'readwrite').add(val); r.onsuccess = () => res(r.result); r.onerror = () => { if (r.error && r.error.name === 'QuotaExceededError') toast('Недостаточно места на iPhone'); rej(r.error); }; }); }
function idbPut(name, val) {
  return new Promise((res, rej) => {
    const tx = db.transaction(name, 'readwrite');
    const os = tx.objectStore(name);
    const hasAudio = !!(val && (val.buffer || val.blob || val.data));
    if (name === STORE_TRACKS && val && val.id != null && !hasAudio) {
      const getReq = os.get(val.id);
      getReq.onsuccess = () => {
        const existing = getReq.result;
        const merged = existing
          ? {
              ...existing,
              ...val,
              ...(existing.buffer && !val.buffer ? { buffer: existing.buffer } : {}),
              ...(existing.blob && !val.blob ? { blob: existing.blob } : {}),
              ...(existing.data && !val.data ? { data: existing.data } : {}),
            }
          : val;
        const putReq = os.put(merged);
        putReq.onsuccess = () => res(putReq.result);
        putReq.onerror = () => { if (putReq.error && putReq.error.name === 'QuotaExceededError') toast('Недостаточно места на iPhone'); rej(putReq.error); };
      };
      getReq.onerror = () => rej(getReq.error);
      return;
    }
    const r = os.put(val);
    r.onsuccess = () => res(r.result);
    r.onerror = () => { if (r.error && r.error.name === 'QuotaExceededError') toast('Недостаточно места на iPhone'); rej(r.error); };
  });
}
function idbDel(name, id) {
  return new Promise((res, rej) => {
    const r = store(name, 'readwrite').delete(id);
    r.onsuccess = () => {
      if (name === STORE_TRACKS) {
        audioBlobCache.delete(id);
        try { store(STORE_AUDIO, 'readwrite').delete(id); } catch (_) {}
      }
      res();
    };
    r.onerror = () => rej(r.error);
  });
}

const _ruCollator = (typeof Intl !== 'undefined' && Intl.Collator) ? new Intl.Collator('ru', { sensitivity: 'base', numeric: true }) : null;
function _cmpRu(a, b) {
  return _ruCollator ? _ruCollator.compare(a, b) : a.localeCompare(b, 'ru');
}
function sortTracksList(list) {
  const arr = [...list];
  if (sortMode === 'title') arr.sort((a, b) => _cmpRu(a.title || '', b.title || ''));
  else if (sortMode === 'artist') arr.sort((a, b) => _cmpRu(a.artist || '', b.artist || ''));
  else if (sortMode === 'plays') arr.sort((a, b) => (b.playCount || 0) - (a.playCount || 0));
  else if (sortMode === 'size') arr.sort((a, b) => (b.size || 0) - (a.size || 0));
  else arr.sort((a, b) => (b.added || 0) - (a.added || 0));
  return arr;
}

/* MUSICA v11.95: O(1) track index + idle scheduler */
const trackById = new Map();
let _cachedStorageBytes = 0;
function _buildSearchKey(t) {
  return `${t.title || ''} ${t.artist || ''} ${t.album || ''} ${t.genre || ''} ${t.category || ''} ${t.notes || ''}`.toLowerCase();
}
function rebuildTrackIndex() {
  trackById.clear();
  let bytes = 0;
  for (let i = 0; i < tracks.length; i++) {
    const t = tracks[i];
    if (!t) continue;
    if (t.id !== undefined) trackById.set(t.id, t);
    t._searchKey = _buildSearchKey(t);
    bytes += getTrackByteSize(t);
  }
  _cachedStorageBytes = bytes;
}
function runWhenIdle(fn, fallbackMs = 120) {
  if (typeof requestIdleCallback === 'function') {
    requestIdleCallback(fn, { timeout: 600 });
  } else {
    setTimeout(fn, fallbackMs);
  }
}

async function reloadData(opts = {}) {
  const [_rawTracks, allKeys, _rawPlaylists] = await Promise.all([
    idbGetAll(STORE_TRACKS),
    new Promise((res) => {
      try {
        const r = store(STORE_AUDIO).getAllKeys();
        r.onsuccess = () => res(r.result || []);
        r.onerror = () => res([]);
      } catch (_) { res([]); }
    }),
    idbGetAll(STORE_PLAYLISTS).catch(() => [])
  ]);
  const _audioKeys = new Set(allKeys);

  tracks = [];
  for (const t of _rawTracks) {
    const inlineAudio = !!(t && (t.blob || t.buffer || t.data));
    if (inlineAudio) {
      const _size = getTrackByteSize(t) || ((t.buffer && t.buffer.byteLength) || (t.blob && t.blob.size) || t.size || 0);
      // Silently migrate inline audio to dedicated STORE_AUDIO
      try {
        let ab = null;
        const mime = guessAudioMime(t.title, t.type);
        if (t.buffer && (t.buffer.byteLength || t.buffer.length)) ab = t.buffer;
        else if (t.blob && t.blob.arrayBuffer) ab = await t.blob.arrayBuffer();
        else if (t.data instanceof ArrayBuffer || ArrayBuffer.isView(t.data)) ab = t.data;
        if (ab && ab.byteLength > 0) {
          await idbPut(STORE_AUDIO, { id: t.id, buffer: ab, type: mime, size: ab.byteLength });
          const { blob, buffer, data, ...cleanMeta } = t;
          cleanMeta._hasLocal = true;
          cleanMeta._byteSize = ab.byteLength;
          cleanMeta.type = mime;
          cleanMeta.size = ab.byteLength;
          await idbPut(STORE_TRACKS, cleanMeta);
          tracks.push(cleanMeta);
          _audioKeys.add(t.id);
          continue;
        }
      } catch (_) {}
      const { blob, buffer, data, ...meta } = t;
      meta._hasLocal = true;
      meta._byteSize = _size;
      tracks.push(meta);
    } else {
      if (_audioKeys.has(t.id)) t._hasLocal = true;
      tracks.push(t);
    }
  }
  playlists = _rawPlaylists;
  tracks.sort((a, b) => (b.added || 0) - (a.added || 0));
  rebuildTrackIndex();
  if (!queue.length && tracks.length) queue = tracks.map((t) => t.id);
  queue = queue.filter((id) => trackById.has(id));
  updateCounts();
  if (opts && opts.startup) {
    renderHome();
    renderLibRecent();
    updatePlayerUI();
    runWhenIdle(() => {
      renderGenres();
      renderSearch();
      updateStatsUI();
    }, 90);
  } else {
    renderAll();
    updateStatsUI();
  }
}

function getTrack(id) {
  if (trackById.size !== tracks.length) rebuildTrackIndex();
  return trackById.get(id) || null;
}
function artHtml(track) { return track && track.cover ? `<img src="${track.cover}" alt="" decoding="async" loading="lazy">` : ICON_NOTE; }
const MINIMAL_COVER_SVG = '<svg class="min-art-svg" viewBox="0 0 64 64" fill="none" aria-hidden="true"><circle cx="32" cy="32" r="21" stroke="currentColor" stroke-width="1.35" opacity="0.26"/><circle cx="32" cy="32" r="14.5" stroke="currentColor" stroke-width="1.15" opacity="0.18"/><circle cx="32" cy="32" r="7.5" stroke="currentColor" stroke-width="1.35" opacity="0.42"/><circle cx="32" cy="32" r="2.2" fill="currentColor" opacity="0.58"/></svg>';
function monogramTileHtml(track, cls = 'min-art') {
  return `<div class="${cls}" aria-hidden="true">${MINIMAL_COVER_SVG}</div>`;
}
function thumbArtHtml(track) {
  const src = track && (track.coverThumb || track.cover);
  return src ? `<img src="${src}" alt="" decoding="async" loading="lazy">` : monogramTileHtml(track, 'min-art min-art-sm');
}

/* MUSICA v11.95: Progressive chunked DOM rendering for large track lists */
let _progObserver = null;
function disconnectProgObserver() {
  if (_progObserver) { _progObserver.disconnect(); _progObserver = null; }
}
function mountTrackListProgressive(container, list, opts = {}) {
  if (!container) return;
  if (_progObserver) { _progObserver.disconnect(); _progObserver = null; }
  const INITIAL = 100;
  const CHUNK = 80;
  if (list.length <= 120) {
    container.innerHTML = list.map((t) => trackRowHtml(t, opts)).join('');
    return;
  }
  let idx = Math.min(INITIAL, list.length);
  container.innerHTML = list.slice(0, idx).map((t) => trackRowHtml(t, opts)).join('');
  const sentinel = document.createElement('div');
  sentinel.className = 'list-load-sentinel';
  sentinel.style.cssText = 'height:24px;display:flex;align-items:center;justify-content:center;font-size:12px;color:var(--text-secondary);opacity:0.7;';
  container.appendChild(sentinel);

  const appendMore = () => {
    if (idx >= list.length || !container.isConnected) {
      if (_progObserver) { _progObserver.disconnect(); _progObserver = null; }
      sentinel.remove();
      return;
    }
    const next = Math.min(idx + CHUNK, list.length);
    sentinel.insertAdjacentHTML('beforebegin', list.slice(idx, next).map((t) => trackRowHtml(t, opts)).join(''));
    idx = next;
    sentinel.textContent = idx < list.length ? `Показано ${idx} из ${list.length}` : '';
    if (idx >= list.length) {
      if (_progObserver) { _progObserver.disconnect(); _progObserver = null; }
      sentinel.remove();
    }
  };
  sentinel.textContent = `Показано ${idx} из ${list.length}`;

  if (typeof IntersectionObserver === 'function') {
    _progObserver = new IntersectionObserver((entries) => {
      if (entries.some((en) => en.isIntersecting)) appendMore();
    }, { root: document.querySelector('main.app') || null, rootMargin: '600px 0px' });
    _progObserver.observe(sentinel);
  } else {
    while (idx < list.length) appendMore();
  }
}

function trackRowHtml(t, opts = {}) {
  const isPlaying = t.id === currentTrackId;
  const isPaused = isPlaying && audio.paused;
  const metaParts = [t.artist || 'Неизвестный исполнитель'];
  if (t.album) metaParts.push(t.album);
  const badge = opts.showSize
    ? (hasLocalAudio(t) ? `<span class="size-pill">${fmtBytes(getTrackByteSize(t))}</span>` : '<span class="size-pill">Онлайн</span>')
    : (!hasLocalAudio(t) && t.url ? '<span class="size-pill">Онлайн</span>' : '');
  const plAttr = opts.playlistId ? ` data-menu-pl="${opts.playlistId}"` : '';
  return `
    <div class="track-row ${isPlaying ? 'playing' : ''} ${isPaused ? 'paused-eq' : ''}">
      <div class="track-art">${thumbArtHtml(t)}<div class="eq-overlay"><span class="eq-bar"></span><span class="eq-bar"></span><span class="eq-bar"></span></div></div>
      <button class="track-info" data-play-id="${t.id}">
        <div class="track-title">${esc(t.title)}</div>
        <div class="track-meta">${t.favorite ? '<span class="fav-dot">♥</span>' : ''}<span>${esc(metaParts.join(' · '))}</span></div>
      </button>
      ${badge}
      <span class="track-more-wrap">
        <span class="track-more" aria-hidden="true">${ICON_MORE}</span>
        <select class="track-more-select" data-sel-menu-id="${t.id}"${plAttr} aria-label="Действия с треком">
          <option value="" disabled selected hidden></option>
          <option value="next">Играть следующим</option>
          <option value="fav">${t.favorite ? 'Убрать из избранного' : 'В избранное'}</option>
          <option value="pl">В плейлист</option>
          <option value="share">Поделиться</option>
          <option value="more">Подробнее…</option>
          <option value="del">Удалить</option>
        </select>
      </span>
    </div>`;
}

function totalStorageBytes() { return _cachedStorageBytes || tracks.reduce((s, t) => s + getTrackByteSize(t), 0); }

const CATEGORIES_KEY = 'musica_categories';
const DEFAULT_CATEGORIES = ['Фонк', 'Рэп', 'Вайб', 'Дорога', 'Спорт'];
const ICON_TAG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>';
const ICON_TRASH_SM = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6L6 18M6 6l12 12"/></svg>';

function loadCategories() {
  try {
    const raw = localStorage.getItem(CATEGORIES_KEY);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) {
        return [...new Set(arr.map((x) => String(x || '').trim()).filter(Boolean))];
      }
    }
  } catch (e) {}
  return [...DEFAULT_CATEGORIES];
}
let categories = loadCategories();

function saveCategories() {
  try { localStorage.setItem(CATEGORIES_KEY, JSON.stringify(categories)); } catch (e) {}
}

function getAllCategories() {
  const fromTracks = tracks.map((t) => (t.category || '').trim()).filter(Boolean);
  return [...new Set([...categories, ...fromTracks])];
}

function syncCategorySelect(selectedVal) {
  const sel = $('editCategory');
  if (!sel) return;
  const list = getAllCategories();
  sel.innerHTML = '<option value="">Без категории</option>' +
    list.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
  sel.value = selectedVal && list.includes(selectedVal) ? selectedVal : '';
}

function promptAddCategory() {
  const raw = window.prompt('Название новой категории:');
  if (raw === null) return;
  const name = raw.trim();
  if (!name) return;
  if (categories.some((c) => c.toLowerCase() === name.toLowerCase())) {
    toast('Такая категория уже есть');
    return;
  }
  categories.push(name);
  saveCategories();
  syncCategorySelect();
  updateCounts();
  renderGenres();
  if (libView === 'categories') openLibSub('categories');
  toast(`Добавлена «${name}»`);
}

function deleteCategory(name) {
  openNativeConfirm(`Удалить категорию «${name}»? Треки останутся в медиатеке.`, 'Удалить', async () => {
    categories = categories.filter((c) => c !== name);
    saveCategories();
    const affected = tracks.filter((t) => (t.category || '').trim() === name);
    for (const t of affected) {
      t.category = '';
      await idbPut(STORE_TRACKS, t);
    }
    syncCategorySelect();
    updateCounts();
    renderGenres();
    if (activeGenre === 'cat:' + name) { activeGenre = null; renderSearch(); }
    if (libView === 'categories' || libView === 'category:' + name) openLibSub('categories');
    toast('Категория удалена');
  });
}

function updateCounts() {
  $('cntPlaylists').textContent = playlists.length;
  updateLibZeroCounts();
  let favCount = 0;
  let totalBytes = 0;
  const albums = new Set();
  const artists = new Set();
  for (let i = 0; i < tracks.length; i++) {
    const t = tracks[i];
    if (t.favorite) favCount++;
    const al = (t.album || '').trim();
    if (al) albums.add(al);
    const ar = (t.artist || 'Неизвестный исполнитель').trim();
    if (ar) artists.add(ar);
    totalBytes += getTrackByteSize(t);
  }
  _cachedStorageBytes = totalBytes;
  $('cntFavorites').textContent = favCount;
  $('cntAlbums').textContent = albums.size;
  $('cntArtists').textContent = artists.size;
  if ($('cntCategories')) $('cntCategories').textContent = getAllCategories().length;
  $('cntAll').textContent = tracks.length;
  $('storageVal').textContent = `${tracks.length} · ${fmtBytes(totalBytes)} ›`;
}


function updateNetworkUI() {
  const online = navigator.onLine;
  $('netStatusVal').textContent = online ? 'Онлайн' : 'Офлайн';
}

function renderHome() {
  const c = $('homeContent');
  const homeView = $('view-home');
  if (homeView) homeView.classList.remove('home-carousel-active');
  syncBackupReminderUI();

  if (!tracks.length) {
    c.innerHTML = `
      <div class="welcome-card">
        <h3>Добро пожаловать в Музыку</h3>
        <p>Импортируйте MP3 или M4A из «Файлов» или добавьте ссылку — музыка сохранится на устройстве и работает без интернета.</p>
        <button class="wbtn" id="welcomeAddBtn">＋ Добавить первую песню</button>
      </div>`;
    const wb = $('welcomeAddBtn');
    if (wb) wb.onclick = () => openModal('addSheet');
    return;
  }

  if (tracks.length < 3) {
    c.innerHTML = `
      <h2 class="section-title" style="margin-top:6px">Новинки</h2>
      <div class="track-list" style="background:var(--surface);border-radius:18px;padding:4px 14px;border:none;box-shadow:none;margin-bottom:18px">
        ${tracks.map((t) => trackRowHtml(t)).join('')}
      </div>
      <div class="welcome-card" style="background:var(--surface);border:none;color:var(--text);box-shadow:none">
        <h3 style="font-size:18px">Добавь больше музыки</h3>
        <p style="color:var(--text-secondary)">Когда в медиатеке будет 3+ трека, здесь появится карусель подборок.</p>
        <button class="wbtn" id="homeMoreAddBtn" style="background:var(--accent);color:#fff">＋ Добавить треки</button>
      </div>`;
    const mb = $('homeMoreAddBtn');
    if (mb) mb.onclick = () => openModal('addSheet');
    return;
  }

  const homeStyle = localStorage.getItem('musica_home_style') || 'carousel';
  const isCarousel = homeStyle !== 'classic';
  const heroMode = localStorage.getItem('musica_hero_mode') || 'recent';
  const topK = (arr, k, scoreFn) => {
    if (arr.length <= k) return [...arr].sort((a, b) => scoreFn(b) - scoreFn(a));
    const res = [];
    for (let i = 0; i < arr.length; i++) {
      const item = arr[i];
      const sc = scoreFn(item);
      if (res.length === k && sc <= res[k - 1].sc) continue;
      let pos = res.length;
      while (pos > 0 && sc > res[pos - 1].sc) pos--;
      res.splice(pos, 0, { item, sc });
      if (res.length > k) res.pop();
    }
    return res.map((x) => x.item);
  };
  const forYou = topK(tracks, 8, (t) => ((t.playCount || 0) + (t.favorite ? 3 : 0)) * 1e13 + (t.added || 0));
  const recentPlayed = topK(tracks.filter((t) => t.lastPlayed), 10, (t) => t.lastPlayed);
  const recentList = recentPlayed.length ? recentPlayed : tracks.slice(0, 10);
  const newest = tracks.slice(0, 10);
  const favList = [];
  for (let i = 0; i < tracks.length && favList.length < 10; i++) {
    if (tracks[i].favorite) favList.push(tracks[i]);
  }
  const topList = topK(tracks, 10, (t) => t.playCount || 0);
  const forgotList = topK(tracks, 10, (t) => -(t.lastPlayed || 0));

  const modeDefs = [
    { key: 'recent', label: 'Недавнее', list: recentList },
    { key: 'fav', label: 'Любимое', list: favList },
    { key: 'top', label: 'Топ', list: topList },
    { key: 'forgot', label: 'Давно не слушал', list: forgotList }
  ].filter((m) => m.list.length > 0);
  const activeModeObj = modeDefs.find((m) => m.key === heroMode) || modeDefs[0];
  const heroList = activeModeObj.list.slice(0, 8);

  const fmtMeta = (t) => {
    const parts = [];
    if (t.playCount > 0) parts.push(`${t.playCount} просл.`);
    if (t.duration && isFinite(t.duration) && t.duration > 0) parts.push(fmtTime(t.duration));
    if (t.favorite) parts.push('Любимое');
    return parts.join(' · ');
  };

  if (!isCarousel) {
    c.innerHTML = `
      <h2 class="section-title" style="margin-top:8px">Для вас</h2>
      <p class="section-sub">На основе ваших предпочтений</p>
      <div class="h-scroll">
        ${forYou.map((t) => `
          <button class="hero-card" data-play-id="${t.id}">
            ${t.cover ? `<img src="${t.cover}" alt="" decoding="async" loading="lazy">` : monogramTileHtml(t, 'min-art min-art-lg')}
            <div class="overlay">
              <div class="t">${esc(t.title)}</div>
              <div class="a">${esc(t.artist || 'Неизвестный исполнитель')}</div>
            </div>
          </button>`).join('')}
      </div>
      <div class="section-row">
        <h2>Новинки</h2>
        <button class="text-btn" id="homeSeeAllBtn">Все</button>
      </div>
      <div class="track-list">${newest.map(trackRowHtml).join('')}</div>`;
    const seeAll = $('homeSeeAllBtn');
    if (seeAll) seeAll.onclick = () => { switchTab('library'); openLibSub('all'); };
    return;
  }

  c.innerHTML = `
    <div class="hs-wrap" id="homeHeroWrap">
      <div class="hs-toolbar">
        <div class="hs-modes" role="tablist" aria-label="Подборка">
          ${modeDefs.map((m) => `<button type="button" class="hs-chip${m.key === activeModeObj.key ? ' is-active' : ''}" data-hs-mode="${m.key}">${esc(m.label)}</button>`).join('')}
        </div>
        <button type="button" class="hs-mix-btn" id="hhMixBtn" aria-label="Перемешать подборку">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 3h5v5"/><path d="M4 20 21 3"/><path d="M21 16v5h-5"/><path d="m15 15 6 6"/><path d="m4 4 5 5"/></svg>
          <span>Микс</span>
        </button>
      </div>

      <div class="hs-track-rail" id="hsRail">
        ${heroList.map((t, idx) => {
                    const hasCover = !!t.cover;
          const eyebrow = fmtMeta(t);
          return `
            <button type="button" class="hs-card${hasCover ? ' has-cover' : ''}" data-play-id="${t.id}" data-hs-idx="${idx}">
              ${hasCover ? `<img class="hs-bg" src="${t.cover}" alt="" aria-hidden="true" decoding="async">` : ''}
              <div class="hs-scrim" aria-hidden="true"></div>
              <div class="hs-card-inner">
                <div class="hs-art">
                  ${hasCover ? `<img src="${t.cover}" alt="" decoding="async">` : monogramTileHtml(t, 'min-art min-art-hs')}
                </div>
                <div class="hs-info">
                  ${eyebrow ? `<div class="hs-eyebrow">${esc(eyebrow)}</div>` : ''}
                  <div class="hs-title">${esc(t.title)}</div>
                  <div class="hs-artist">${esc(t.artist || 'Неизвестный исполнитель')}</div>
                </div>
                <span class="hs-play" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="currentColor"><path d="M6.8 4.8v14.4a1 1 0 0 0 1.53.85l11.4-7.2a1 1 0 0 0 0-1.7l-11.4-7.2A1 1 0 0 0 6.8 4.8z"/></svg>
                </span>
              </div>
            </button>`;
        }).join('')}
      </div>

      <div class="hs-dots" id="hsDots" aria-hidden="true">
        ${heroList.map((_, idx) => `<span class="hs-dot${idx === 0 ? ' is-active' : ''}"></span>`).join('')}
      </div>
    </div>

    <div class="section-row" style="margin-top:20px">
      <h2>Новинки</h2>
      <button class="text-btn" id="homeSeeAllBtn">Все</button>
    </div>
    <div class="track-list">${newest.map(trackRowHtml).join('')}</div>`;

  const seeAll = $('homeSeeAllBtn');
  if (seeAll) seeAll.onclick = () => { switchTab('library'); openLibSub('all'); };

  c.querySelectorAll('[data-hs-mode]').forEach((btn) => {
    btn.onclick = () => {
      const key = btn.dataset.hsMode;
      if (key && key !== activeModeObj.key) {
        localStorage.setItem('musica_hero_mode', key);
        renderHome();
      }
    };
  });
  const mixBtn = $('hhMixBtn');
  if (mixBtn) {
    mixBtn.onclick = () => {
      const pool = heroList.slice();
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      if (pool.length && typeof playQueue === 'function') playQueue(pool, 0);
      else if (pool.length && typeof playTrack === 'function') playTrack(pool[0].id);
    };
  }
  const rail = $('hsRail');
  const dotsWrap = $('hsDots');
  if (rail && dotsWrap) {
    const cards = [...rail.querySelectorAll('.hs-card')];
    const dots = [...dotsWrap.querySelectorAll('.hs-dot')];
    let rafId = 0;
    const syncDots = () => {
      rafId = 0;
      if (!cards.length) return;
      const left = rail.scrollLeft;
      let bestIdx = 0, bestDist = Infinity;
      for (let i = 0; i < cards.length; i++) {
        const d = Math.abs(cards[i].offsetLeft - 16 - left);
        if (d < bestDist) { bestDist = d; bestIdx = i; }
      }
      dots.forEach((dot, i) => dot.classList.toggle('is-active', i === bestIdx));
    };
    rail.addEventListener('scroll', () => {
      if (!rafId) rafId = requestAnimationFrame(syncDots);
    }, { passive: true });
    requestAnimationFrame(syncDots);
  }
}

const IOS_CHEVRON = '<svg class="ios-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>';
const SMART_ICONS = {
  fav: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>',
  recent: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  top: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19h16"/><path d="M7 16v-5"/><path d="M12 16V7"/><path d="M17 16v-3"/></svg>',
  forgotten: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>',
  nocover: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="9" cy="9" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>',
  nolyrics: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>'
};

function getSmartCollections() {
  const favs = tracks.filter((t) => t.favorite);
  const top = tracks.filter((t) => (t.playCount || 0) > 0);
  const noCover = tracks.filter((t) => !t.cover);
  const noLyrics = tracks.filter((t) => !t.lyrics || !t.lyrics.trim());
  const rows = [
    { key: 'smart:played', title: 'Недавно слушали', count: tracks.filter((t) => t.lastPlayed).length, icon: SMART_ICONS.recent },
    { key: 'smart:fav', title: 'Любимые', count: favs.length, icon: SMART_ICONS.fav },
    { key: 'smart:recent', title: 'Недавно добавлено', count: tracks.length, icon: SMART_ICONS.recent },
    { key: 'smart:top', title: 'Топ прослушиваний', count: top.length, icon: SMART_ICONS.top },
    { key: 'smart:forgotten', title: 'Давно не слушал', count: tracks.length, icon: SMART_ICONS.forgotten }
  ];
  if (noCover.length) rows.push({ key: 'smart:nocover', title: 'Без обложки', count: noCover.length, icon: SMART_ICONS.nocover });
  if (noLyrics.length && tracks.length) rows.push({ key: 'smart:nolyrics', title: 'Без текста', count: noLyrics.length, icon: SMART_ICONS.nolyrics });
  return rows;
}

function getSmartCover(key) {
  let list = [];
  if (key === 'smart:played') list = [...tracks].filter((t) => t.lastPlayed && t.cover).sort((a, b) => b.lastPlayed - a.lastPlayed);
  else if (key === 'smart:fav') list = tracks.filter((t) => t.favorite && t.cover);
  else if (key === 'smart:recent') list = [...tracks].sort((a, b) => (b.added || 0) - (a.added || 0)).filter((t) => t.cover);
  else if (key === 'smart:top') list = tracks.filter((t) => (t.playCount || 0) > 0 && t.cover).sort((a, b) => (b.playCount || 0) - (a.playCount || 0));
  else if (key === 'smart:forgotten') list = [...tracks].sort((a, b) => (a.lastPlayed || 0) - (b.lastPlayed || 0)).filter((t) => t.cover);
  else if (key === 'smart:nolyrics') list = tracks.filter((t) => (!t.lyrics || !t.lyrics.trim()) && t.cover);
  return list.length ? (list[0].coverThumb || list[0].cover) : null;
}

const CAT_STYLES = {
  'фонк': { g: 'linear-gradient(135deg, #c9184a 0%, #590d22 100%)', ico: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M13 2L4 14h6l-1 8 9-12h-6l1-8z"/></svg>' },
  'рэп': { g: 'linear-gradient(135deg, #f97316 0%, #9a3412 100%)', ico: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v3"/><path d="M8 21h8"/></svg>' },
  'вайб': { g: 'linear-gradient(135deg, #7c3aed 0%, #312e81 100%)', ico: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l2.1 6.2L20 10.3l-5.9 2.1L12 18.6l-2.1-6.2L4 10.3l5.9-2.1L12 2z"/><path d="M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16z"/></svg>' },
  'дорога': { g: 'linear-gradient(135deg, #0ea5e9 0%, #1e3a8a 100%)', ico: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" fill="currentColor" stroke="none"/></svg>' },
  'спорт': { g: 'linear-gradient(135deg, #10b981 0%, #065f46 100%)', ico: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12h4l3-7 6 14 3-7h4"/></svg>' },
  'рок': { g: 'linear-gradient(135deg, #dc2626 0%, #450a0a 100%)', ico: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>' },
  'поп': { g: 'linear-gradient(135deg, #ec4899 0%, #831843 100%)', ico: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 21s-7-4.5-9.2-8.7C1.1 8.8 3.4 5 7.2 5c2.1 0 3.7 1.1 4.8 2.6C13.1 6.1 14.7 5 16.8 5c3.8 0 6.1 3.8 4.4 7.3C19 16.5 12 21 12 21z"/></svg>' },
  'электро': { g: 'linear-gradient(135deg, #06b6d4 0%, #0e7490 100%)', ico: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 10v4"/><path d="M8 6v12"/><path d="M12 3v18"/><path d="M16 7v10"/><path d="M20 10v4"/></svg>' }
};
const FALLBACK_CAT_GRADIENTS = [
  'linear-gradient(135deg, #e11d48 0%, #881337 100%)',
  'linear-gradient(135deg, #2563eb 0%, #1e3a8a 100%)',
  'linear-gradient(135deg, #9333ea 0%, #3b0764 100%)',
  'linear-gradient(135deg, #ea580c 0%, #7c2d12 100%)',
  'linear-gradient(135deg, #0d9488 0%, #134e4a 100%)',
  'linear-gradient(135deg, #db2777 0%, #701a75 100%)'
];
const FALLBACK_CAT_ICONS = [
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/></svg>',
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/></svg>',
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><path d="M4 10v4"/><path d="M8 6v12"/><path d="M12 3v18"/><path d="M16 7v10"/><path d="M20 10v4"/></svg>',
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>'
];
function getCatStyle(name) {
  const key = String(name || '').trim().toLowerCase();
  if (CAT_STYLES[key]) return CAT_STYLES[key];
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return {
    g: FALLBACK_CAT_GRADIENTS[h % FALLBACK_CAT_GRADIENTS.length],
    ico: FALLBACK_CAT_ICONS[h % FALLBACK_CAT_ICONS.length]
  };
}

function renderGenres() {
  const rows = getSmartCollections();
  const artistMap = new Map();
  tracks.forEach((t) => {
    const a = (t.artist || '').trim();
    if (!a || a === 'Неизвестный исполнитель' || a === 'Онлайн-поток' || a === 'Добавлено по ссылке') return;
    if (!artistMap.has(a)) artistMap.set(a, { name: a, count: 0, cover: t.coverThumb || t.cover || null });
    const entry = artistMap.get(a);
    entry.count++;
    if (!entry.cover && (t.coverThumb || t.cover)) entry.cover = t.coverThumb || t.cover;
  });
  const topArtists = [...artistMap.values()].sort((a, b) => b.count - a.count).slice(0, 10);

  // Smart collections as clean Apple Music-style grouped list (zero orphans, zero noisy "0"s)
  const smartListHtml = `
    <div class="search-smart-list">
      ${rows.map((r) => `
        <button type="button" class="search-smart-row" data-genre="${esc(r.key)}">
          <span class="search-smart-ico">${r.icon}</span>
          <span class="search-smart-title">${esc(r.title)}</span>
          ${r.count > 0 ? `<span class="search-smart-count">${r.count}</span>` : ''}
          <span class="search-smart-chev" aria-hidden="true">${IOS_CHEVRON}</span>
        </button>`).join('')}
    </div>
  `;

  // Categories as vibrant 2xN Apple Music gradient cards (odd last card spans full width — zero hole)
  const allCats = getAllCategories();
  const isOdd = allCats.length % 2 === 1;
  const catsHtml = allCats.length ? `
    <div class="ios-section-label">Категории</div>
    <div class="am-cat-grid">
      ${allCats.map((cat, idx) => {
        const list = tracks.filter((t) => (t.category || '').trim().toLowerCase() === cat.toLowerCase());
        const covObj = list.find((t) => t.coverThumb || t.cover);
        const cov = covObj ? (covObj.coverThumb || covObj.cover) : null;
        const st = getCatStyle(cat);
        const wideCls = (isOdd && idx === allCats.length - 1) ? ' is-wide' : '';
        return `
        <button type="button" class="am-cat-card${wideCls}" data-genre="${esc('cat:' + cat)}" style="background:${st.g}">
          ${cov
            ? `<img class="am-cat-art" src="${cov}" alt="" decoding="async" loading="lazy">`
            : `<span class="am-cat-watermark" aria-hidden="true">${st.ico}</span>`}
          <span class="am-cat-title">${esc(cat)}</span>
        </button>`;
      }).join('')}
    </div>
  ` : '';

  const artistsHtml = topArtists.length ? `
    <div class="ios-section-label">Исполнители</div>
    <div class="ios-artist-strip">
      ${topArtists.map((a) => `
        <button class="ios-artist-chip" data-genre="${esc('artist:' + a.name)}">
          <span class="ios-artist-avatar">${a.cover ? `<img src="${a.cover}" alt="" decoding="async" loading="lazy">` : `<span class="ios-artist-initial">${esc(a.name.charAt(0).toUpperCase())}</span>`}</span>
          <span class="ios-artist-name">${esc(a.name)}</span>
        </button>
      `).join('')}
    </div>
  ` : '';

  $('genreGrid').innerHTML = smartListHtml + catsHtml + artistsHtml;
}

function closeSearchSub() {
  disconnectProgObserver();
  activeGenre = '';
  const s = $('searchSub');
  if (s) {
    s.classList.remove('lib-push-in', 'is-dragging', 'is-settling');
    s.style.removeProperty('--sub-drag-x');
    s.style.removeProperty('--sub-drag-opacity');
    s.style.transform = '';
    s.style.transition = '';
    s.style.display = 'none';
  }
  const m = $('searchMain');
  if (m) m.style.display = 'block';
  renderSearch();
}

function renderSearch() {
  const q = ($('searchInput').value || '').trim().toLowerCase();
  $('searchClear').classList.toggle('show', q.length > 0);
  const genreKey = activeGenre || '';
  const inSub = !!genreKey && !q;
  const searchMain = $('searchMain');
  const searchSub = $('searchSub');
  const wasSubClosed = searchSub && searchSub.style.display === 'none';

  if (searchMain) searchMain.style.display = inSub ? 'none' : 'block';
  if (searchSub) {
    searchSub.style.display = inSub ? 'block' : 'none';
    if (!inSub) {
      searchSub.classList.remove('lib-push-in');
      searchSub.style.transform = '';
      searchSub.style.transition = '';
    } else if (wasSubClosed) {
      searchSub.classList.remove('lib-push-in');
      void searchSub.offsetWidth;
      searchSub.classList.add('lib-push-in');
    }
  }

  $('genreGrid').style.display = q.length > 0 ? 'none' : 'block';
  $('searchResults').style.display = q.length > 0 ? 'flex' : 'none';

  const smartTitles = {
    'smart:played': 'Недавно слушали',
    'smart:fav': 'Любимые',
    'smart:recent': 'Недавно добавлено',
    'smart:top': 'Топ прослушиваний',
    'smart:forgotten': 'Давно не слушал',
    'smart:nocover': 'Без обложки',
    'smart:nolyrics': 'Без текста'
  };
  const label = genreKey.startsWith('cat:')
    ? genreKey.slice(4)
    : (genreKey.startsWith('artist:') ? genreKey.slice(7) : (smartTitles[genreKey] || genreKey));

  if (inSub) {
    $('searchSubTitle').textContent = label;
    let filtered;
    if (genreKey === 'smart:played') filtered = [...tracks].filter((t) => t.lastPlayed).sort((a, b) => b.lastPlayed - a.lastPlayed);
    else if (genreKey === 'smart:fav') filtered = tracks.filter((t) => t.favorite);
    else if (genreKey === 'smart:recent') filtered = [...tracks].sort((a, b) => (b.added || 0) - (a.added || 0));
    else if (genreKey === 'smart:top') filtered = tracks.filter((t) => (t.playCount || 0) > 0).sort((a, b) => (b.playCount || 0) - (a.playCount || 0));
    else if (genreKey === 'smart:forgotten') filtered = [...tracks].sort((a, b) => (a.lastPlayed || 0) - (b.lastPlayed || 0));
    else if (genreKey === 'smart:nocover') filtered = tracks.filter((t) => !t.cover);
    else if (genreKey === 'smart:nolyrics') filtered = tracks.filter((t) => !t.lyrics || !t.lyrics.trim());
    else if (genreKey.startsWith('cat:')) filtered = tracks.filter((t) => (t.category || '').trim().toLowerCase() === genreKey.slice(4).toLowerCase());
    else if (genreKey.startsWith('artist:')) filtered = tracks.filter((t) => (t.artist || '').trim() === genreKey.slice(7));
    else filtered = tracks.filter((t) => (t.genre || '').toLowerCase() === genreKey.toLowerCase());

    const subEl = $('searchSubBody');
    if (filtered.length) {
      mountTrackListProgressive(subEl, filtered);
    } else {
      disconnectProgObserver();
      subEl.innerHTML = libEmptyHtml('music', `В подборке «${esc(label)}» пока нет треков.`);
    }
    return;
  }

  if (!q) return;
  const filtered = [];
  for (let i = 0; i < tracks.length; i++) {
    const t = tracks[i];
    const key = t._searchKey || (t._searchKey = _buildSearchKey(t));
    if (key.includes(q)) filtered.push(t);
  }
  const resEl = $('searchResults');
  if (filtered.length) {
    mountTrackListProgressive(resEl, filtered);
  } else {
    disconnectProgObserver();
    resEl.innerHTML = libEmptyHtml('search', 'Ничего не найдено.');
  }
}

function sortBarHtml(count) {
  return `<div class="sort-bar">
    <span style="font-size:13px;color:var(--text-secondary)">Треков: ${count}</span>
    <select class="sort-select" id="libSortSelect">
      <option value="added" ${sortMode==='added'?'selected':''}>По дате</option>
      <option value="title" ${sortMode==='title'?'selected':''}>По названию</option>
      <option value="artist" ${sortMode==='artist'?'selected':''}>По артисту</option>
      <option value="plays" ${sortMode==='plays'?'selected':''}>Часто слушаемые</option>
      <option value="size" ${sortMode==='size'?'selected':''}>По размеру</option>
    </select>
  </div>`;
}

function bindSortSelect() {
  const sel = $('libSortSelect');
  if (sel) sel.onchange = () => {
    sortMode = sel.value;
    localStorage.setItem('musica_sort', sortMode);
    openLibSub(libView);
  };
}


let libPlFilter = 'all';
let libPlSort = 'name';
let libTrackFilter = 'all';
let libFavFilter = 'all';
let libArtistSort = 'name';
let libAlbumSort = 'name';


const LIB_EMPTY_ICONS = {
  music: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M9 18V6l11-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/></svg>',
  download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v7m0 0l-3-3m3 3l3-3"/></svg>',
  heart: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 20.2c-.3 0-.6-.1-.85-.3C6.8 16.5 3.6 13.5 3.6 9.8 3.6 6.8 5.9 4.5 8.7 4.5c1.6 0 2.9.8 3.3 1.9.4-1.1 1.7-1.9 3.3-1.9 2.8 0 5.1 2.3 5.1 5.3 0 3.7-3.2 6.7-7.55 10.1-.25.2-.55.3-.85.3Z"/></svg>',
  tag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><circle cx="7.5" cy="7.5" r="1.2" fill="currentColor" stroke="none"/></svg>',
  playlist: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4 6h10M4 11h10M4 16h6M17 15V6l4-1"/><circle cx="15" cy="16" r="2.2" fill="currentColor" stroke="none"/></svg>',
  album: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3h8M6 6h12"/><rect x="4" y="9" width="16" height="12" rx="2.5"/></svg>',
  artist: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8.5" r="3.5"/><path d="M5 20c0-3.6 3.1-6 7-6s7 2.4 7 6"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.6-3.6"/></svg>'
};
function libEmptyHtml(kind, textHtml) {
  return `<div class="empty-state"><span class="empty-state-ico" aria-hidden="true">${LIB_EMPTY_ICONS[kind] || LIB_EMPTY_ICONS.music}</span><div>${textHtml}</div></div>`;
}

function updateLibZeroCounts() {
  ['cntPlaylists', 'cntArtists', 'cntAlbums', 'cntFavorites', 'cntCategories', 'cntAll'].forEach((id) => {
    const el = $(id);
    if (!el) return;
    const n = parseInt(el.textContent, 10) || 0;
    el.classList.toggle('is-zero', n === 0);
  });
}

function setLibTrackSortOptions(sel, rerenderType) {
  sel.innerHTML = [
    `<option value="" selected disabled hidden>Сортировка</option>`,
    `<option value="added">${sortMode === 'added' ? '✓ ' : ''}По дате</option>`,
    `<option value="title">${sortMode === 'title' ? '✓ ' : ''}По названию</option>`,
    `<option value="artist">${sortMode === 'artist' ? '✓ ' : ''}По артисту</option>`,
    `<option value="plays">${sortMode === 'plays' ? '✓ ' : ''}Часто слушаемые</option>`,
    `<option value="size">${sortMode === 'size' ? '✓ ' : ''}По размеру</option>`
  ].join('');
  sel.onchange = () => {
    if (!sel.value) return;
    sortMode = sel.value;
    localStorage.setItem('musica_sort', sortMode);
    sel.value = '';
    openLibSub(rerenderType);
  };
}

function syncLibSubToolbar(type) {
  const pill = $('libSubPill');
  const actionBtn = $('libSubAction');
  const filterWrap = $('libSubFilterWrap');
  const filterSel = $('libSubFilterSelect');
  const moreWrap = $('libSubMoreWrap');
  const moreSel = $('libSubMoreSelect');
  const right = $('libSubRight');
  if (!pill || !filterWrap || !filterSel || !moreWrap || !moreSel || !right) return;

  // Hard reset: never leak previous section's options or visibility
  pill.hidden = true;
  filterWrap.hidden = true;
  filterWrap.classList.remove('has-filter');
  filterSel.innerHTML = '';
  filterSel.onchange = null;
  moreWrap.hidden = true;
  moreSel.innerHTML = '';
  moreSel.onchange = null;
  if (moreWrap.parentNode !== right) right.appendChild(moreWrap);

  const allowAction = (type === 'all' || type === 'downloaded' || type === 'playlists' || type === 'categories');
  if (actionBtn) {
    actionBtn.hidden = !allowAction;
    actionBtn.style.display = allowAction ? 'inline-flex' : 'none';
  }
  const hasAction = allowAction && !!actionBtn;

  if (type === 'playlists') {
    pill.hidden = false;
    filterWrap.hidden = false;
    filterWrap.classList.toggle('has-filter', libPlFilter !== 'all');
    filterSel.innerHTML = [
      `<option value="all" ${libPlFilter === 'all' ? 'selected' : ''}>Все плейлисты</option>`,
      `<option value="nonempty" ${libPlFilter === 'nonempty' ? 'selected' : ''}>Не пустые</option>`
    ].join('');
    filterSel.onchange = () => { libPlFilter = filterSel.value || 'all'; openLibSub('playlists'); };
    moreWrap.hidden = false;
    moreSel.innerHTML = [
      `<option value="" selected disabled hidden>Сортировка</option>`,
      `<option value="name">${libPlSort === 'name' ? '✓ ' : ''}Название</option>`,
      `<option value="count">${libPlSort === 'count' ? '✓ ' : ''}По количеству</option>`
    ].join('');
    moreSel.onchange = () => {
      if (!moreSel.value) return;
      libPlSort = moreSel.value;
      moreSel.value = '';
      openLibSub('playlists');
    };
    return;
  }

  if (type === 'all' || type === 'downloaded') {
    pill.hidden = false;
    filterWrap.hidden = false;
    filterWrap.classList.toggle('has-filter', libTrackFilter !== 'all');
    filterSel.innerHTML = [
      `<option value="all" ${libTrackFilter === 'all' ? 'selected' : ''}>Все треки</option>`,
      `<option value="fav" ${libTrackFilter === 'fav' ? 'selected' : ''}>Избранное</option>`,
      `<option value="cover" ${libTrackFilter === 'cover' ? 'selected' : ''}>С обложкой</option>`
    ].join('');
    filterSel.onchange = () => { libTrackFilter = filterSel.value || 'all'; openLibSub(type); };
    moreWrap.hidden = false;
    setLibTrackSortOptions(moreSel, type);
    return;
  }

  if (type === 'favorites') {
    pill.hidden = false;
    filterWrap.hidden = false;
    filterWrap.classList.toggle('has-filter', libFavFilter !== 'all');
    filterSel.innerHTML = [
      `<option value="all" ${libFavFilter === 'all' ? 'selected' : ''}>Все любимые</option>`,
      `<option value="cover" ${libFavFilter === 'cover' ? 'selected' : ''}>С обложкой</option>`
    ].join('');
    filterSel.onchange = () => { libFavFilter = filterSel.value || 'all'; openLibSub('favorites'); };
    moreWrap.hidden = false;
    if (moreWrap.parentNode !== pill) pill.appendChild(moreWrap);
    setLibTrackSortOptions(moreSel, 'favorites');
    return;
  }

  if (type === 'artists') {
    moreWrap.hidden = false;
    moreSel.innerHTML = [
      `<option value="" selected disabled hidden>Сортировка</option>`,
      `<option value="name">${libArtistSort === 'name' ? '✓ ' : ''}По имени (А–Я)</option>`,
      `<option value="count">${libArtistSort === 'count' ? '✓ ' : ''}По числу треков</option>`
    ].join('');
    moreSel.onchange = () => {
      if (!moreSel.value) return;
      libArtistSort = moreSel.value;
      moreSel.value = '';
      openLibSub('artists');
    };
    return;
  }

  if (type === 'albums') {
    moreWrap.hidden = false;
    moreSel.innerHTML = [
      `<option value="" selected disabled hidden>Сортировка</option>`,
      `<option value="name">${libAlbumSort === 'name' ? '✓ ' : ''}По названию (А–Я)</option>`,
      `<option value="count">${libAlbumSort === 'count' ? '✓ ' : ''}По числу треков</option>`
    ].join('');
    moreSel.onchange = () => {
      if (!moreSel.value) return;
      libAlbumSort = moreSel.value;
      moreSel.value = '';
      openLibSub('albums');
    };
    return;
  }

  if (type === 'categories') {
    if (hasAction) pill.hidden = false;
    return;
  }

  // Detail views: category:*, playlist:*, album:*, artist:*
  if (type.startsWith('category:') || type.startsWith('playlist:') || type.startsWith('album:') || type.startsWith('artist:')) {
    moreWrap.hidden = false;
    setLibTrackSortOptions(moreSel, type);
    if (hasAction) pill.hidden = false;
    return;
  }

  if (hasAction) pill.hidden = false;
}

function openLibSub(type) {
  const _wasClosed = $('libSub').style.display === 'none';
  libView = type;
  $('libMain').style.display = 'none';
  $('libSub').style.display = 'block';
  if (_wasClosed) { const _s = $('libSub'); _s.classList.remove('lib-push-in'); void _s.offsetWidth; _s.classList.add('lib-push-in'); }
  const body = $('libSubBody');
  const titleEl = $('libSubTitle');
  const actionBtn = $('libSubAction');
  actionBtn.hidden = true;
  actionBtn.style.display = 'none';
  actionBtn.onclick = null;

  if (type === 'all') {
    titleEl.textContent = 'Все треки';
    actionBtn.style.display = 'grid';
    actionBtn.onclick = () => openModal('addSheet');
    syncLibSubToolbar(type);
    let _src = tracks;
    if (libTrackFilter === 'fav') _src = _src.filter((t) => t.favorite);
    else if (libTrackFilter === 'cover') _src = _src.filter((t) => t.cover || t.coverThumb);
    const list = sortTracksList(_src);
    if (!list.length) {
      body.innerHTML = libEmptyHtml('music', 'Медиатека пуста.<br>Нажмите «+», чтобы добавить трек.');
    } else {
      body.innerHTML = '<div class="track-list" id="libSubTrackList"></div>';
      mountTrackListProgressive($('libSubTrackList'), list, { showSize: type === 'downloaded' });
    }
    bindSortSelect();
    return;
  }
  if (type === 'downloaded') {
    titleEl.textContent = 'Скачанные треки';
    actionBtn.style.display = 'grid';
    actionBtn.onclick = () => openModal('addSheet');
    syncLibSubToolbar(type);
    let _src = tracks;
    if (libTrackFilter === 'fav') _src = _src.filter((t) => t.favorite);
    else if (libTrackFilter === 'cover') _src = _src.filter((t) => t.cover || t.coverThumb);
    const list = sortTracksList(_src);
    body.innerHTML = `<div class="group-card" style="margin-bottom:14px">
      <div class="group-row"><span>Треков на устройстве</span><span class="val">${tracks.length}</span></div>
      <div class="group-row"><span>Размер аудио</span><span class="val">${fmtBytes(totalStorageBytes())}</span></div>
      <div class="group-row"><span>Статус сети</span><span class="val">${navigator.onLine ? 'Онлайн' : 'Офлайн'}</span></div>
    </div>${list.length ? '<div class="track-list" id="libSubTrackList"></div>' : libEmptyHtml('download', 'Нет сохранённых треков.')}`;
    if (list.length) mountTrackListProgressive($('libSubTrackList'), list, { showSize: type === 'downloaded' });
    bindSortSelect();
    return;
  }
  if (type === 'favorites') {
    titleEl.textContent = 'Любимая музыка';
    syncLibSubToolbar(type);
    let _favSrc = tracks.filter((t) => t.favorite);
    if (libFavFilter === 'cover') _favSrc = _favSrc.filter((t) => t.cover || t.coverThumb);
    const favs = sortTracksList(_favSrc);
    body.innerHTML = favs.length ? '<div class="track-list" id="libSubList"></div>' : libEmptyHtml('heart', 'Отметьте треки сердечком — они появятся здесь.');
    if (favs.length) mountTrackListProgressive($('libSubList'), favs);
    bindSortSelect();
    return;
  }
  if (type === 'categories') {
    titleEl.textContent = 'Категории';
    actionBtn.style.display = 'grid';
    actionBtn.onclick = promptAddCategory;
    syncLibSubToolbar(type);
    const allCats = getAllCategories();
    body.innerHTML = allCats.length ? allCats.map((cat) => {
      const list = tracks.filter((t) => (t.category || '').trim().toLowerCase() === cat.toLowerCase());
      const covObj = list.find((t) => t.coverThumb || t.cover);
      const artBox = covObj
        ? `<div class="pl-collage" style="grid-template-columns:1fr"><img src="${covObj.coverThumb || covObj.cover}" alt="" decoding="async" loading="lazy"></div>`
        : `<span class="cat-row-ico">${ICON_TAG}</span>`;
      return `<div class="playlist-card">${artBox}<button class="playlist-info" data-open-cat="${esc(cat)}"><div class="t">${esc(cat)}</div><div class="c">${pluralTracks(list.length)}</div></button><button class="cat-del-btn" data-del-cat="${esc(cat)}" aria-label="Удалить категорию">${ICON_TRASH_SM}</button></div>`;
    }).join('') : libEmptyHtml('tag', 'Пока нет категорий.<br>Нажмите «+» справа вверху.');
    return;
  }
  if (type.startsWith('category:')) {
    const name = type.slice(9);
    titleEl.textContent = name;
    syncLibSubToolbar(type);
    const list = sortTracksList(tracks.filter((t) => (t.category || '').trim().toLowerCase() === name.toLowerCase()));
    body.innerHTML = list.length
      ? '<div class="track-list" id="libSubList"></div>'
      : libEmptyHtml('tag', `В категории «${esc(name)}» пока нет треков.<br>Назначьте категорию в редактировании трека.`);
    if (list.length) mountTrackListProgressive($('libSubList'), list);
    bindSortSelect();
    return;
  }
  if (type === 'playlists') {
    titleEl.textContent = 'Плейлисты';
    actionBtn.style.display = 'grid';
    actionBtn.onclick = promptCreatePlaylist;
    syncLibSubToolbar(type);
    let _pls = [...playlists];
    if (libPlFilter === 'nonempty') _pls = _pls.filter((p) => (p.trackIds || []).some((id) => getTrack(id)));
    if (libPlSort === 'name') _pls.sort((a, b) => (a.name || '').localeCompare(b.name || '', 'ru'));
    else if (libPlSort === 'count') _pls.sort((a, b) => (b.trackIds || []).length - (a.trackIds || []).length);
    const folderCards = _pls.map((p) => {
      const pTracks = (p.trackIds || []).map((id) => getTrack(id)).filter(Boolean);
      const cnt = pTracks.length;
      const covers = pTracks.filter((t) => t.cover).slice(0, 3);
      const artists = [...new Set(pTracks.map((t) => (t.artist || '').trim()).filter(Boolean))].slice(0, 2).join(', ');
      const subText = artists ? artists : pluralTracks(cnt);
      const n = covers.length;
      const peekHtml = n
        ? `<div class="pl-folder-peeks peeks-${n}">${covers.map((t, i) => `<img class="pl-peek pl-peek-${i}" src="${t.cover}" alt="" decoding="async" loading="lazy">`).join('')}</div>`
        : '';
      return `<div class="pl-folder-card">
        <button type="button" class="pl-folder-open" data-open-pl="${p.id}" aria-label="${esc(p.name)}">
          <div class="pl-folder-stage">
            <div class="pl-folder-back" aria-hidden="true"><svg class="pl-folder-svg" viewBox="0 0 220 176" preserveAspectRatio="none" aria-hidden="true"><path fill="currentColor" d="M26,4 H78 C91,4 97,14 106,22 C113,28 122,30 134,30 H194 C208.36,30 220,41.64 220,56 V150 C220,164.36 208.36,176 194,176 H26 C11.64,176 0,164.36 0,150 V30 C0,15.64 11.64,4 26,4 Z"/></svg></div>
            ${peekHtml}
            <div class="pl-folder-front" aria-hidden="true"><svg class="pl-folder-svg" viewBox="0 0 220 134" preserveAspectRatio="none" aria-hidden="true"><path fill="currentColor" d="M26,0 H116 C129,0 135,9 144,17 C151,23 160,25 172,25 H194 C208.36,25 220,36.64 220,51 V108 C220,122.36 208.36,134 194,134 H26 C11.64,134 0,122.36 0,108 V26 C0,11.64 11.64,0 26,0 Z"/></svg></div>
          </div>
          <div class="pl-folder-meta">
            <div class="pl-folder-title">${esc(p.name)}</div>
            <div class="pl-folder-sub">${esc(subText)}</div>
          </div>
        </button>
        <button type="button" class="pl-folder-more" data-pl-menu="${p.id}" aria-label="Меню">${ICON_MORE}</button>
      </div>`;
    }).join('');
    const newCard = `<div class="pl-folder-card pl-folder-card-new">
      <button type="button" class="pl-folder-open" data-create-pl="1" aria-label="Новый плейлист">
        <div class="pl-folder-stage">
          <div class="pl-folder-back" aria-hidden="true"><svg class="pl-folder-svg" viewBox="0 0 220 176" preserveAspectRatio="none" aria-hidden="true"><path fill="currentColor" d="M26,4 H78 C91,4 97,14 106,22 C113,28 122,30 134,30 H194 C208.36,30 220,41.64 220,56 V150 C220,164.36 208.36,176 194,176 H26 C11.64,176 0,164.36 0,150 V30 C0,15.64 11.64,4 26,4 Z"/></svg></div>
          <div class="pl-folder-front pl-folder-front-new" aria-hidden="true"><svg class="pl-folder-svg" viewBox="0 0 220 134" preserveAspectRatio="none" aria-hidden="true"><path fill="currentColor" d="M26,0 H116 C129,0 135,9 144,17 C151,23 160,25 172,25 H194 C208.36,25 220,36.64 220,51 V108 C220,122.36 208.36,134 194,134 H26 C11.64,134 0,122.36 0,108 V26 C0,11.64 11.64,0 26,0 Z"/></svg>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>
          </div>
        </div>
        <div class="pl-folder-meta">
          <div class="pl-folder-title">Новый плейлист</div>
        </div>
      </button>
    </div>`;
    body.innerHTML = `<div class="pl-folder-grid">${folderCards}${newCard}</div>`;
    return;
  }
  const buildHero = (title, meta, cover, isRound, onPlayFn) => {
    const art = cover ? `<img src="${cover}" alt="" decoding="async">` : ICON_NOTE;
    return `<div class="sub-hero">
      <div class="sub-hero-bg" id="subHeroBg"></div>
      <div class="sub-hero-art ${isRound ? 'round' : ''}">${art}</div>
      <h2 class="sub-hero-title">${esc(title)}</h2>
      <div class="sub-hero-meta">${esc(meta)}</div>
      <div class="sub-hero-actions">
        <button class="hero-side-btn" id="heroShuffleBtn" aria-label="Перемешать">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/></svg>
        </button>
        <button class="hero-play-btn" id="heroPlayBtn" aria-label="Слушать">${ICON_PLAY}</button>
        <button class="hero-side-btn" id="heroFavInfoBtn" aria-label="Всего треков" style="font-size:12px;font-weight:700">${meta.split(' ')[0]}</button>
      </div>
    </div>`;
  };
  const bindHero = (list, cover) => {
    const hp = $('heroPlayBtn');
    const hs = $('heroShuffleBtn');
    if (hp && list.length) hp.onclick = () => { shuffleOn = false; queue = list.map((t) => t.id); playTrack(list[0].id); };
    if (hs && list.length) hs.onclick = () => { shuffleOn = true; queue = list.map((t) => t.id); playTrack(list[Math.floor(Math.random() * list.length)].id); };
    if (cover) getCoverTint(cover, (rgb) => applyTintBg($('subHeroBg'), rgb, 0.45));
  };

  if (type.startsWith('playlist:')) {
    const pid = Number(type.split(':')[1]);
    const p = playlists.find((x) => x.id === pid);
    if (!p) { openLibSub('playlists'); return; }
    titleEl.textContent = p.name;
    const plTracks = (p.trackIds || []).map((id) => getTrack(id)).filter(Boolean);
    const cov = (plTracks.find((t) => t.cover) || {}).cover || null;
    body.innerHTML = plTracks.length
      ? `${buildHero(p.name, `${pluralTracks(plTracks.length)}`, cov, false)}<div class="track-list" id="libSubList"></div>`
      : libEmptyHtml('playlist', 'В плейлисте пока пусто.');
    if (plTracks.length) {
      mountTrackListProgressive($('libSubList'), plTracks, { playlistId: p.id });
      bindHero(plTracks, cov);
    }
    return;
  }
  if (type === 'albums') {
    syncLibSubToolbar(type);
    titleEl.textContent = 'Альбомы';
    const map = {};
    tracks.forEach((t) => { const a = (t.album || '').trim(); if (a) (map[a] ||= []).push(t); });
    const keys = Object.keys(map).sort((a, b) => libAlbumSort === 'count' ? map[b].length - map[a].length : a.localeCompare(b, 'ru'));
    body.innerHTML = keys.length
      ? `<div class="grid-3">${keys.map((k) => {
          const cov = (map[k].find((t) => t.cover) || {}).cover || null;
          return `<button class="g-card" data-open-album="${esc(k)}">
            <div class="g-art">${cov ? `<img src="${cov}" alt="" decoding="async" loading="lazy">` : ICON_NOTE}</div>
            <div class="g-title">${esc(k)}</div>
            <div class="g-sub">${pluralTracks(map[k].length)}</div>
          </button>`;
        }).join('')}</div>`
      : libEmptyHtml('album', 'Альбомы появятся из ID3-тегов или при редактировании трека.');
    return;
  }
  if (type.startsWith('album:')) {
    syncLibSubToolbar(type);
    const name = type.slice(6);
    titleEl.textContent = name;
    const list = tracks.filter((t) => (t.album || '').trim() === name);
    const cov = (list.find((t) => t.cover) || {}).cover || null;
    body.innerHTML = `${buildHero(name, pluralTracks(list.length), cov, false)}<div class="track-list" id="libSubList"></div>`;
    mountTrackListProgressive($('libSubList'), list);
    bindHero(list, cov);
    return;
  }
  if (type === 'artists') {
    syncLibSubToolbar(type);
    titleEl.textContent = 'Авторы';
    const map = {};
    tracks.forEach((t) => { const a = (t.artist || 'Неизвестный исполнитель').trim(); (map[a] ||= []).push(t); });
    const keys = Object.keys(map).sort((a, b) => libArtistSort === 'count' ? map[b].length - map[a].length : _cmpRu(a, b));
    body.innerHTML = keys.length
      ? `<div class="grid-3">${keys.map((k) => {
          const _covObj = map[k].find((t) => t.coverThumb || t.cover);
          const cov = _covObj ? (_covObj.coverThumb || _covObj.cover) : null;
          const mono = esc((k.trim()[0] || '?').toUpperCase());
          return `<button class="g-card center" data-open-artist="${esc(k)}">
            <div class="g-art round">${cov ? `<img src="${cov}" alt="" decoding="async" loading="lazy">` : `<span class="mono">${mono}</span>`}</div>
            <div class="g-title">${esc(k)}</div>
            <div class="g-sub">${pluralTracks(map[k].length)}</div>
          </button>`;
        }).join('')}</div>`
      : libEmptyHtml('artist', 'Пока нет исполнителей.');
    return;
  }
  if (type.startsWith('artist:')) {
    syncLibSubToolbar(type);
    const name = type.slice(7);
    titleEl.textContent = name;
    const list = tracks.filter((t) => (t.artist || 'Неизвестный исполнитель').trim() === name);
    const cov = (list.find((t) => t.cover) || {}).cover || null;
    body.innerHTML = `${buildHero(name, pluralTracks(list.length), cov, true)}<div class="track-list" id="libSubList"></div>`;
    mountTrackListProgressive($('libSubList'), list);
    bindHero(list, cov);
  }
}

function pluralTracks(n) {
  const m = Math.abs(n) % 100;
  const k = m % 10;
  if (m > 10 && m < 20) return `${n} треков`;
  if (k > 1 && k < 5) return `${n} трека`;
  if (k === 1) return `${n} трек`;
  return `${n} треков`;
}
function closeLibSub() { disconnectProgObserver(); libView = null; const s = $('libSub'); s.classList.remove('lib-push-in', 'is-dragging', 'is-settling'); s.style.removeProperty('--sub-drag-x'); s.style.removeProperty('--sub-drag-opacity'); s.style.transform = ''; s.style.transition = ''; s.style.display = 'none'; $('libMain').style.display = 'block'; updateLibZeroCounts(); }
const colorCache = new Map();
function getCoverTint(coverData, cb) {
  if (!coverData) { cb(null); return; }
  const key = coverData.slice(0, 80) + ':' + coverData.length;
  if (colorCache.has(key)) { cb(colorCache.get(key)); return; }
  const img = new Image();
  img.onload = () => {
    try {
      const cv = document.createElement('canvas');
      cv.width = 8; cv.height = 8;
      const ctx = cv.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, 8, 8);
      const d = ctx.getImageData(0, 0, 8, 8).data;
      let r = 0, g = 0, b = 0, n = 0;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i+3] < 128) continue;
        r += d[i]; g += d[i+1]; b += d[i+2]; n++;
      }
      const res = n ? { r: Math.round(r/n), g: Math.round(g/n), b: Math.round(b/n) } : null;
      colorCache.set(key, res);
      cb(res);
    } catch (e) { cb(null); }
  };
  if (/^https?:/i.test(coverData)) img.crossOrigin = 'anonymous';
  img.onerror = () => cb(null);
  img.src = coverData;
}
function applyTintBg(el, rgb, strength = 0.42) {
  if (!el) return;
  if (!rgb) { el.style.background = 'none'; return; }
  el.style.background = `linear-gradient(180deg, rgba(${rgb.r},${rgb.g},${rgb.b},${strength}) 0%, rgba(${rgb.r},${rgb.g},${rgb.b},${(strength*0.28).toFixed(2)}) 58%, transparent 100%)`;
}

function renderLibRecent() {
  const w = $('libRecentWrap');
  if (!w) return;
  if (!tracks.length) { w.innerHTML = ''; return; }
  const recent = tracks.slice(0, 6);
  w.innerHTML = `<div class="section-row" style="margin-top:20px;margin-bottom:10px"><h2>Недавно добавлено</h2></div>
    <div class="grid-3">${recent.map((t) => `
      <button class="g-card" data-play-id="${t.id}">
        <div class="g-art">${thumbArtHtml(t)}</div>
        <div class="g-title">${esc(t.title)}</div>
        <div class="g-sub">${esc(t.artist || 'Неизвестный')}</div>
      </button>`).join('')}</div>`;
}

function renderAll() { renderHome(); renderLibRecent(); renderSearch(); if (libView) openLibSub(libView); updatePlayerUI(); }
let TAB_ORDER = ['home', 'library', 'search'];
let extraTabMode = localStorage.getItem('musica_extra_tab') || 'none';
const EXTRA_TAB_META = {
  favorites: {
    label: 'Любимое',
    svg: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 20.2c-.3 0-.6-.1-.85-.3C6.8 16.5 3.6 13.5 3.6 9.8 3.6 6.8 5.9 4.5 8.7 4.5c1.6 0 2.9.8 3.3 1.9.4-1.1 1.7-1.9 3.3-1.9 2.8 0 5.1 2.3 5.1 5.3 0 3.7-3.2 6.7-7.55 10.1-.25.2-.55.3-.85.3Z"/></svg>'
  },
  playlists: {
    label: 'Плейлисты',
    svg: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="3" y="5.8" width="11" height="2.2" rx="1.1"/><rect x="3" y="10.9" width="11" height="2.2" rx="1.1"/><rect x="3" y="16" width="7" height="2.2" rx="1.1"/><path d="M16.5 6.3a1 1 0 0 1 .76-.97l3.2-.8A1 1 0 0 1 21.7 5.5v1.3a1 1 0 0 1-.76.97l-2.44.61v8.22a2.9 2.9 0 1 1-2-2.75V6.3Z"/></svg>'
  }
};
function applyExtraTab(mode) {
  extraTabMode = (mode === 'favorites' || mode === 'playlists') ? mode : 'none';
  try { localStorage.setItem('musica_extra_tab', extraTabMode); } catch (e) {}
  document.documentElement.setAttribute('data-extra-tab', extraTabMode);
  const btn = $('extraTabBtn');
  const valEl = $('extraTabVal');
  const sel = $('extraTabSelect');
  if (sel && sel.value !== extraTabMode) sel.value = extraTabMode;
  if (extraTabMode === 'none') {
    TAB_ORDER = ['home', 'library', 'search'];
    document.body.classList.remove('has-extra-tab');
    if (btn) btn.style.display = 'none';
    if (valEl) valEl.textContent = 'Нет';
    if (activeTabName === 'favorites' || activeTabName === 'playlists') {
      switchTab('library');
      return;
    }
  } else {
    const meta = EXTRA_TAB_META[extraTabMode];
    TAB_ORDER = ['home', 'library', extraTabMode, 'search'];
    document.body.classList.add('has-extra-tab');
    if (btn) {
      btn.dataset.tab = extraTabMode;
      btn.innerHTML = meta.svg + '<span>' + meta.label + '</span>';
      btn.style.display = 'flex';
    }
    if (valEl) valEl.textContent = meta.label;
  }
  const idx = Math.max(0, TAB_ORDER.indexOf(activeTabName));
  requestAnimationFrame(() => syncTabThumb(idx, 0, 0, 1));
}
let activeTabName = 'home';

function syncTabThumb(index, extraX = 0, extraY = 0, scale = 1) {
  const thumb = $('tabThumb');
  const bar = $('tabBar');
  if (!thumb || !bar) return;
  const innerW = bar.clientWidth - 8;
  const tabW = innerW / TAB_ORDER.length;
  const x = index * tabW + extraX;
  thumb.style.transform = `translate3d(${x}px, ${extraY}px, 0) scale(${scale})`;
}

const tabScrollPos = { home: 0, library: 0, search: 0 };
function switchTab(tab) {
  const nextTab = TAB_ORDER.includes(tab) ? tab : 'home';
  const isRetap = nextTab === activeTabName;
  const _scrollApp = document.querySelector('.app');
  if (isRetap) {
    tabScrollPos[nextTab] = 0;
    syncTabThumb(TAB_ORDER.indexOf(nextTab), 0, 0, 1);
    document.body.classList.remove('dock-collapsed');
    const _appEl = document.querySelector('.app');
    if (nextTab === 'library' && libView) {
      closeLibSub();
    } else if (nextTab === 'search' && (activeGenre || ($('searchInput') && $('searchInput').value.trim()))) {
      if ($('searchInput')) $('searchInput').value = '';
      closeSearchSub();
    }
    if (_appEl) _appEl.scrollTo({ top: 0, behavior: 'smooth' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
    const popBtn = document.querySelector(`#tabBar [data-tab="${nextTab}"]`);
    if (popBtn) {
      popBtn.classList.remove('tab-pop');
      void popBtn.offsetWidth;
      popBtn.classList.add('tab-pop');
    }
    return;
  }
  tabScrollPos[activeTabName] = _scrollApp ? _scrollApp.scrollTop : (window.scrollY || 0);
  activeTabName = nextTab;
  const isExtraSub = (activeTabName === 'favorites' || activeTabName === 'playlists');
  const viewKey = isExtraSub ? 'library' : activeTabName;
  document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === 'view-' + viewKey));
  if (isExtraSub && typeof openLibSub === 'function') {
    openLibSub(activeTabName);
  } else if (activeTabName === 'library' && typeof closeLibSub === 'function' && (libView === 'favorites' || libView === 'playlists')) {
    closeLibSub();
  }
  document.querySelectorAll('[data-tab]').forEach((b) => {
    b.classList.toggle('active', b.dataset.tab === activeTabName);
    b.classList.remove('hover-tab');
  });
  const idx = TAB_ORDER.indexOf(activeTabName);
  syncTabThumb(idx, 0, 0, 1);
  const popBtn = document.querySelector(`#tabBar [data-tab="${activeTabName}"]`);
  if (popBtn) {
    popBtn.classList.remove('tab-pop');
    void popBtn.offsetWidth;
    popBtn.classList.add('tab-pop');
  }
  window.__dockUserExpanded = false;
  document.body.classList.remove('dock-collapsed');
  document.body.classList.toggle('tab-is-search', activeTabName === 'search');
  if (window.syncDockCollapsedState) window.syncDockCollapsedState();
  const expandBtn = $('dockExpandBtn');
  if (expandBtn) {
    const activeSvg = document.querySelector(`#tabBar [data-tab="${activeTabName}"] svg`);
    if (activeSvg) expandBtn.innerHTML = activeSvg.outerHTML;
  }
  const savedY = tabScrollPos[activeTabName] || 0;
  requestAnimationFrame(() => {
    if (_scrollApp) _scrollApp.scrollTop = savedY;
    window.scrollTo({ top: savedY, behavior: 'auto' });
  });
}

(function initDockCollapse() {
  const expandBtn = $('dockExpandBtn');
  const searchBtn = $('dockSearchBtn');
  let dockCollapsedByScroll = false;

  const syncExpandIcon = () => {
    if (!expandBtn) return;
    const activeTab = document.querySelector('#tabBar [data-tab].active') || document.querySelector('#tabBar [data-tab="home"]');
    const activeSvg = activeTab && activeTab.querySelector('svg');
    if (activeSvg) expandBtn.innerHTML = activeSvg.outerHTML;
  };
  syncExpandIcon();

  if (expandBtn) {
    expandBtn.addEventListener('click', () => {
      dockCollapsedByScroll = false;
      window.__dockUserExpanded = true;
      document.body.classList.remove('dock-collapsed');
    });
  }
  if (searchBtn) {
    searchBtn.addEventListener('click', () => {
      dockCollapsedByScroll = false;
      window.__dockUserExpanded = false;
      switchTab('search');
    });
  }

  window.syncDockCollapsedState = () => {
    const mini = $('miniPlayer');
    const hasTrack = !!currentTrackId && mini && mini.classList.contains('visible');
    const modalOpen = ($('playerSheet') && $('playerSheet').classList.contains('open')) || document.body.classList.contains('sheet-open');
    syncExpandIcon();
    if (!hasTrack || modalOpen) {
      dockCollapsedByScroll = false;
      document.body.classList.remove('dock-collapsed');
      return;
    }
    if (dockCollapsedByScroll && !window.__dockUserExpanded) {
      document.body.classList.add('dock-collapsed');
    } else {
      document.body.classList.remove('dock-collapsed');
    }
  };

  let lastY = 0;
  let lastTarget = null;
  let ticking = false;

  const getScrollElY = (t) => {
    if (!t || t === document || t === window) return window.scrollY || document.documentElement.scrollTop || 0;
    return t.scrollTop || 0;
  };

  document.addEventListener('scroll', (ev) => {
    const target = ev.target;
    if (target && target.closest && target.closest('.modal-sheet, .player-sheet, .hs-track-rail, .hs-modes, .h-scroll, .lib-pills, .ios-artist-strip')) {
      return;
    }
    const y = getScrollElY(target);
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      const mini = $('miniPlayer');
      const hasTrack = !!currentTrackId && mini && mini.classList.contains('visible');
      const modalOpen = ($('playerSheet') && $('playerSheet').classList.contains('open')) || document.body.classList.contains('sheet-open');
      if (!hasTrack || modalOpen) {
        dockCollapsedByScroll = false;
        document.body.classList.remove('dock-collapsed');
        lastY = y;
        lastTarget = target;
        return;
      }
      if (target !== lastTarget) {
        lastTarget = target;
        lastY = y;
      }
      const delta = y - lastY;
      if (y <= 28) {
        dockCollapsedByScroll = false;
        window.__dockUserExpanded = false;
        document.body.classList.remove('dock-collapsed');
      } else if (delta > 6 && y > 36) {
        dockCollapsedByScroll = true;
        window.__dockUserExpanded = false;
        document.body.classList.add('dock-collapsed');
      } else if (delta < -6) {
        dockCollapsedByScroll = false;
        document.body.classList.remove('dock-collapsed');
      }
      lastY = y;
    });
  }, { passive: true, capture: true });

  // Always start expanded at rest
  document.body.classList.remove('dock-collapsed');
})();

(function initTabBarSwipe() {
  const bar = $('tabBar');
  const thumb = $('tabThumb');
  if (!bar || !thumb) return;

  let dragging = false;
  let pointerId = null;
  let startX = 0;
  let startY = 0;
  let currentIdx = 0;
  let lastPreviewIdx = 0;
  let moved = false;

  const getTabMetrics = () => {
    const rect = bar.getBoundingClientRect();
    const innerW = rect.width - 10;
    const tabW = innerW / TAB_ORDER.length;
    return { rect, innerW, tabW };
  };

  const rubber = (val, limit) => {
    if (val < 0) return -Math.pow(-val, 0.72) * 0.45;
    if (val > limit) return limit + Math.pow(val - limit, 0.72) * 0.45;
    return val;
  };

  bar.addEventListener('pointerdown', (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    dragging = true;
    moved = false;
    pointerId = e.pointerId;
    startX = e.clientX;
    startY = e.clientY;
    currentIdx = TAB_ORDER.indexOf(activeTabName);
    lastPreviewIdx = currentIdx;
    bar.classList.add('dragging');
    document.querySelectorAll('#tabBar [data-tab]').forEach((b) => {
      b.classList.toggle('hover-tab', b.dataset.tab === TAB_ORDER[currentIdx]);
    });
    const { tabW } = getTabMetrics();
    thumb.style.transform = `translate3d(${currentIdx * tabW}px, 0px, 0) scale(1.0, 1.0)`;
    try { bar.setPointerCapture(pointerId); } catch (_) {}
  });

  bar.addEventListener('pointermove', (e) => {
    if (!dragging || e.pointerId !== pointerId) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    if (Math.abs(dx) > 5 || Math.abs(dy) > 5) moved = true;

    const { rect, innerW, tabW } = getTabMetrics();
    const maxOffset = innerW - tabW;

    // Follow finger 1:1 from either the thumb start or current pointer position
    const rawX = e.clientX - rect.left - 5 - tabW / 2;
    const clampedX = rubber(rawX, maxOffset);
    const rubberY = Math.max(-1.5, Math.min(1.5, dy * 0.05));
    thumb.style.transform = `translate3d(${clampedX}px, ${rubberY}px, 0) scale(1.0, 1.0)`;

    const hoveredIdx = Math.max(0, Math.min(TAB_ORDER.length - 1, Math.round(clampedX / tabW)));
    if (hoveredIdx !== lastPreviewIdx) {
      lastPreviewIdx = hoveredIdx;
      const previewTab = TAB_ORDER[hoveredIdx];
      document.querySelectorAll('#tabBar [data-tab]').forEach((b) => {
        b.classList.toggle('hover-tab', b.dataset.tab === previewTab);
      });
      if (navigator.vibrate) try { navigator.vibrate(6); } catch (_) {}
    }
  });

  const endDrag = (e) => {
    if (!dragging || (pointerId !== null && e.pointerId !== pointerId)) return;
    dragging = false;
    bar.classList.remove('dragging');
    document.querySelectorAll('#tabBar [data-tab]').forEach((b) => b.classList.remove('hover-tab'));
    try { bar.releasePointerCapture(pointerId); } catch (_) {}
    pointerId = null;

    if (moved) {
      const targetTab = TAB_ORDER[lastPreviewIdx];
      switchTab(targetTab);
    } else {
      const btn = document.elementFromPoint(e.clientX, e.clientY)?.closest('#tabBar [data-tab]');
      if (btn && btn.dataset.tab) {
        switchTab(btn.dataset.tab);
      } else {
        syncTabThumb(TAB_ORDER.indexOf(activeTabName));
      }
    }
  };

  bar.addEventListener('pointerup', endDrag);
  bar.addEventListener('pointercancel', endDrag);
  bar.addEventListener('lostpointercapture', endDrag);
  window.addEventListener('resize', () => syncTabThumb(TAB_ORDER.indexOf(activeTabName)));
  requestAnimationFrame(() => syncTabThumb(TAB_ORDER.indexOf(activeTabName)));
})();

/* Playback & MediaSession */
function dataUrlToBlob(dataUrl) {
  const parts = dataUrl.split(',');
  const mime = (parts[0].match(/:(.*?);/) || [, 'image/jpeg'])[1];
  const bin = atob(parts[1]);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: mime });
}

function syncPlayingHighlights() {
  document.querySelectorAll('.track-row').forEach((row) => {
    const btn = row.querySelector('[data-play-id]');
    if (!btn) return;
    const isP = Number(btn.dataset.playId) === currentTrackId;
    if (row.classList.contains('playing') !== isP) row.classList.toggle('playing', isP);
    const shouldPause = isP && audio.paused;
    if (row.classList.contains('paused-eq') !== shouldPause) row.classList.toggle('paused-eq', shouldPause);
  });
}

/* v9.2 Targeted DOM patch helpers — avoid rebuilding innerHTML across all tabs */
function patchFavoriteUI(t) {
  if (!t) return;
  const fav = !!t.favorite;
  const favCount = tracks.filter((x) => x.favorite).length;
  const cntEl = $('cntFavorites');
  if (cntEl) cntEl.textContent = favCount;

  // Patch smart card count on Search if rendered
  const favCardCount = document.querySelector('.search-card[data-genre="smart:fav"] .search-card-count');
  if (favCardCount) favCardCount.textContent = favCount;

  // Patch only matching .track-row items
  document.querySelectorAll(`.track-row [data-play-id="${t.id}"]`).forEach((btn) => {
    const meta = btn.querySelector('.track-meta');
    if (!meta) return;
    let dot = meta.querySelector('.fav-dot');
    if (fav && !dot) {
      dot = document.createElement('span');
      dot.className = 'fav-dot';
      dot.textContent = '♥';
      meta.insertBefore(dot, meta.firstChild);
    } else if (!fav && dot) {
      dot.remove();
    }
  });

  // Patch player heart if current track
  if (t.id === currentTrackId && $('playerFav')) {
    $('playerFav').innerHTML = fav ? ICON_HEART_FILL : ICON_HEART_OUT;
    $('playerFav').classList.toggle('is-fav', fav);
  }

  // If currently viewing Favorites sub-page, remove unliked row smoothly without full rebuild
  if (libView === 'favorites' && !fav) {
    const subList = $('libSubList');
    if (subList) {
      subList.querySelectorAll(`.track-row [data-play-id="${t.id}"]`).forEach((btn) => {
        const row = btn.closest('.track-row');
        if (row) row.remove();
      });
      if (!subList.querySelector('.track-row')) openLibSub('favorites');
    }
  }
}

function patchTrackRowMeta(t) {
  if (!t) return;
  const metaParts = [t.artist || 'Неизвестный исполнитель'];
  if (t.album) metaParts.push(t.album);
  const metaText = metaParts.join(' · ');
  document.querySelectorAll(`.track-row [data-play-id="${t.id}"]`).forEach((btn) => {
    const titleEl = btn.querySelector('.track-title');
    if (titleEl) titleEl.textContent = t.title;
    const metaEl = btn.querySelector('.track-meta');
    if (metaEl) {
      const span = metaEl.querySelector('span:last-child');
      if (span) span.textContent = metaText;
    }
    const row = btn.closest('.track-row');
    const art = row && row.querySelector('.track-art');
    if (art) {
      const overlay = art.querySelector('.eq-overlay');
      art.innerHTML = thumbArtHtml(t);
      if (overlay) art.appendChild(overlay);
    }
  });
}

function updatePlayerUI() {
  const t = getTrack(currentTrackId);
  const playing = !audio.paused && !!t;
  $('miniPlayer').classList.toggle('visible', !!t);
  $('playerSheet').classList.toggle('playing', playing);
  $('playerSheet').classList.toggle('has-cover', !!(t && t.cover));
  $('playerBgBlur').style.backgroundImage = t && t.cover ? `url("${t.cover}")` : 'none';
  applyTintBg($('playerTint'), null);
  if (t && t.cover) {
    getCoverTint(t.cover, () => {});
  }
  $('miniPlay').innerHTML = playing ? ICON_PAUSE : ICON_PLAY;
  $('playPauseBtn').innerHTML = playing ? ICON_PAUSE : ICON_PLAY;
  if ($('menuSpeedVal')) $('menuSpeedVal').textContent = playbackSpeed + '×';
  if ($('playerEqBtn')) $('playerEqBtn').classList.toggle('active', currentEqPreset !== 'flat');
  $('lyricsBtn').classList.toggle('active', !!(t && t.lyrics));
  syncPlayingHighlights();

  if (t) {
    const trackKey = `${t.id}:${t.cover ? t.cover.length : 0}:${t.coverThumb ? t.coverThumb.length : 0}`;
    if (trackKey !== lastRenderedPlayerTrackKey) {
      lastRenderedPlayerTrackKey = trackKey;
      $('miniArt').innerHTML = thumbArtHtml(t);
      $('bigArt').innerHTML = artHtml(t);
    }
    $('miniTitle').textContent = t.title;
    $('miniArtist').textContent = t.artist || 'Неизвестный исполнитель';
    $('playerTitle').textContent = t.title;
    $('playerArtist').textContent = t.artist || 'Неизвестный исполнитель';
    $('playerFav').innerHTML = t.favorite ? ICON_HEART_FILL : ICON_HEART_OUT;
    $('playerFav').classList.toggle('is-fav', !!t.favorite);
  } else {
    lastRenderedPlayerTrackKey = '';
  }
}

function updateMediaSession(t) {
  if (!('mediaSession' in navigator) || !t) return;
  try {
    if (coverObjectUrl) { URL.revokeObjectURL(coverObjectUrl); coverObjectUrl = null; }
    let artSrc, artType = 'image/png';
    if (t.cover && t.cover.startsWith('data:')) {
      coverObjectUrl = URL.createObjectURL(dataUrlToBlob(t.cover));
      artSrc = coverObjectUrl;
      artType = t.cover.startsWith('data:image/png') ? 'image/png' : 'image/jpeg';
    } else if (t.cover) { artSrc = t.cover; artType = 'image/jpeg'; }
    else artSrc = new URL('icon-512.png', location.href).href;

    navigator.mediaSession.metadata = new MediaMetadata({
      title: t.title || 'Без названия',
      artist: t.artist || 'Неизвестный исполнитель',
      album: t.album || 'Музыка',
      artwork: [
        { src: artSrc, sizes: '512x512', type: artType },
        { src: artSrc, sizes: '192x192', type: artType }
      ]
    });
    navigator.mediaSession.setActionHandler('play', () => { try { if (audio.paused) togglePlay(); syncPositionState(); } catch (e) {} });
    navigator.mediaSession.setActionHandler('pause', () => { if (!audio.paused) togglePlay(); });
    navigator.mediaSession.setActionHandler('previoustrack', () => playPrev());
    navigator.mediaSession.setActionHandler('nexttrack', () => playNext());
    navigator.mediaSession.setActionHandler('seekto', (d) => {
      if (d.seekTime != null && isFinite(audio.duration)) audio.currentTime = d.seekTime;
    });
    navigator.mediaSession.playbackState = audio.paused ? 'paused' : 'playing';
  } catch (e) {}
}

function syncPositionState() {
  if (!('mediaSession' in navigator) || !navigator.mediaSession.setPositionState) return;
  if (!isFinite(audio.duration) || audio.duration <= 0) return;
  try {
    navigator.mediaSession.setPositionState({
      duration: audio.duration,
      playbackRate: audio.playbackRate || 1,
      position: Math.min(audio.currentTime || 0, audio.duration)
    });
  } catch (e) {}
}

let v11FadeTimer = null;
function fadeVolumeTo(target, ms, done) {
  clearInterval(v11FadeTimer);
  const start = (typeof audio.volume === 'number' && isFinite(audio.volume)) ? audio.volume : 1;
  const steps = Math.max(1, Math.round(ms / 25));
  let i = 0;
  try {
    audio.volume = target > start ? Math.max(0.05, start) : start;
    // Detect iOS Safari read-only volume
    const testVal = audio.volume;
    if (Math.abs(testVal - start) > 0.25 && start === 1) { if (done) done(); return; }
  } catch (_) { if (done) done(); return; }
  v11FadeTimer = setInterval(() => {
    i++;
    const v = start + (target - start) * (i / steps);
    try { audio.volume = Math.max(0, Math.min(1, v)); } catch (_) { clearInterval(v11FadeTimer); if (done) done(); return; }
    if (i >= steps) {
      clearInterval(v11FadeTimer);
      v11FadeTimer = null;
      try { audio.volume = Math.max(0, Math.min(1, target)); } catch (_) {}
      if (done) done();
    }
  }, 25);
}

async function resolveTrackBlob(t, mimeOverride) {
  if (!t) return null;
  if (!mimeOverride && audioBlobCache.has(t.id)) {
    return audioBlobCache.get(t.id);
  }
  // 1. Check dedicated audio store first (fast, metadata-isolated)
  try {
    const aRec = await idbGet(STORE_AUDIO, t.id);
    if (aRec && aRec.buffer && (aRec.buffer.byteLength || aRec.buffer.length)) {
      const mime = mimeOverride || guessAudioMime(t.title, aRec.type || t.type);
      const b = new Blob([aRec.buffer], { type: mime });
      if (!mimeOverride) cacheAudioBlob(t.id, b);
      return b;
    }
  } catch (_) {}
  // 2. Fallback to inline legacy record
  let b = await trackToFreshBlob(t, mimeOverride);
  if (!b) {
    try {
      const freshRec = await idbGet(STORE_TRACKS, t.id);
      if (freshRec && hasLocalAudio(freshRec)) b = await trackToFreshBlob(freshRec, mimeOverride);
    } catch (_) {}
  }
  if (b && !mimeOverride) cacheAudioBlob(t.id, b);
  return b;
}

async function playTrack(id) {
  const t = getTrack(id);
  if (!t) return;
  if (!queue.includes(id)) queue = tracks.map((x) => x.id);
  currentTrackId = id;
  blobRetryTrackId = null;
  blobRetryStep = 0;
  if (resetSpeedOnChange) playbackSpeed = 1;

  // Prime user-gesture audio context synchronously on iOS
  try { if (eqCtx && eqCtx.state === 'suspended') eqCtx.resume().catch(() => {}); } catch (_) {}

  let src = null;
  let nextObjUrl = null;
  if (hasLocalAudio(t)) {
    if (audioBlobCache.has(t.id)) {
      nextObjUrl = URL.createObjectURL(audioBlobCache.get(t.id));
      src = nextObjUrl;
    } else {
      const freshBlob = await resolveTrackBlob(t);
      if (freshBlob) {
        nextObjUrl = URL.createObjectURL(freshBlob);
        src = nextObjUrl;
      }
    }
  }
  const isExternalStream = !nextObjUrl && !!(t.url || t.sourceUrl);
  if (isExternalStream) src = t.url || t.sourceUrl;
  if (!src) { toast('Аудиофайл недоступен'); return; }
  if (isExternalStream && eqCtx) {
    toast('Эквалайзер активен: внешний поток без CORS может звучать тихо');
  }

  // Swap URL safely BEFORE revoking the previous objectUrl
  const prevUrl = objectUrl;
  objectUrl = nextObjUrl;
  audio.src = src;
  audio.load();
  if (prevUrl && prevUrl !== nextObjUrl) {
    setTimeout(() => { try { URL.revokeObjectURL(prevUrl); } catch (_) {} }, 120);
  }

  const resumeAt = getSavedResumePos(id);
  if (resumeAt > 5) {
    audio.addEventListener('loadedmetadata', () => {
      if (currentTrackId === id && isFinite(audio.duration) && audio.duration >= 300 && resumeAt < audio.duration - 12) {
        try { audio.currentTime = resumeAt; toast(`Продолжаю с ${fmtTime(resumeAt)}`); } catch (_) {}
      }
    }, { once: true });
  }

  audio.playbackRate = playbackSpeed;
  t.lastPlayed = Date.now();
  t.playCount = (t.playCount || 0) + 1;
  // Lightweight metadata-only write (never rewrites audio ArrayBuffer!)
  idbPut(STORE_TRACKS, t).catch(() => {});

  parsedLyrics = parseLyrics(t.lyrics || '');
  lastActiveLyricIdx = -1;
  lastMiniScale = -1;
  lastSeekVal = -1;
  lastSeekPct = '';
  updatePlayerUI();
  updateMediaSession(t);

  try {
    try { audio.volume = 1; } catch (_) {}
    await audio.play();
  } catch (err) {
    if (err && err.name !== 'AbortError') toast('Нажмите ▶ для запуска');
  }
  syncPlayingHighlights();
}

function togglePlay() {
  if (!currentTrackId) {
    if (tracks.length) playTrack(tracks[0].id);
    else toast('Сначала добавьте музыку');
    return;
  }
  try { if (eqCtx && eqCtx.state === 'suspended') eqCtx.resume().catch(() => {}); } catch (_) {}
  if (audio.paused) {
    try { audio.volume = 0.08; } catch (_) {}
    audio.play().then(() => {
      fadeVolumeTo(1, 180);
    }).catch(() => {
      try { audio.volume = 1; } catch (_) {}
      toast('Не удалось воспроизвести');
    });
  } else {
    fadeVolumeTo(0, 150, () => {
      audio.pause();
      try { audio.volume = 1; } catch (_) {}
    });
  }
}

function playNext() {
  if (!tracks.length) return;
  const list = queue.length ? queue : tracks.map((t) => t.id);
  if (!list.length) return;
  if (shuffleOn && list.length > 1) {
    const others = list.filter((id) => id !== currentTrackId);
    playTrack(others[Math.floor(Math.random() * others.length)]);
    return;
  }
  const idx = list.indexOf(currentTrackId);
  playTrack(list[(idx + 1) % list.length]);
}

function playPrev() {
  if (!tracks.length) return;
  if (audio.currentTime > 3) { audio.currentTime = 0; return; }
  const list = queue.length ? queue : tracks.map((t) => t.id);
  if (!list.length) return;
  const idx = list.indexOf(currentTrackId);
  playTrack(list[(idx - 1 + list.length) % list.length]);
}

function cycleSpeed() {
  playbackSpeed = SPEEDS[(SPEEDS.indexOf(playbackSpeed) + 1) % SPEEDS.length];
  audio.playbackRate = playbackSpeed;
  updatePlayerUI();
  toast('Скорость: ' + playbackSpeed + '×');
}

/* Sleep timer */
function setSleepTimer(val) {
  clearInterval(sleepTimerId);
  sleepTimerId = null;
  sleepEndTime = null;
  sleepEndTrack = false;
  if (val === 'track') {
    sleepEndTrack = true;
    toast('Выключится в конце трека');
  } else if (Number(val) > 0) {
    sleepEndTime = Date.now() + Number(val) * 60000;
    sleepTimerId = setInterval(() => {
      if (Date.now() >= sleepEndTime) {
        audio.pause();
        setSleepTimer(0);
        toast('Таймер сна: пауза');
      } else updateSleepUI();
    }, 5000);
    toast(`Таймер сна: ${val} мин`);
  } else {
    toast('Таймер сна выключен');
  }
  updateSleepUI();
}
function updateSleepUI() {
  let label = 'Сон', sLabel = 'Выкл';
  if (sleepEndTrack) { label = 'До конца'; sLabel = 'В конце трека'; }
  else if (sleepEndTime) {
    const min = Math.max(1, Math.ceil((sleepEndTime - Date.now()) / 60000));
    label = `${min} мин`;
    sLabel = `${min} мин`;
  }
  if ($('menuSleepVal')) $('menuSleepVal').textContent = (sleepEndTrack || sleepEndTime) ? label : 'Выкл';
}

/* Lyrics parser (.lrc or plain) */
function parseLyrics(text) {
  if (!text || !text.trim()) return [];
  const lines = text.split(/\r?\n/);
  const result = [];
  const re = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/;
  for (const raw of lines) {
    const m = raw.match(re);
    if (m) {
      const sec = Number(m[1]) * 60 + Number(m[2]) + (m[3] ? Number('0.' + m[3]) : 0);
      const txt = raw.replace(/\[\d{1,2}:\d{2}(?:\.\d{1,3})?\]/g, '').trim();
      if (txt) result.push({ time: sec, text: txt });
    } else if (raw.trim()) {
      result.push({ time: null, text: raw.trim() });
    }
  }
  return result;
}

function renderLyricsSheet() {
  const t = getTrack(currentTrackId);
  const body = $('lyricsBody');
  const toolbar = document.querySelector('#lyricsSheet .lyrics-toolbar');
  if (!t || !t.lyrics || !t.lyrics.trim()) {
    if (toolbar) toolbar.style.display = 'none';
    body.innerHTML = `<div class="lyrics-empty-card"><div class="lyrics-empty-text">Для этого трека пока нет текста</div><button class="lyrics-empty-btn" id="addLyricsNowBtn">Добавить текст или .lrc</button></div>`;
    const btn = $('addLyricsNowBtn');
    if (btn && t) btn.onclick = () => openEditModal(t.id);
    return;
  }
  if (toolbar) toolbar.style.display = '';
  parsedLyrics = parseLyrics(t.lyrics);
  lastActiveLyricIdx = -1;
  body.innerHTML = parsedLyrics.map((l, i) => `<button class="lyric-line" data-lyric-idx="${i}" data-lyric-time="${l.time ?? ''}">${esc(l.text)}</button>`).join('');
  highlightActiveLyric();
}
function highlightActiveLyric() {
  if (!$('lyricsSheet').classList.contains('open') || !parsedLyrics.some((l) => l.time != null)) return;
  const cur = audio.currentTime;
  let active = -1;
  for (let i = 0; i < parsedLyrics.length; i++) {
    if (parsedLyrics[i].time != null && parsedLyrics[i].time <= cur + 0.15) active = i;
  }
  if (active === lastActiveLyricIdx) return;
  const prevEl = lastActiveLyricIdx >= 0 ? document.querySelector(`.lyric-line[data-lyric-idx="${lastActiveLyricIdx}"]`) : null;
  if (prevEl) prevEl.classList.remove('active');
  lastActiveLyricIdx = active;
  if (active >= 0) {
    const nextEl = document.querySelector(`.lyric-line[data-lyric-idx="${active}"]`);
    if (nextEl) {
      nextEl.classList.add('active');
      nextEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }
}

/* Modals — single state source (zero MutationObserver race) */
function syncSheetState() {
  const modalOpen = !!document.querySelector('.modal-sheet.open');
  const playerOpen = $('playerSheet').classList.contains('open');
  document.body.classList.toggle('sheet-open', modalOpen || playerOpen);
  document.body.classList.toggle('has-modal-open', modalOpen);
  $('backdrop').classList.toggle('open', modalOpen);
}
let _openModalRaf = 0;
function openModal(id) {
  if (_openModalRaf) { cancelAnimationFrame(_openModalRaf); _openModalRaf = 0; }
  document.querySelectorAll('.modal-sheet').forEach((m) => m.classList.remove('open'));
  const el = $(id);
  if (!el) return;
  el.scrollTop = 0;
  const sb = el.querySelector('.sheet-body'); if (sb) sb.scrollTop = 0;
  syncSheetState();
  _openModalRaf = requestAnimationFrame(() => {
    _openModalRaf = requestAnimationFrame(() => {
      _openModalRaf = 0;
      el.classList.add('open');
      syncSheetState();
    });
  });
}
function closeModal(id) {
  if (_openModalRaf) { cancelAnimationFrame(_openModalRaf); _openModalRaf = 0; }
  const el = $(id);
  if (el) el.classList.remove('open');
  syncSheetState();
}
function closeAllModals() {
  if (_openModalRaf) { cancelAnimationFrame(_openModalRaf); _openModalRaf = 0; }
  document.querySelectorAll('.modal-sheet').forEach((m) => m.classList.remove('open'));
  syncSheetState();
}

/* Images helper */
function drawResizedDataUrl(img, maxSize, quality) {
  const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  cv.getContext('2d').drawImage(img, 0, 0, w, h);
  return cv.toDataURL('image/jpeg', quality);
}

function makeCoverPair(fileOrBlob) {
  return new Promise((res, rej) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        res({
          cover: drawResizedDataUrl(img, 480, 0.84),
          coverThumb: drawResizedDataUrl(img, 128, 0.78)
        });
      };
      img.onerror = rej;
      img.src = reader.result;
    };
    reader.onerror = rej;
    reader.readAsDataURL(fileOrBlob);
  });
}

function makeThumbFromDataUrl(dataUrl) {
  return new Promise((res) => {
    if (!dataUrl || typeof dataUrl !== 'string') return res(null);
    const img = new Image();
    img.onload = () => {
      try { res(drawResizedDataUrl(img, 128, 0.78)); } catch (_) { res(null); }
    };
    img.onerror = () => res(null);
    img.src = dataUrl;
  });
}

/* Lazy non-blocking backfill for pre-v9.2 tracks in IndexedDB */
let backfillRunning = false;
async function backfillCoverThumbs() {
  if (backfillRunning) return;
  backfillRunning = true;
  try {
    for (const t of tracks) {
      if (t.cover && !t.coverThumb) {
        const thumb = await makeThumbFromDataUrl(t.cover);
        if (thumb) {
          t.coverThumb = thumb;
          try { await idbPut(STORE_TRACKS, t); } catch (_) {}
        }
        await new Promise((r) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(r, { timeout: 250 }) : setTimeout(r, 80)));
      }
    }
  } finally {
    backfillRunning = false;
  }
}

/* Import files with ID3v2 + codec check */
function showUrlStatus(msg, kind = '') {
  const el = $('urlStatus');
  el.textContent = msg;
  el.className = 'status-box show ' + kind;
}

async function importFiles(fileList) {
  let added = 0, warnCodec = 0;
  for (const f of fileList) {
    if (!f.type.startsWith('audio/') && !/\.(mp3|m4a|aac|wav|flac|ogg|opus|wma)$/i.test(f.name)) continue;
    if (f.type && audio.canPlayType && audio.canPlayType(f.type) === '' && /\.(ogg|wma)$/i.test(f.name)) warnCodec++;

    let clean = f.name.replace(/\.[^.]+$/, '').replace(/_/g, ' ').replace(/\s*\((?:mp3\.pm|zaycev\.net|drivemusic|hitmo|muzmo)[^)]*\)\s*/gi, ' ').replace(/\s+/g, ' ').trim();
    let title = clean;
    let artist = 'Локальный файл';
    if (clean.includes(' - ')) {
      const parts = clean.split(' - ');
      artist = parts[0].trim() || artist;
      title = parts.slice(1).join(' - ').trim() || clean;
    }

    const tags = /\.(m4a|mp4)$/i.test(f.name) ? await readM4ATags(f) : await readID3(f);
    let cover = null, coverThumb = null;
    if (tags.coverBlob) {
      try {
        const pair = await makeCoverPair(tags.coverBlob);
        cover = pair.cover;
        coverThumb = pair.coverThumb;
      } catch (e) {}
    }

    const mime = guessAudioMime(f.name, f.type);
    const finalTitle = tags.title || title;
    const isDup = tracks.some((tr) => tr.size === f.size && tr.title === finalTitle);
    if (isDup) continue;
    let rawBuffer = null;
    let finalSize = f.size || 0;
    try {
      rawBuffer = await f.arrayBuffer();
      finalSize = rawBuffer.byteLength || f.size || 0;
    } catch (e) {}
    if (autoCompress && finalSize > 6 * 1024 * 1024) {
      const srcForComp = rawBuffer ? new Blob([rawBuffer], { type: mime }) : f;
      const comp = await compressAudioBlob(srcForComp, compressBitrate, finalTitle);
      if (comp && comp.size < finalSize) {
        try {
          rawBuffer = await comp.arrayBuffer();
          finalSize = rawBuffer.byteLength;
        } catch (e) {}
      }
    }
    await idbAdd(STORE_TRACKS, {
      title: finalTitle,
      artist: tags.artist || artist,
      album: tags.album || '',
      genre: tags.genre || '',
      lyrics: '',
      cover,
      coverThumb,
      buffer: rawBuffer,
      blob: rawBuffer ? null : f,
      type: mime,
      size: finalSize,
      favorite: false,
      playCount: 0,
      added: Date.now(),
      lastPlayed: 0
    });
    added++;
  }
  await reloadData();
  if (added > 0) {
    toast(warnCodec ? `Добавлено: ${added} (часть форматов может не играть в Safari)` : (added === 1 ? 'Трек сохранён с тегами' : `Сохранено треков: ${added}`));
    closeAllModals();
  } else toast('Подходящие аудиофайлы не найдены');
}

async function addByUrl() {
  const url = ($('urlInput').value || '').trim();
  if (!/^https?:\/\//i.test(url)) { showUrlStatus('Введите корректную ссылку https:// или http://', 'err'); return; }
  if (/youtube\.com|youtu\.be|spotify\.com|music\.apple\.com/i.test(url)) {
    showUrlStatus('Ссылки на YouTube, Spotify и Apple Music не содержат открытый аудиофайл. Импортируйте файл через «Файлы».', 'err');
    return;
  }
  const saveOffline = $('urlSaveOfflineToggle').checked;
  if (!saveOffline) {
    const rawName = decodeURIComponent(url.split('/').pop().split('?')[0] || 'Трек');
    const title = rawName.replace(/\.[^.]+$/, '').replace(/_/g, ' ').trim() || 'Аудио по ссылке';
    await idbAdd(STORE_TRACKS, {
      title, artist: 'Онлайн-поток', album: '', genre: '', lyrics: '', cover: null,
      blob: null, url, sourceUrl: url, type: 'audio/mpeg', size: 0,
      favorite: false, playCount: 0, added: Date.now(), lastPlayed: 0
    });
    $('urlInput').value = '';
    showUrlStatus('Добавлено в онлайн-режиме (0 МБ на iPhone).', 'ok');
    await reloadData();
    return;
  }
  showUrlStatus('Скачиваю аудиофайл…');
  try {
    const res = await fetch(url, { mode: 'cors' });
    if (!res.ok) { showUrlStatus(`Ошибка HTTP ${res.status}. Проверьте доступность ссылки.`, 'err'); return; }
    const ctype = (res.headers.get('content-type') || '').toLowerCase();
    const isAudioExt = /\.(mp3|m4a|aac|wav|ogg|flac|opus)(\?|$)/i.test(url);
    if (!ctype.startsWith('audio/') && !ctype.includes('octet-stream') && !isAudioExt) {
      showUrlStatus(`Ссылка ведёт не на аудиофайл (тип: ${ctype || 'неизвестно'}).`, 'err');
      return;
    }
    const blob = await res.blob();
    const urlAb = await blob.arrayBuffer().catch(() => null);
    const rawName = decodeURIComponent(url.split('/').pop().split('?')[0] || 'Трек');
    const fallbackTitle = rawName.replace(/\.[^.]+$/, '').replace(/_/g, ' ').trim() || 'Аудио по ссылке';
    let parsedMeta = {};
    try {
      if (typeof readID3 === 'function') {
        const fakeFile = new File([blob], rawName, { type: guessAudioMime(rawName, blob.type || ctype) });
        parsedMeta = (await readID3(fakeFile)) || {};
      }
    } catch (_) {}
    await idbAdd(STORE_TRACKS, {
      title: parsedMeta.title || fallbackTitle,
      artist: parsedMeta.artist || 'Добавлено по ссылке',
      album: parsedMeta.album || '',
      genre: parsedMeta.genre || '',
      lyrics: parsedMeta.lyrics || '',
      cover: parsedMeta.cover || null,
      buffer: urlAb, blob: urlAb ? null : blob, type: guessAudioMime(rawName, blob.type || ctype), size: (urlAb ? urlAb.byteLength : blob.size) || 0, sourceUrl: url,
      favorite: false, playCount: 0, added: Date.now(), lastPlayed: 0
    });
    $('urlInput').value = '';
    showUrlStatus('Файл сохранён на устройство для офлайн-прослушивания!', 'ok');
    await reloadData();
    toast('Сохранено офлайн');
  } catch (err) {
    const rawName = decodeURIComponent(url.split('/').pop().split('?')[0] || 'Трек');
    const title = rawName.replace(/\.[^.]+$/, '').replace(/_/g, ' ').trim() || 'Аудио по ссылке';
    await idbAdd(STORE_TRACKS, {
      title, artist: 'Онлайн-поток', album: '', genre: '', lyrics: '', cover: null,
      blob: null, url, sourceUrl: url, type: 'audio/mpeg', size: 0,
      favorite: false, playCount: 0, added: Date.now(), lastPlayed: 0
    });
    $('urlInput').value = '';
    const st = $('urlStatus');
    if (st) {
      st.className = 'status-note ok';
      st.style.display = 'block';
      st.innerHTML = `Сервер закрыл скачивание (CORS), поэтому трек добавлен онлайн. <a href="${esc(url)}" target="_blank" rel="noopener" style="color:var(--accent);font-weight:600;text-decoration:none">Открыть в Safari →</a>`;
    }
    await reloadData();
    toast('Добавлен как онлайн-поток');
  }
}

/* Backup Export / Import (metadata, playlists, covers, lyrics) */

function syncBackupReminderUI() {
  const lastTs = Number(localStorage.getItem('musica_last_backup_ts') || 0);
  const snoozeUntil = Number(localStorage.getItem('musica_backup_snooze_until') || 0);
  const valEl = $('backupLastVal');
  if (valEl) {
    if (lastTs > 0) {
      try {
        const d = new Date(lastTs);
        valEl.textContent = d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
      } catch (e) { valEl.textContent = 'JSON'; }
    } else {
      valEl.textContent = 'JSON';
    }
  }
  const card = $('backupReminderCard');
  if (!card) return;
  const due = tracks.length >= 5 && (lastTs === 0 || (Date.now() - lastTs) > 14 * 86400 * 1000) && Date.now() > snoozeUntil;
  card.style.display = due ? 'flex' : 'none';
}
/* v9.2 Full compressed backup (audio + covers + metadata + playlists) */
function bytesToBase64(uint8) {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < uint8.length; i += chunk) {
    bin += String.fromCharCode.apply(null, uint8.subarray(i, i + chunk));
  }
  return btoa(bin);
}
function base64ToArrayBuffer(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}
async function gzipBlobIfSupported(jsonStr) {
  const raw = new Blob([jsonStr], { type: 'application/json' });
  if (typeof CompressionStream === 'function') {
    try {
      const stream = raw.stream().pipeThrough(new CompressionStream('gzip'));
      const gzBlob = await new Response(stream).blob();
      return { blob: gzBlob, ext: 'musica.gz' };
    } catch (_) {}
  }
  return { blob: raw, ext: 'json' };
}
async function readBackupFileText(file) {
  const buf = new Uint8Array(await file.arrayBuffer());
  const isGzip = buf.length >= 2 && buf[0] === 0x1f && buf[1] === 0x8b;
  if (isGzip) {
    if (typeof DecompressionStream !== 'function') {
      throw new Error('Браузер не поддерживает распаковку .gz');
    }
    const stream = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'));
    return await new Response(stream).text();
  }
  return new TextDecoder('utf-8').decode(buf);
}

async function exportBackup() {
  const BACKUP_KBPS = 96;
  const outTracks = [];
  let audioIncluded = 0;
  let audioCompressed = 0;
  try {
    for (let i = 0; i < tracks.length; i++) {
      const meta = tracks[i];
      showCompressBanner(`Подготовка копии: ${i + 1} / ${tracks.length}…`);
      await new Promise((r) => setTimeout(r, 0));
      const { blob, buffer, data, _hasLocal, _byteSize, ...cleanMeta } = meta;
      try {
        const rec = await idbGet(STORE_TRACKS, meta.id);
        if (rec && (rec.buffer || rec.blob)) {
          let srcBlob = null;
          let mime = guessAudioMime(rec.title || meta.title, rec.type || meta.type);
          if (rec.buffer && (rec.buffer.byteLength || rec.buffer.length)) {
            srcBlob = new Blob([rec.buffer], { type: mime });
          } else if (rec.blob) {
            srcBlob = rec.blob;
          }
          if (srcBlob && srcBlob.size > 0) {
            let finalBlob = srcBlob;
            // Re-encode heavy tracks down to 96 kbps MP3 when encoder is available
            if (srcBlob.size > 1.2 * 1024 * 1024 && typeof loadLameJs === 'function') {
              try {
                const comp = await compressAudioBlob(srcBlob, BACKUP_KBPS, meta.title || '');
                if (comp && comp.size > 0 && comp.size < srcBlob.size) {
                  finalBlob = comp;
                  mime = 'audio/mpeg';
                  audioCompressed++;
                }
              } catch (_) {}
            }
            const ab = await finalBlob.arrayBuffer();
            cleanMeta.audioBase64 = bytesToBase64(new Uint8Array(ab));
            cleanMeta.audioType = mime;
            cleanMeta.size = ab.byteLength;
            audioIncluded++;
          }
        }
      } catch (_) {}
      outTracks.push(cleanMeta);
    }

    showCompressBanner('Упаковываю архив (gzip)…');
    await new Promise((r) => setTimeout(r, 0));
    const payload = {
      version: '9.2-full',
      exportedAt: new Date().toISOString(),
      tracks: outTracks,
      playlists
    };
    const { blob, ext } = await gzipBlobIfSupported(JSON.stringify(payload));
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `musica-backup-${new Date().toISOString().slice(0, 10)}.${ext}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    try { localStorage.setItem('musica_last_backup_ts', String(Date.now())); localStorage.removeItem('musica_backup_snooze_until'); } catch (e) {}
    syncBackupReminderUI();
    showCompressBanner('');
    toast(`Копия сохранена: ${audioIncluded} треков (${fmtBytes(blob.size)})${audioCompressed ? `, сжато ${audioCompressed}` : ''}`);
  } catch (e) {
    showCompressBanner('');
    toast('Не удалось сохранить копию');
  }
}

async function importBackup(file) {
  try {
    showCompressBanner('Читаю резервную копию…');
    const text = await readBackupFileText(file);
    const data = JSON.parse(text);
    let updated = 0;
    let added = 0;
    const idMap = new Map();

    if (Array.isArray(data.tracks)) {
      const _byTitle = new Map();
      for (const _et of tracks) {
        if (!_et.title) continue;
        let bucket = _byTitle.get(_et.title);
        if (!bucket) { bucket = []; _byTitle.set(_et.title, bucket); }
        bucket.push(_et);
      }
      for (let i = 0; i < data.tracks.length; i++) {
        const bt = data.tracks[i];
        if (i % 10 === 0 || i === data.tracks.length - 1) showCompressBanner(`Восстановление: ${i + 1} / ${data.tracks.length}…`);
        const _cand = bt.title ? (_byTitle.get(bt.title) || []) : [];
        const match = _cand.find((t) => (bt.artist && t.artist === bt.artist) || t.size === bt.size || !bt.size);
        const restoredBuffer = bt.audioBase64 ? base64ToArrayBuffer(bt.audioBase64) : null;

        if (match) {
          match.artist = bt.artist || match.artist;
          match.album = bt.album ?? match.album;
          match.genre = bt.genre ?? match.genre;
          match.lyrics = bt.lyrics ?? match.lyrics;
          match.notes = bt.notes ?? match.notes;
          match.favorite = bt.favorite ?? match.favorite;
          match.cover = bt.cover || match.cover;
          match.coverThumb = bt.coverThumb || match.coverThumb;
          match.playCount = Math.max(match.playCount || 0, bt.playCount || 0);
          if (restoredBuffer && !match._hasLocal && !match.buffer && !match.blob) {
            match.buffer = restoredBuffer;
            match.type = bt.audioType || match.type || guessAudioMime(match.title, match.type);
            match.size = restoredBuffer.byteLength;
          }
          await idbPut(STORE_TRACKS, match);
          if (bt.id != null) idMap.set(bt.id, match.id);
          updated++;
        } else if (restoredBuffer) {
          const newRec = {
            title: bt.title || 'Без названия',
            artist: bt.artist || 'Неизвестный исполнитель',
            album: bt.album || '',
            genre: bt.genre || '',
            lyrics: bt.lyrics || '',
            notes: bt.notes || '',
            cover: bt.cover || null,
            coverThumb: bt.coverThumb || null,
            buffer: restoredBuffer,
            type: bt.audioType || guessAudioMime(bt.title, bt.type),
            size: restoredBuffer.byteLength,
            favorite: !!bt.favorite,
            playCount: bt.playCount || 0,
            added: bt.added || Date.now(),
            lastPlayed: bt.lastPlayed || 0
          };
          const newId = await idbAdd(STORE_TRACKS, newRec);
          if (bt.id != null) idMap.set(bt.id, newId);
          added++;
        }
      }
    }
    if (Array.isArray(data.playlists)) {
      for (const bp of data.playlists) {
        if (!playlists.some((p) => p.name === bp.name)) {
          const mappedIds = (bp.trackIds || []).map((oid) => idMap.has(oid) ? idMap.get(oid) : oid);
          await idbAdd(STORE_PLAYLISTS, { name: bp.name, trackIds: mappedIds, created: Date.now() });
        }
      }
    }
    showCompressBanner('');
    await reloadData();
    if (added > 0) setTimeout(() => { backfillCoverThumbs(); }, 1000);
    toast(`Восстановлено: новых ${added}, обновлено ${updated}`);
  } catch (e) {
    showCompressBanner('');
    toast('Неверный файл резервной копии');
  }
}

/* Track menu & Edit */
function openTrackMenu(id, playlistId = null) {
  const t = getTrack(id);
  if (!t) return;
  menuTrackId = id;
  activeMenuPlaylistId = playlistId;
  $('menuTrackTitle').textContent = t.title;
  $('menuFavBtn').innerHTML = `<span class="menu-ico"${t.favorite ? ' style="color:#fa243c"' : ''}><svg viewBox="0 0 24 24" fill="${t.favorite ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20.5s-7-4.5-9.2-8.6C1.3 8.8 3.1 5 6.8 5c2.1 0 3.6 1.2 5.2 3 1.6-1.8 3.1-3 5.2-3 3.7 0 5.5 3.8 4 6.9-2.2 4.1-9.2 8.6-9.2 8.6z"/></svg></span><span>${t.favorite ? 'Убрать из избранного' : 'В избранное'}</span>`;
  $('menuRemoveFromPlBtn').style.display = playlistId ? 'flex' : 'none';
  $('menuCompressBtn').style.display = hasLocalAudio(t) ? 'flex' : 'none';
  $('menuCompressBtn').innerHTML = `<span class="hig-row-left"><span class="menu-ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 14 10 14 10 20"/><polyline points="20 10 14 10 14 4"/><line x1="14" y1="10" x2="21" y2="3"/><line x1="3" y1="21" x2="10" y2="14"/></svg></span><span>Сжать трек (~${compressBitrate} кбит/с)</span></span>${t.size ? `<span class="val" style="flex:none;white-space:nowrap;margin-left:auto">${fmtBytes(t.size)}</span>` : ''}`;
  const offBtn = $('menuOfflineBtn');
  if (t.url && !hasLocalAudio(t)) {
    offBtn.style.display = 'flex';
    offBtn.innerHTML = '<span class="menu-ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg></span><span>Скачать офлайн</span>';
  } else if (t.url && hasLocalAudio(t)) {
    offBtn.style.display = 'flex';
    offBtn.innerHTML = '<span class="menu-ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"/></svg></span><span>Освободить место (оставить онлайн)</span>';
  } else {
    offBtn.style.display = 'none';
  }
  const safBtn = $('menuOpenSafariBtn');
  if (safBtn) safBtn.style.display = (t.url && !hasLocalAudio(t)) ? 'flex' : 'none';
  if ($('menuSpeedVal')) $('menuSpeedVal').textContent = playbackSpeed + '×';
  if ($('menuSleepVal')) $('menuSleepVal').textContent = (sleepEndTrack || sleepEndTime) ? 'Вкл' : 'Выкл';
  openModal('trackMenuSheet');
}
function openEditModal(id) {
  const t = getTrack(id);
  if (!t) return;
  menuTrackId = id;
  editCoverData = t.cover || null;
  editCoverThumbData = t.coverThumb || null;
  $('editTitle').value = t.title || '';
  $('editArtist').value = t.artist || '';
  $('editAlbum').value = t.album || '';
  $('editGenre').value = t.genre || '';
  syncCategorySelect((t.category || '').trim());
  $('editLyrics').value = t.lyrics || '';
  if ($('editNotes')) $('editNotes').value = t.notes || '';
  $('editCoverPreview').innerHTML = editCoverData ? `<img decoding="async" src="${editCoverData}" alt="">` : ICON_NOTE;
  if ($('clearCoverBtn')) $('clearCoverBtn').style.display = editCoverData ? 'flex' : 'none';
  openModal('editSheet');
}

/* Playlists */
function promptCreatePlaylist() {
  $('createPlInput').value = '';
  openModal('createPlSheet');
  setTimeout(() => $('createPlInput').focus(), 220);
}

let pendingConfirmFn = null;
function openNativeConfirm(msg, okLabel, fn) {
  $('confirmSheetMsg').textContent = msg;
  $('confirmSheetOkBtn').textContent = okLabel || 'Удалить';
  pendingConfirmFn = fn;
  openModal('confirmSheet');
}
function openAddToPlaylist(trackId) {
  menuTrackId = trackId;
  const list = $('addToPlList');
  list.innerHTML = playlists.length
    ? `<div class="group-card">${playlists.map((p) => {
        const has = (p.trackIds || []).includes(trackId);
        return `<button class="group-row" data-toggle-pl="${p.id}"><span>${esc(p.name)}</span><span class="val" style="color:${has ? 'var(--accent)' : 'var(--text-secondary)'}">${has ? '✓ Добавлен' : 'Добавить'}</span></button>`;
      }).join('')}</div>`
    : libEmptyHtml('playlist', 'Плейлистов пока нет.');
  openModal('addToPlSheet');
}

/* Queue sheet with move up/down/remove */
function syncQueuePills() {
  if ($('qShufflePill')) $('qShufflePill').classList.toggle('active', shuffleOn);
  if ($('qRepeatPill')) $('qRepeatPill').classList.toggle('active', repeatMode !== 'off');
  if ($('playerShuffleBtn')) $('playerShuffleBtn').classList.toggle('active', shuffleOn);
  if ($('playerRepeatBtn')) $('playerRepeatBtn').classList.toggle('active', repeatMode !== 'off');
  if ($('playerRepeatOneDot')) $('playerRepeatOneDot').style.display = repeatMode === 'one' ? 'block' : 'none';
}

function openQueueSheet() {
  const list = $('queueList');
  if (!queue.length) queue = tracks.map((t) => t.id);
  const items = queue.map((id) => getTrack(id)).filter(Boolean);
  list.innerHTML = items.length ? items.map((t, i) => `
    <div class="q-row ${t.id === currentTrackId ? 'playing' : ''}" data-q-idx="${i}">
      <div class="q-handle" aria-label="Перетащить">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M5 9h14M5 15h14"/></svg>
      </div>
      <button class="track-info" data-play-id="${t.id}">
        <div class="track-title">${esc(t.title)}</div>
        <div class="track-meta">${esc(t.artist || 'Неизвестный исполнитель')}</div>
      </button>
      <button class="q-ctrl" data-q-rm="${i}" aria-label="Убрать"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg></button>
    </div>`).join('') : libEmptyHtml('music', 'Очередь пуста.');
  syncQueuePills();
  attachQueueDrag();
  openModal('queueSheet');
}

function attachQueueDrag() {
  const list = $('queueList');
  if (!list) return;
  let draggingRow = null;
  let startY = 0;
  let startIdx = -1;
  let rows = [];

  list.querySelectorAll('.q-handle').forEach((handle) => {
    handle.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      draggingRow = handle.closest('.q-row');
      if (!draggingRow) return;
      startIdx = Number(draggingRow.dataset.qIdx);
      startY = e.clientY;
      rows = Array.from(list.querySelectorAll('.q-row'));
      draggingRow.classList.add('q-dragging');
      try { handle.setPointerCapture(e.pointerId); } catch (_) {}

      const onMove = (ev) => {
        if (!draggingRow) return;
        const dy = ev.clientY - startY;
        draggingRow.style.transform = `translate3d(0, ${dy}px, 0)`;
      };

      const onUp = (ev) => {
        if (!draggingRow) return;
        handle.removeEventListener('pointermove', onMove);
        handle.removeEventListener('pointerup', onUp);
        handle.removeEventListener('pointercancel', onUp);
        const dy = ev.clientY - startY;
        const rowH = draggingRow.offsetHeight || 52;
        const moveBy = Math.round(dy / rowH);
        const targetIdx = Math.max(0, Math.min(queue.length - 1, startIdx + moveBy));
        draggingRow.classList.remove('q-dragging');
        draggingRow.style.transform = '';
        if (targetIdx !== startIdx) {
          const [moved] = queue.splice(startIdx, 1);
          queue.splice(targetIdx, 0, moved);
          openQueueSheet();
        }
        draggingRow = null;
      };

      handle.addEventListener('pointermove', onMove);
      handle.addEventListener('pointerup', onUp);
      handle.addEventListener('pointercancel', onUp);
    });
  });
}

/* Events */
/* Unified native touch/long-press guard: suppresses iOS browser bubble, copy/selection & drag preview */
(function initNativeTouchGuard() {
  const isEditable = (el) => el && el.closest && !!el.closest('input, textarea, select, [contenteditable="true"]');
  const block = (e) => {
    if (!isEditable(e.target)) {
      e.preventDefault();
      return false;
    }
  };
  document.addEventListener('contextmenu', block, { capture: true, passive: false });
  document.addEventListener('selectstart', block, { capture: true, passive: false });
  document.addEventListener('dragstart', block, { capture: true, passive: false });
})();

document.addEventListener('gesturestart', (e) => e.preventDefault());

document.addEventListener('click', async (e) => {
  const tabBtn = e.target.closest('[data-tab]'); if (tabBtn) { if (!tabBtn.closest('#tabBar')) switchTab(tabBtn.dataset.tab); return; }
  const closeBtn = e.target.closest('[data-close-modal]'); if (closeBtn) { closeAllModals(); return; }
  const themeBtn = e.target.closest('[data-theme-choice]'); if (themeBtn) { applyTheme(themeBtn.dataset.themeChoice); return; }
  const accBtn = e.target.closest('[data-accent]'); if (accBtn) { applyAccent(accBtn.dataset.accent); return; }
  const sleepBtn = e.target.closest('[data-sleep]'); if (sleepBtn) { setSleepTimer(sleepBtn.dataset.sleep); closeAllModals(); return; }
  const libBtn = e.target.closest('[data-lib]'); if (libBtn) { openLibSub(libBtn.dataset.lib); return; }
  const createPl = e.target.closest('[data-create-pl]'); if (createPl) { promptCreatePlaylist(); return; }
  const plOpen = e.target.closest('[data-open-pl]'); if (plOpen) { openLibSub('playlist:' + plOpen.dataset.openPl); return; }
  const plMenu = e.target.closest('[data-pl-menu]');
  if (plMenu) {
    const id = Number(plMenu.dataset.plMenu);
    const p = playlists.find((x) => x.id === id);
    if (!p) return;
    activePlActionId = id;
    $('plRenameInput').value = p.name;
    openModal('plActionSheet');
    return;
  }
  const albOpen = e.target.closest('[data-open-album]'); if (albOpen) { openLibSub('album:' + albOpen.dataset.openAlbum); return; }
  const catDel = e.target.closest('[data-del-cat]'); if (catDel) { deleteCategory(catDel.dataset.delCat); return; }
  const catOpen = e.target.closest('[data-open-cat]'); if (catOpen) { openLibSub('category:' + catOpen.dataset.openCat); return; }
  const artOpen = e.target.closest('[data-open-artist]'); if (artOpen) { openLibSub('artist:' + artOpen.dataset.openArtist); return; }
  const genreBtn = e.target.closest('[data-genre]'); if (genreBtn) { activeGenre = genreBtn.dataset.genre; renderSearch(); return; }
  const playEl = e.target.closest('[data-play-id]'); if (playEl) { const pid = Number(playEl.dataset.playId); if (currentTrackId === pid) { togglePlay(); } else { playTrack(pid); } return; }
  const menuEl = e.target.closest('[data-menu-id]'); if (menuEl) { const rawId = menuEl.dataset.menuId; const tid = getTrack(rawId) ? rawId : Number(rawId); const rawPl = menuEl.dataset.menuPl; const pid = rawPl ? (isNaN(Number(rawPl)) ? rawPl : Number(rawPl)) : null; openTrackMenu(tid, pid); return; }

  const lyrEl = e.target.closest('[data-lyric-time]');
  if (lyrEl && lyrEl.dataset.lyricTime !== '') {
    audio.currentTime = Number(lyrEl.dataset.lyricTime);
    syncPositionState();
    return;
  }

  const qUp = e.target.closest('[data-q-up]');
  if (qUp) { const i = Number(qUp.dataset.qUp); if (i > 0) { [queue[i-1], queue[i]] = [queue[i], queue[i-1]]; openQueueSheet(); } return; }
  const qDn = e.target.closest('[data-q-down]');
  if (qDn) { const i = Number(qDn.dataset.qDown); if (i < queue.length - 1) { [queue[i], queue[i+1]] = [queue[i+1], queue[i]]; openQueueSheet(); } return; }
  const qRm = e.target.closest('[data-q-rm]');
  if (qRm) { queue.splice(Number(qRm.dataset.qRm), 1); openQueueSheet(); return; }

  const togPl = e.target.closest('[data-toggle-pl]');
  if (togPl) {
    const p = playlists.find((x) => x.id === Number(togPl.dataset.togglePl));
    if (!p) return;
    p.trackIds = p.trackIds || [];
    const idx = p.trackIds.indexOf(menuTrackId);
    const added = idx < 0;
    if (added) p.trackIds.push(menuTrackId);
    else p.trackIds.splice(idx, 1);

    // Smooth in-place badge update — no reloadData(), no innerHTML flash, no openModal() re-trigger
    const valEl = togPl.querySelector('.val');
    if (valEl) {
      valEl.textContent = added ? '✓ Добавлен' : 'Добавить';
      valEl.style.color = added ? 'var(--accent)' : 'var(--text-secondary)';
      valEl.style.transition = 'color 0.16s ease, transform 0.16s ease';
      valEl.style.transform = 'scale(0.94)';
      requestAnimationFrame(() => { valEl.style.transform = 'scale(1)'; });
    }
    try { await idbPut(STORE_PLAYLISTS, p); } catch (_) {}
    if (libView === 'playlist:' + p.id) openLibSub(libView);
    else if (libView === 'playlists') openLibSub('playlists');
    return;
  }
});

$('backdrop').onclick = closeAllModals;
$('libBack').onclick = closeLibSub;
$('openSettingsBtn').onclick = () => { updateStatsUI(); updateNetworkUI(); syncBackupReminderUI(); openModal('settingsSheet'); requestAnimationFrame(() => syncThemeSegThumb()); };
$('openAddFromLib').onclick = () => openModal('addSheet');
$('openAddFromSearch').onclick = () => openModal('addSheet');
$('openAddFromSettings').onclick = () => openModal('addSheet');
$('openDownloadedBtn').onclick = () => { closeAllModals(); switchTab('library'); openLibSub('downloaded'); };
$('filePickBtn').onclick = () => $('fileInput').click();
$('fileInput').onchange = async (e) => { if (e.target.files.length) await importFiles(e.target.files); e.target.value = ''; };
$('urlAddBtn').onclick = addByUrl;
$('exportBackupBtn').onclick = exportBackup;
$('importBackupBtn').onclick = () => $('backupFileInput').click();
$('backupFileInput').onchange = async (e) => { if (e.target.files[0]) await importBackup(e.target.files[0]); e.target.value = ''; };

/* Deezer JSONP helper (used by Cover Finder in Edit Track) */
function fetchJSONP(url, cbParam = 'callback', timeoutMs = 5500) {
  return new Promise((resolve, reject) => {
    const cbName = '__musica_cb_' + Date.now() + '_' + Math.floor(Math.random() * 1e6);
    const script = document.createElement('script');
    let settled = false;
    const cleanup = () => {
      try { delete window[cbName]; } catch (_) { window[cbName] = undefined; }
      if (script.parentNode) script.parentNode.removeChild(script);
    };
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error('Таймаут'));
    }, timeoutMs);
    script.charset = 'utf-8';
    script.async = true;
    window[cbName] = (data) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      cleanup();
      resolve(data);
    };
    script.onerror = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      cleanup();
      reject(new Error('Заблокировано'));
    };
    script.src = url + (url.includes('?') ? '&' : '?') + cbParam + '=' + encodeURIComponent(cbName);
    document.head.appendChild(script);
  });
}

function mapDeezerResults(json) {
  const arr = Array.isArray(json && json.data) ? json.data : [];
  return arr.map((item) => ({
    uid: 'deezer:' + item.id,
    source: 'Deezer',
    title: item.title_short || item.title || 'Без названия',
    artist: (item.artist && item.artist.name) || 'Исполнитель',
    cover: (item.album && (item.album.cover_big || item.album.cover_medium || item.album.cover)) || null
  }));
}

async function fetchDeezer(query) {
  if (!navigator.onLine) throw new Error('Нет подключения к интернету');
  const url = `https://api.deezer.com/search?q=${encodeURIComponent(query)}&limit=12&output=jsonp`;
  const data = await fetchJSONP(url, 'callback', 5500);
  if (data && data.error) throw new Error(data.error.message || 'Ошибка Deezer');
  return mapDeezerResults(data);
}

let _searchDebounceTimer = 0;
$('searchInput').oninput = () => {
  const val = $('searchInput').value.trim();
  if ($('searchClear')) $('searchClear').classList.toggle('show', val.length > 0);
  if (val) activeGenre = '';
  if (_searchDebounceTimer) clearTimeout(_searchDebounceTimer);
  _searchDebounceTimer = setTimeout(() => {
    _searchDebounceTimer = 0;
    renderSearch();
  }, val.length === 0 ? 0 : 90);
};
$('searchClear').onclick = () => {
  $('searchInput').value = '';
  activeGenre = '';
  renderSearch();
};

$('searchBack').onclick = closeSearchSub;

/* Player controls */
let miniSwipeSuppressClick = false;
$('miniOpen').onclick = () => { if (miniSwipeSuppressClick) return; $('playerSheet').classList.add('open'); };
$('miniArt').onclick = () => { if (miniSwipeSuppressClick) return; syncSeekProgress(); $('playerSheet').classList.add('open'); };
$('closePlayer').onclick = () => {
  const s = $('playerSheet');
  if (!s || !s.classList.contains('open')) return;
  if (pCleanupTimer) { clearTimeout(pCleanupTimer); pCleanupTimer = 0; }
  s.classList.add('closing-to-mini');
  s.style.transition = 'transform 0.38s cubic-bezier(0.32, 0.72, 0, 1), border-radius 0.38s cubic-bezier(0.32, 0.72, 0, 1), opacity 0.30s ease';
  s.style.transform = 'translate3d(0, 96%, 0) scale(0.86)';
  s.style.borderRadius = '40px 40px 0 0';
  s.style.opacity = '0';
  pCleanupTimer = setTimeout(() => {
    s.classList.remove('open', 'closing-to-mini');
    if (typeof syncSheetState === 'function') syncSheetState();
    resetPlayerDrag();
  }, 390);
};
$('miniPrev').onclick = (e) => { e.stopPropagation(); playPrev(); };
$('miniPlay').onclick = togglePlay;
$('miniNext').onclick = (e) => { e.stopPropagation(); playNext(); };
$('playPauseBtn').onclick = togglePlay;
$('prevBtn').onclick = playPrev;
$('nextBtn').onclick = playNext;
$('playerMore').onclick = () => { if (currentTrackId) openTrackMenu(currentTrackId); };
$('queueBtn').onclick = openQueueSheet;
$('lyricsBtn').onclick = () => { renderLyricsSheet(); openModal('lyricsSheet'); };
if ($('playerEqBtn')) $('playerEqBtn').onclick = () => openModal('eqSheet');
// v11.21: native <select id='menuSpeedSelect'> handles speed directly (no duplicate cycleSpeed on tap)
// v11.21: native <select id='menuSleepSelect'> handles Sleep timer directly (no duplicate #sleepSheet)
if ($('menuOpenSafariBtn')) $('menuOpenSafariBtn').onclick = () => {
  const t = getTrack(menuTrackId);
  if (t && (t.url || t.sourceUrl)) window.open(t.url || t.sourceUrl, '_blank', 'noopener');
  closeAllModals();
};

$('playerFav').onclick = async () => {
  const t = getTrack(currentTrackId);
  if (!t) return;
  t.favorite = !t.favorite;
  await idbPut(STORE_TRACKS, t);
  patchFavoriteUI(t);
  toast(t.favorite ? 'Добавлено в любимые' : 'Убрано из любимых');
};

$('seekRange').oninput = () => {
  const sr = $('seekRange');
  const pct = sr.value / 10;
  sr.style.setProperty('--pct', pct + '%');
  if (audio.readyState > 0 && isFinite(audio.duration) && audio.duration > 0) {
    const target = (sr.value / 1000) * audio.duration;
    const el = $('elapsedTime');
    const rem = $('remainTime');
    if (el) el.textContent = fmtTime(target);
    if (rem) rem.textContent = '−' + fmtTime(Math.max(0, audio.duration - target));
    audio.currentTime = target;
    syncPositionState();
  }
};

/* v6.9 Native gesture lock: prevent Safari pinch-zoom, element drag, and callout menu */
['gesturestart', 'gesturechange', 'gestureend'].forEach((ev) => {
  document.addEventListener(ev, (e) => { e.preventDefault(); }, { passive: false });
});
/* iOS-style swipe actions on track rows (right = Play Next, left = Toggle Favorite) */
(function initRowSwipes() {
  let rowEl = null, rStartX = 0, rStartY = 0, rLastX = 0, rAxis = null, rSuppressClick = false;
  document.addEventListener('click', (e) => {
    if (rSuppressClick && e.target.closest('.track-row')) {
      e.stopPropagation();
      e.preventDefault();
    }
  }, true);
  document.addEventListener('touchstart', (e) => {
    const row = e.target.closest('.track-row');
    if (!row || e.target.closest('.track-more, button')) { rowEl = null; return; }
    if (e.touches[0].clientX <= 44 && row.closest('#libSub, #searchSub')) { rowEl = null; return; }
    rowEl = row;
    rStartX = e.touches[0].clientX;
    rStartY = e.touches[0].clientY;
    rLastX = rStartX;
    rAxis = null;
  }, { passive: true });
  document.addEventListener('touchmove', (e) => {
    if (!rowEl) return;
    const dx = e.touches[0].clientX - rStartX;
    const dy = e.touches[0].clientY - rStartY;
    rLastX = e.touches[0].clientX;
    if (!rAxis && (Math.abs(dx) > 10 || Math.abs(dy) > 10)) {
      rAxis = Math.abs(dx) > Math.abs(dy) * 1.25 ? 'x' : 'y';
    }
    if (rAxis === 'x') {
      const clamped = Math.max(-72, Math.min(72, dx * 0.65));
      rowEl.style.transition = 'none';
      rowEl.style.transform = `translate3d(${clamped}px, 0, 0)`;
    }
  }, { passive: true });
  async function finishRowSwipe() {
    if (!rowEl) return;
    const el = rowEl;
    const dx = rLastX - rStartX;
    const axis = rAxis;
    rowEl = null;
    rAxis = null;
    el.style.transition = '';
    el.style.transform = '';
    if (axis !== 'x' || Math.abs(dx) < 54) return;
    rSuppressClick = true;
    setTimeout(() => { rSuppressClick = false; }, 240);
    const id = Number(el.dataset.playId || el.querySelector('[data-play-id]')?.dataset.playId || 0);
    const t = id ? getTrack(id) : null;
    if (!t) return;
    if (dx > 54) {
      queue = queue.filter((qid) => qid !== t.id);
      const idx = currentTrackId ? queue.indexOf(currentTrackId) : -1;
      queue.splice(idx + 1, 0, t.id);
      toast(`Следующим: «${t.title}»`);
    } else if (dx < -54) {
      t.favorite = !t.favorite;
      await idbPut(STORE_TRACKS, t);
      patchFavoriteUI(t);
      toast(t.favorite ? `В любимых: «${t.title}»` : 'Убрано из любимых');
    }
  }
  document.addEventListener('touchend', finishRowSwipe, { passive: true });
  document.addEventListener('touchcancel', () => {
    if (rowEl) { rowEl.style.transition = ''; rowEl.style.transform = ''; }
    rowEl = null; rAxis = null;
  }, { passive: true });
})();

/* Native swipe gestures: full-screen player (down = close, left/right = next/prev) */
let pStartY = 0, pStartX = 0, pDragging = false, pLastY = 0, pLastX = 0, pAxis = null;
const pSheet = $('playerSheet');
const pArtEl = $('bigArt');
let pCleanupTimer = 0;
function resetPlayerDrag() {
  if (pCleanupTimer) { clearTimeout(pCleanupTimer); pCleanupTimer = 0; }
  pDragging = false;
  pAxis = null;
  pSheet.classList.remove('is-dragging', 'closing-to-mini');
  pSheet.style.transition = '';
  pSheet.style.transform = '';
  pSheet.style.borderRadius = '';
  pSheet.style.opacity = '';
  if (pArtEl) {
    pArtEl.style.transition = '';
    pArtEl.style.transform = '';
    pArtEl.style.opacity = '';
  }
}
pSheet.addEventListener('touchstart', (e) => {
  if (!pSheet.classList.contains('open')) return;
  if (e.target.closest('input, button:not(.player-grabber-btn), .player-circle-btn, .ctrl-btn, .player-icon-btn')) { pDragging = false; return; }
  if (pCleanupTimer) { clearTimeout(pCleanupTimer); pCleanupTimer = 0; }
  pStartY = e.touches[0].clientY;
  pStartX = e.touches[0].clientX;
  pLastY = pStartY;
  pLastX = pStartX;
  pAxis = null;
  pDragging = true;
}, { passive: true });
pSheet.addEventListener('touchmove', (e) => {
  if (!pDragging) return;
  const curY = e.touches[0].clientY;
  const curX = e.touches[0].clientX;
  const dy = curY - pStartY;
  const dx = curX - pStartX;
  pLastY = curY;
  pLastX = curX;
  if (!pAxis && (Math.abs(dy) > 10 || Math.abs(dx) > 10)) {
    pAxis = Math.abs(dy) >= Math.abs(dx) * 0.7 ? 'y' : 'ignore';
  }
  if (pAxis === 'y' && dy > 0) {
    const progress = Math.min(1, dy / 360);
    const scale = 1 - progress * 0.08;
    const radius = Math.round(progress * 36);
    pSheet.classList.add('is-dragging');
    pSheet.style.transition = 'none';
    pSheet.style.transform = `translate3d(0, ${dy}px, 0) scale(${scale.toFixed(3)})`;
    pSheet.style.borderRadius = `${radius}px ${radius}px 0 0`;
    pSheet.style.opacity = String((1 - progress * 0.18).toFixed(3));
    if (e.cancelable) e.preventDefault();
  }
}, { passive: false });
pSheet.addEventListener('touchend', () => {
  if (!pDragging) return;
  const dy = pLastY - pStartY;
  const axis = pAxis;
  pDragging = false;
  pAxis = null;
  if (axis === 'y' && dy > 80) {
    pSheet.classList.remove('is-dragging');
    pSheet.classList.add('closing-to-mini');
    const mp = $('miniPlayer');
    if (mp && mp.classList.contains('visible')) {
      mp.style.transition = 'transform 0.38s cubic-bezier(0.32, 0.72, 0, 1), opacity 0.30s ease';
      mp.style.transform = document.body.classList.contains('dock-collapsed')
        ? 'translate3d(-50%, 0, 0) scale(1)'
        : 'translateX(-50%) translateY(0) scale(1)';
      mp.style.opacity = '1';
    }
    pSheet.style.transition = 'transform 0.38s cubic-bezier(0.32, 0.72, 0, 1), border-radius 0.38s cubic-bezier(0.32, 0.72, 0, 1), opacity 0.32s ease';
    pSheet.style.transform = 'translate3d(0, 96%, 0) scale(0.86)';
    pSheet.style.borderRadius = '40px 40px 0 0';
    pSheet.style.opacity = '0';
    pCleanupTimer = setTimeout(() => {
      pSheet.classList.remove('open', 'closing-to-mini');
      if (typeof syncSheetState === 'function') syncSheetState();
      if (mp) { mp.style.transition = ''; mp.style.transform = ''; mp.style.opacity = ''; }
      resetPlayerDrag();
    }, 390);
  } else if (axis === 'y' && dy > 0) {
    pSheet.classList.remove('is-dragging');
    pSheet.style.transition = 'transform 0.36s cubic-bezier(0.32, 0.72, 0, 1), border-radius 0.36s cubic-bezier(0.32, 0.72, 0, 1), opacity 0.30s cubic-bezier(0.32, 0.72, 0, 1)';
    pSheet.style.transform = 'translate3d(0, 0, 0) scale(1)';
    pSheet.style.borderRadius = '0';
    pSheet.style.opacity = '1';
    pCleanupTimer = setTimeout(resetPlayerDrag, 380);
  } else {
    resetPlayerDrag();
  }
}, { passive: true });
pSheet.addEventListener('touchcancel', resetPlayerDrag, { passive: true });

/* Mini-player horizontal swipe (left = next, right = prev) */
const mPlayer = $('miniPlayer');
let mStartX = 0, mStartY = 0, mLastX = 0, mDragging = false, mAxis = null;
function resetMiniDrag() {
  mDragging = false;
  mAxis = null;
  mPlayer.style.transition = '';
  mPlayer.style.transform = '';
}
mPlayer.addEventListener('touchstart', (e) => {
  if (!mPlayer.classList.contains('visible')) return;
  if (e.target.closest('.mini-prev, .mini-play, .mini-next')) { mDragging = false; return; }
  mStartX = e.touches[0].clientX;
  mStartY = e.touches[0].clientY;
  mLastX = mStartX;
  mAxis = null;
  mDragging = true;
}, { passive: true });
mPlayer.addEventListener('touchmove', (e) => {
  if (!mDragging) return;
  const curX = e.touches[0].clientX;
  const curY = e.touches[0].clientY;
  const dx = curX - mStartX;
  const dy = curY - mStartY;
  mLastX = curX;
  if (!mAxis && (Math.abs(dx) > 10 || Math.abs(dy) > 10)) {
    mAxis = Math.abs(dx) > Math.abs(dy) * 1.2 ? 'x' : 'y';
  }
  if (mAxis === 'x') {
    const clamped = Math.max(-68, Math.min(68, dx * 0.6));
    mPlayer.style.transition = 'none';
    mPlayer.style.transform = `translate3d(calc(-50% + ${clamped}px), 0, 0)`;
  }
}, { passive: true });
mPlayer.addEventListener('touchend', (e) => {
  if (!mDragging) return;
  const dx = mLastX - mStartX;
  const axis = mAxis;
  resetMiniDrag();
  if (axis === 'x' && Math.abs(dx) > 42) {
    miniSwipeSuppressClick = true;
    setTimeout(() => { miniSwipeSuppressClick = false; }, 220);
    if (dx < -42) playNext();
    else playPrev();
  } else if (axis === 'y' && (e.changedTouches && e.changedTouches[0] && (e.changedTouches[0].clientY - mStartY) < -42)) {
    $('playerSheet').classList.add('open');
    syncSheetState();
  }
}, { passive: true });
mPlayer.addEventListener('touchcancel', resetMiniDrag, { passive: true });

/* MUSICA v11.94: Smooth iOS-native swipe-back without trapping position:fixed toolbars */
function attachSubSwipeBack(el, onClose) {
  if (!el) return;
  let tracking = false;
  let axis = null; // 'x' | 'y' | null
  let startX = 0, startY = 0, originX = 0;
  let lastX = 0, lastTime = 0, velocityX = 0;
  let settleTimer = 0;

  const clearDragState = () => {
    if (settleTimer) { clearTimeout(settleTimer); settleTimer = 0; }
    el.classList.remove('is-dragging', 'is-settling');
    el.style.removeProperty('--sub-drag-x');
    el.style.removeProperty('--sub-drag-opacity');
    el.style.transform = '';
    el.style.transition = '';
  };

  el.addEventListener('touchstart', (e) => {
    if (!e.touches || e.touches.length !== 1) return;
    if (el.style.display === 'none') return;
    if (document.body.classList.contains('sheet-open')) return;
    const pSheetEl = $('playerSheet');
    if (pSheetEl && pSheetEl.classList.contains('open')) return;
    const target = e.target;
    if (target && target.closest && target.closest('button, select, input, textarea, .lib-native-menu-wrap')) return;
    const t = e.touches[0];
    if (t.clientX > 44) return;

    clearDragState();
    tracking = true;
    axis = null;
    startX = t.clientX;
    startY = t.clientY;
    originX = startX;
    lastX = startX;
    lastTime = performance.now();
    velocityX = 0;
  }, { passive: true });

  el.addEventListener('touchmove', (e) => {
    if (!tracking || !e.touches || e.touches.length !== 1) return;
    const t = e.touches[0];
    const rawDx = t.clientX - startX;
    const rawDy = t.clientY - startY;

    if (!axis) {
      if (Math.abs(rawDx) < 8 && Math.abs(rawDy) < 8) return;
      if (rawDx > 0 && rawDx > Math.abs(rawDy) * 1.15) {
        axis = 'x';
        originX = t.clientX;
        el.classList.remove('lib-push-in', 'is-settling');
        el.classList.add('is-dragging');
      } else {
        axis = 'y';
        tracking = false;
        return;
      }
    }

    if (axis !== 'x') return;
    e.preventDefault();

    const now = performance.now();
    const dt = now - lastTime;
    if (dt > 0) {
      const instV = (t.clientX - lastX) / dt;
      velocityX = velocityX * 0.4 + instV * 0.6;
    }
    lastX = t.clientX;
    lastTime = now;

    const w = Math.max(window.innerWidth || 390, 320);
    const dx = Math.max(0, Math.min(w, t.clientX - originX));
    const opacity = 1 - Math.min(0.24, (dx / w) * 0.24);
    el.style.setProperty('--sub-drag-x', `${dx.toFixed(1)}px`);
    el.style.setProperty('--sub-drag-opacity', opacity.toFixed(3));
  }, { passive: false });

  const finishDrag = (cancelled) => {
    if (!tracking) return;
    const wasDragging = axis === 'x';
    const w = Math.max(window.innerWidth || 390, 320);
    const dx = wasDragging ? Math.max(0, lastX - originX) : 0;
    const v = velocityX;
    tracking = false;
    axis = null;

    if (!wasDragging) return;

    const shouldClose = !cancelled && (dx > Math.min(110, w * 0.28) || (dx > 45 && v > 0.35));
    el.classList.remove('is-dragging');
    void el.offsetWidth;
    el.classList.add('is-settling');

    if (shouldClose) {
      el.style.setProperty('--sub-drag-x', `${w}px`);
      el.style.setProperty('--sub-drag-opacity', '0');
      settleTimer = setTimeout(() => {
        clearDragState();
        onClose();
      }, 250);
    } else {
      el.style.setProperty('--sub-drag-x', '0px');
      el.style.setProperty('--sub-drag-opacity', '1');
      settleTimer = setTimeout(() => {
        clearDragState();
      }, 270);
    }
  };

  el.addEventListener('touchend', () => finishDrag(false), { passive: true });
  el.addEventListener('touchcancel', () => finishDrag(true), { passive: true });
}

attachSubSwipeBack($('libSub'), closeLibSub);
attachSubSwipeBack($('searchSub'), closeSearchSub);

/* Audio events */
audio.onplay = () => {
  updatePlayerUI();
  if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'playing';
  const t = getTrack(currentTrackId);
  if (t) updateMediaSession(t);
  syncPositionState();
};
audio.onpause = () => {
  updatePlayerUI();
  if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'paused';
  syncPositionState();
};
let lastRenderedSec = -1;
function syncSeekProgress() {
  if (!isFinite(audio.duration) || audio.duration <= 0) return;
  const pctVal = (audio.currentTime / audio.duration) * 100;
  $('seekRange').value = Math.round(pctVal * 10);
  $('seekRange').style.setProperty('--pct', pctVal.toFixed(1) + '%');
  $('elapsedTime').textContent = fmtTime(audio.currentTime);
  $('remainTime').textContent = '−' + fmtTime(Math.max(0, audio.duration - audio.currentTime));
}
audio.ontimeupdate = () => {
  if (!isFinite(audio.duration) || audio.duration <= 0) return;
  const nowTs = Date.now();
  if (currentTrackId && nowTs - lastResumeSave > 5000) { lastResumeSave = nowTs; saveResumePos(currentTrackId, audio.currentTime, audio.duration); }
  const ratio = Math.min(1, Math.max(0, audio.currentTime / audio.duration));
  const roundedRatio = Math.round(ratio * 1000) / 1000;
  if (roundedRatio !== lastMiniScale) {
    lastMiniScale = roundedRatio;
    const mp = $('miniProgress');
    if (mp) mp.style.transform = `scaleX(${roundedRatio})`;
  }
  const playerOpen = $('playerSheet').classList.contains('open');
  const lyricsOpen = $('lyricsSheet').classList.contains('open');
  if (!playerOpen && !lyricsOpen) return;
  if (playerOpen) {
    const pctVal = ratio * 100;
    const seekVal = Math.round(pctVal * 10);
    const pctStr = pctVal.toFixed(1) + '%';
    if (seekVal !== lastSeekVal || pctStr !== lastSeekPct) {
      lastSeekVal = seekVal;
      lastSeekPct = pctStr;
      const sr = $('seekRange');
      sr.value = seekVal;
      sr.style.setProperty('--pct', pctStr);
    }
  }
  const sec = Math.floor(audio.currentTime);
  if (sec !== lastRenderedSec) {
    lastRenderedSec = sec;
    if (playerOpen) {
      $('elapsedTime').textContent = fmtTime(audio.currentTime);
      $('remainTime').textContent = '−' + fmtTime(Math.max(0, audio.duration - audio.currentTime));
    }
    if (lyricsOpen) highlightActiveLyric();
  }
};
audio.onended = () => {
  if (sleepEndTrack) { setSleepTimer(0); updatePlayerUI(); toast('Таймер сна: конец трека'); return; }
  if (repeatMode === 'one') { audio.currentTime = 0; audio.play().catch(() => {}); }
  else if (repeatMode === 'all' || shuffleOn) playNext();
  else {
    const list = queue.length ? queue : tracks.map((t) => t.id);
    const idx = list.indexOf(currentTrackId);
    if (idx >= 0 && idx < list.length - 1) playTrack(list[idx + 1]); else updatePlayerUI();
  }
};

/* Auto-resume playback position for long tracks (>= 5 min) */
const RESUME_KEY = 'musica_resume_pos';
let lastResumeSave = 0;
function loadResumeMap() {
  try { return JSON.parse(localStorage.getItem(RESUME_KEY) || '{}') || {}; } catch (_) { return {}; }
}
function saveResumePos(id, time, dur) {
  if (!id || !isFinite(dur) || dur < 300) return;
  try {
    const map = loadResumeMap();
    if (time < 5 || time > dur - 12) delete map[id];
    else map[id] = Math.floor(time);
    localStorage.setItem(RESUME_KEY, JSON.stringify(map));
  } catch (_) {}
}
function getSavedResumePos(id) {
  const map = loadResumeMap();
  return Number(map[id] || 0) || 0;
}
window.addEventListener('pagehide', () => {
  if (currentTrackId && isFinite(audio.duration)) saveResumePos(currentTrackId, audio.currentTime, audio.duration);
});

let blobRetryTrackId = null;
let blobRetryStep = 0;
audio.onerror = async () => {
  const err = audio.error;
  if (!err) return;
  const t = getTrack(currentTrackId);
  if (!t) return;
  if (hasLocalAudio(t) && (err.code === 4 || err.code === 3)) {
    if (blobRetryTrackId !== t.id) { blobRetryTrackId = t.id; blobRetryStep = 0; }
    if (blobRetryStep < 2) {
      const step = blobRetryStep++;
      try {
        const savedTime = audio.currentTime || 0;
        const wasPlaying = !audio.paused;
        const baseMime = guessAudioMime(t.title, t.type);
        const retryMime = step === 0 ? baseMime : (baseMime === 'audio/mp4' ? 'audio/mpeg' : 'audio/mp4');
        const safeBlob = await resolveTrackBlob(t, retryMime);
        if (safeBlob) {
          if (objectUrl && objectUrl.startsWith('blob:')) {
            try { URL.revokeObjectURL(objectUrl); } catch (_) {}
          }
          objectUrl = URL.createObjectURL(safeBlob);
          audio.src = objectUrl;
          audio.load();
          if (savedTime > 0) {
            audio.addEventListener('loadedmetadata', () => {
              try { audio.currentTime = savedTime; } catch (_) {}
            }, { once: true });
          }
          if (wasPlaying) audio.play().catch(() => {});
          return;
        }
      } catch (_) {}
    }
    if (t.url || t.sourceUrl) {
      audio.src = t.url || t.sourceUrl;
      audio.load();
      audio.play().catch(() => {});
      return;
    }
  }
  if (!hasLocalAudio(t) && (t.url || t.sourceUrl)) {
    toast('Поток прервался или ссылка устарела');
    return;
  }
  const msgs = {
    1: 'Воспроизведение отменено',
    2: 'Ошибка сети при загрузке трека',
    3: 'Ошибка декодирования аудио',
    4: 'Формат не поддерживается Safari'
  };
  toast(msgs[err.code] || 'Не удалось воспроизвести трек');
};

/* Track menu actions */
$('menuPlayNextBtn').onclick = () => {
  if (!menuTrackId) return;
  queue = queue.filter((id) => id !== menuTrackId);
  const idx = currentTrackId ? queue.indexOf(currentTrackId) : -1;
  queue.splice(idx + 1, 0, menuTrackId);
  closeAllModals();
  toast('Добавлено следующим в очередь');
};
$('menuFavBtn').onclick = async () => {
  const t = getTrack(menuTrackId); if (!t) return;
  t.favorite = !t.favorite;
  await idbPut(STORE_TRACKS, t);
  closeAllModals(); patchFavoriteUI(t);
  toast(t.favorite ? 'Добавлено в любимые' : 'Убрано из любимых');
};
$('menuEditBtn').onclick = () => openEditModal(menuTrackId);
$('menuPlaylistBtn').onclick = () => openAddToPlaylist(menuTrackId);
$('menuDeleteBtn').onclick = () => {
  const t = getTrack(menuTrackId); if (!t) return;
  openNativeConfirm(`Удалить «${t.title}» с устройства?`, 'Удалить', async () => {
    if (currentTrackId === t.id) {
      audio.pause(); audio.removeAttribute('src');
      if (objectUrl) { URL.revokeObjectURL(objectUrl); objectUrl = null; }
      currentTrackId = null; $('playerSheet').classList.remove('open');
    }
    await idbDel(STORE_TRACKS, t.id);
    closeAllModals(); await reloadData();
    toast('Трек удалён');
  });
};

/* Edit form */
$('pickCoverBtn').onclick = () => $('coverInput').click();
if ($('editCoverPreview')) $('editCoverPreview').onclick = () => $('coverInput').click();
$('coverInput').onchange = async (e) => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const pair = await makeCoverPair(f);
    editCoverData = pair.cover;
    editCoverThumbData = pair.coverThumb;
    $('editCoverPreview').innerHTML = `<img decoding="async" src="${editCoverThumbData || editCoverData}" alt="">`;
    if ($('clearCoverBtn')) $('clearCoverBtn').style.display = 'flex';
  }
  catch (err) { toast('Не удалось прочитать картинку'); }
  e.target.value = '';
};
$('clearCoverBtn').onclick = () => { editCoverData = null; editCoverThumbData = null; $('editCoverPreview').innerHTML = ICON_NOTE; if ($('clearCoverBtn')) $('clearCoverBtn').style.display = 'none'; document.querySelectorAll('.cover-result-btn.selected').forEach((b) => b.classList.remove('selected')); };
$('pickLrcBtn').onclick = () => $('lrcInput').click();
$('lrcInput').onchange = async (e) => {
  const f = e.target.files[0]; if (!f) return;
  $('editLyrics').value = await f.text();
  toast('Текст загружен');
  e.target.value = '';
};
$('saveEditBtn').onclick = async () => {
  const t = getTrack(menuTrackId); if (!t) return;
  const prevArtist = t.artist, prevAlbum = t.album, prevGenre = t.genre, prevCategory = t.category || '';
  t.title = $('editTitle').value.trim() || t.title;
  t.artist = $('editArtist').value.trim() || 'Неизвестный исполнитель';
  t.album = $('editAlbum').value.trim();
  t.genre = $('editGenre').value;
  if ($('editCategory')) t.category = $('editCategory').value;
  t.lyrics = $('editLyrics').value;
  if ($('editNotes')) t.notes = ($('editNotes').value || '').trim();
  t.cover = editCoverData;
  t.coverThumb = editCoverData ? (editCoverThumbData || await makeThumbFromDataUrl(editCoverData)) : null;
  await idbPut(STORE_TRACKS, t);
  if (currentTrackId === t.id) {
    parsedLyrics = parseLyrics(t.lyrics || '');
    lastActiveLyricIdx = -1;
    lastRenderedPlayerTrackKey = '';
    updateMediaSession(t);
    updatePlayerUI();
  }
  closeAllModals();
  patchTrackRowMeta(t);
  if (prevArtist !== t.artist || prevAlbum !== t.album || prevGenre !== t.genre || prevCategory !== (t.category || '')) {
    updateCounts();
    renderGenres();
    if (libView === 'categories' || (libView || '').startsWith('category:')) openLibSub(libView);
  }
  toast('Сохранено');
};

$('createPlInlineBtn').onclick = async () => { await promptCreatePlaylist(); if (menuTrackId) openAddToPlaylist(menuTrackId); };

/* Settings toggles */

$('menuRemoveFromPlBtn').onclick = async () => {
  if (!activeMenuPlaylistId || !menuTrackId) return;
  const p = playlists.find((x) => x.id === activeMenuPlaylistId);
  if (!p) return;
  p.trackIds = (p.trackIds || []).filter((id) => id !== menuTrackId);
  await idbPut(STORE_PLAYLISTS, p);
  closeAllModals();
  await reloadData();
  toast('Убрано из плейлиста');
};
$('menuCompressBtn').onclick = async () => {
  const t = getTrack(menuTrackId);
  if (!t || !hasLocalAudio(t)) return;
  closeAllModals();
  const oldSize = getTrackByteSize(t);
  const srcBlob = await trackToFreshBlob(t);
  if (!srcBlob) return;
  const comp = await compressAudioBlob(srcBlob, compressBitrate, t.title);
  if (!comp) return;
  if (comp.size >= oldSize * 0.95) {
    toast('Файл уже компактный — замена не требуется');
    return;
  }
  t.blob = comp;
  t.type = 'audio/mpeg';
  t.size = comp.size;
  await idbPut(STORE_TRACKS, t);
  await reloadData();
  toast(`Сжато: ${fmtBytes(oldSize)} → ${fmtBytes(comp.size)}`);
};
$('menuOfflineBtn').onclick = async () => {
  const t = getTrack(menuTrackId);
  if (!t || !t.url) return;
  closeAllModals();
  if (hasLocalAudio(t)) {
    t.buffer = null;
    t.blob = null;
    t.size = 0;
    await idbPut(STORE_TRACKS, t);
    await reloadData();
    toast('Память освобождена (оставлено онлайн)');
  } else {
    toast('Скачиваю офлайн…');
    try {
      const res = await fetch(t.url, { mode: 'cors' });
      if (!res.ok) throw Error('HTTP ' + res.status);
      const blob = await res.blob();
      const ab = await blob.arrayBuffer().catch(() => null);
      t.buffer = ab;
      t.blob = ab ? null : blob;
      t.size = blob.size;
      await idbPut(STORE_TRACKS, t);
      await reloadData();
      toast('Сохранено офлайн: ' + fmtBytes(blob.size));
    } catch (e) {
      toast('Сервер запрещает скачивание (CORS) — откройте в Safari');
    }
  }
};
$('autoCompressToggle').checked = autoCompress;
$('autoCompressToggle').onchange = () => {
  autoCompress = $('autoCompressToggle').checked;
  localStorage.setItem('musica_auto_compress', autoCompress ? '1' : '0');
};
$('compressBitrateVal').textContent = compressBitrate + ' кбит/с';
// v11.21: native <select id='compressBitrateSelect'> handles bitrate directly (no duplicate onclick)

$('resetSpeedToggle').checked = resetSpeedOnChange;
$('resetSpeedToggle').onchange = () => {
  resetSpeedOnChange = $('resetSpeedToggle').checked;
  localStorage.setItem('musica_reset_speed', resetSpeedOnChange ? '1' : '0');
};
if ($('backupRemSaveBtn')) $('backupRemSaveBtn').onclick = () => exportBackup();
if ($('backupRemLaterBtn')) $('backupRemLaterBtn').onclick = () => {
  try { localStorage.setItem('musica_backup_snooze_until', String(Date.now() + 7 * 86400 * 1000)); } catch (e) {}
  syncBackupReminderUI();
  toast('Напомню через неделю');
};
$('checkUpdateBtn').onclick = async () => {
  if (!navigator.onLine) { toast('Нет интернета для обновления'); return; }
  toast('Проверяю обновление…');
  const ts = Date.now();
  const basePath = location.pathname.endsWith('.html')
    ? location.pathname
    : (location.pathname.endsWith('/') ? location.pathname + 'index.html' : location.pathname + '/index.html');
  const freshUrl = `${location.origin}${basePath}?v=${ts}`;
  try {
    const res = await fetch(freshUrl, { cache: 'no-store', headers: { 'Cache-Control': 'no-cache' } });
    if (res && res.ok) {
      const txt = await res.text();
      const m = txt.match(/<span>Версия<\/span>\s*<span class="val">([^<]+)<\/span>/);
      const remoteVer = m ? m[1].trim() : null;
      const curEl = Array.from(document.querySelectorAll('.group-row')).find((r) => r.textContent.includes('Версия'));
      const curVer = curEl ? (curEl.querySelector('.val')?.textContent || '').trim() : null;
      if (remoteVer && curVer && remoteVer === curVer) {
        toast(`Уже установлена последняя версия (${curVer})`);
        return;
      }
      toast(remoteVer ? `Найдена версия ${remoteVer}, обновляю…` : 'Загружаю новую версию…');
    }
  } catch (e) {}
  try {
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister()));
    }
  } catch (e) {}
  setTimeout(() => {
    location.replace(`${location.origin}${location.pathname}?v=${ts}`);
  }, 180);
};

window.addEventListener('online', updateNetworkUI);
window.addEventListener('offline', updateNetworkUI);

/* === A–B Loop, Per-Track Speed, Smooth Fade, Stats, Duplicates, ±15s, Shuffle All, LRC Stamp === */
const SPEED_MAP_KEY = 'musica_track_speeds';
let abPointA = null, abPointB = null;
let abTrackId = null;

function getTrackSpeedMap() {
  try { return JSON.parse(localStorage.getItem(SPEED_MAP_KEY) || '{}') || {}; } catch (_) { return {}; }
}
function saveTrackSpeed(id, spd) {
  if (!id) return;
  try {
    const m = getTrackSpeedMap();
    if (spd === 1) delete m[id]; else m[id] = spd;
    localStorage.setItem(SPEED_MAP_KEY, JSON.stringify(m));
  } catch (_) {}
}
function getSavedTrackSpeed(id) {
  const m = getTrackSpeedMap();
  return Number(m[id] || 1) || 1;
}

function updateStatsUI() {
  if (!$('statPlaysVal') || !$('statArtistVal')) return;
  const totalPlays = tracks.reduce((s, t) => s + (t.playCount || 0), 0);
  $('statPlaysVal').textContent = String(totalPlays);
  const artistScores = new Map();
  tracks.forEach((t) => {
    const a = (t.artist || '').trim();
    if (!a || a === 'Неизвестный исполнитель') return;
    artistScores.set(a, (artistScores.get(a) || 0) + (t.playCount || 0) + 0.1);
  });
  const topArtist = [...artistScores.entries()].sort((a, b) => b[1] - a[1])[0];
  $('statArtistVal').textContent = topArtist ? topArtist[0] : '—';
}

function updateAbUI() {
  const el = $('menuAbVal');
  if (!el) return;
  if (abTrackId !== currentTrackId || abPointA === null) el.textContent = 'Выкл';
  else if (abPointB === null) el.textContent = `A: ${fmtTime(abPointA)}`;
  else el.textContent = `${fmtTime(abPointA)}–${fmtTime(abPointB)}`;
}

// Shuffle All button in Library
if ($('shuffleAllBtn')) {
  $('shuffleAllBtn').onclick = () => {
    if (!tracks.length) { toast('Добавьте сначала треки'); return; }
    shuffleOn = true;
    queue = tracks.map((t) => t.id).sort(() => Math.random() - 0.5);
    playTrack(queue[0]);
    toast('Перемешаны все треки');
  };
}

// Show Similar in Track Menu
if ($('menuSimilarBtn')) {
  $('menuSimilarBtn').onclick = () => {
    const t = getTrack(menuTrackId || currentTrackId);
    closeAllModals();
    if (!t) return;
    const targetArtist = (t.artist || '').trim();
    switchTab('search');
    if (targetArtist && targetArtist !== 'Неизвестный исполнитель') {
      activeGenre = 'artist:' + targetArtist;
      $('searchInput').value = '';
    } else if (t.genre) {
      activeGenre = t.genre;
      $('searchInput').value = '';
    } else {
      $('searchInput').value = (t.title || '').split(' ')[0] || '';
    }
    renderSearch();
  };
}

// A–B Loop cycling in Track Menu
if ($('menuAbBtn')) {
  $('menuAbBtn').onclick = () => {
    if (!currentTrackId || !isFinite(audio.duration)) { toast('Сначала включите трек'); return; }
    if (abTrackId !== currentTrackId || abPointA === null) {
      abTrackId = currentTrackId;
      abPointA = audio.currentTime || 0;
      abPointB = null;
      toast(`Точка A: ${fmtTime(abPointA)}`);
    } else if (abPointB === null) {
      if (audio.currentTime <= abPointA + 1) { toast('Точка B должна быть позже A'); return; }
      abPointB = audio.currentTime;
      toast(`Повтор ${fmtTime(abPointA)} – ${fmtTime(abPointB)}`);
    } else {
      abPointA = null; abPointB = null; abTrackId = null;
      toast('Повтор A–B выключен');
    }
    updateAbUI();
  };
}

// Duplicate Finder in Settings
if ($('findDupBtn')) {
  $('findDupBtn').onclick = () => {
    const seen = new Map();
    const dupIds = [];
    tracks.forEach((t) => {
      const key = `${(t.title || '').trim().toLowerCase()}|${getTrackByteSize(t)}`;
      if (getTrackByteSize(t) > 0 && seen.has(key)) dupIds.push(t.id);
      else seen.set(key, t.id);
    });
    if (!dupIds.length) { toast('Дубликатов не найдено'); return; }
    openNativeConfirm(`Найдено дубликатов: ${dupIds.length}. Удалить лишние копии?`, 'Удалить', async () => {
      for (const id of dupIds) await idbDel(STORE_TRACKS, id);
      closeAllModals();
      await reloadData();
      toast(`Удалено копий: ${dupIds.length}`);
    });
  };
}

// LRC Timing Stamp button inside Lyrics sheet
if ($('lyricsStampBtn')) {
  $('lyricsStampBtn').onclick = async () => {
    const t = getTrack(currentTrackId);
    if (!t) return;
    if (!t.lyrics || !t.lyrics.trim()) { toast('Сначала добавьте текст в редактировании трека'); return; }
    const sec = audio.currentTime || 0;
    const mm = String(Math.floor(sec / 60)).padStart(2, '0');
    const ss = String(Math.floor(sec % 60)).padStart(2, '0');
    const stamp = `[${mm}:${ss}.00] `;
    const lines = t.lyrics.split('\n');
    const nextIdx = lines.findIndex((l) => l.trim() && !/^\[\d{1,2}:\d{2}/.test(l.trim()));
    if (nextIdx === -1) { toast('Все строки уже с таймингами'); return; }
    lines[nextIdx] = stamp + lines[nextIdx].trim();
    t.lyrics = lines.join('\n');
    await idbPut(STORE_TRACKS, t);
    parsedLyrics = parseLyrics(t.lyrics || '');
    lastActiveLyricIdx = -1;
    renderLyricsSheet();
    toast(`Тайминг ${mm}:${ss} сохранён`);
  };
}

// Double-tap left/right half of cover art (#bigArt) -> ±15 sec seek
(function initCoverSeekTap() {
  const art = $('bigArt');
  if (!art) return;
  let lastTap = 0, lastSide = '';
  art.addEventListener('touchend', (e) => {
    const now = Date.now();
    const rect = art.getBoundingClientRect();
    const x = (e.changedTouches && e.changedTouches[0]) ? e.changedTouches[0].clientX : rect.left + rect.width / 2;
    const side = x < rect.left + rect.width / 2 ? 'left' : 'right';
    if (now - lastTap < 280 && side === lastSide && isFinite(audio.duration)) {
      const delta = side === 'left' ? -15 : 15;
      audio.currentTime = Math.max(0, Math.min(audio.duration, (audio.currentTime || 0) + delta));
      syncPositionState();
      toast(delta < 0 ? '−15 сек' : '+15 сек');
      lastTap = 0;
    } else {
      lastTap = now;
      lastSide = side;
    }
  }, { passive: true });
})();

// Enforce A–B loop inside timeupdate
function checkSleepTimerNow() {
  if (sleepEndTime && Date.now() >= sleepEndTime) {
    audio.pause();
    setSleepTimer(0);
    toast('Таймер сна: пауза');
    return true;
  }
  return false;
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && sleepEndTime) {
    if (!checkSleepTimerNow()) updateSleepUI();
  }
});
audio.addEventListener('timeupdate', () => {
  if (checkSleepTimerNow()) return;
  if (abTrackId === currentTrackId && abPointA !== null && abPointB !== null && audio.currentTime >= abPointB) {
    audio.currentTime = abPointA;
  }
});

// Persist per-track speed when cycling speed
const _origCycleSpeed = cycleSpeed;
cycleSpeed = function() {
  _origCycleSpeed();
  if (currentTrackId) saveTrackSpeed(currentTrackId, playbackSpeed);
};

// Reset A–B and restore per-track speed when changing tracks
audio.addEventListener('loadedmetadata', () => {
  if (abTrackId !== currentTrackId) { abPointA = null; abPointB = null; abTrackId = null; }
  if (currentTrackId) {
    const sp = getSavedTrackSpeed(currentTrackId);
    playbackSpeed = sp;
    audio.playbackRate = sp;
    if ($('menuSpeedVal')) $('menuSpeedVal').textContent = sp + '×';
  }
  updateAbUI();
});

// Gentle volume fade-out on pause (prevents harsh audio click)
let fadeTimer = null;
function restoreVolumeClean() {
  if (fadeTimer) { clearInterval(fadeTimer); fadeTimer = null; }
  audio.volume = 1;
}
audio.addEventListener('play', restoreVolumeClean);

/* Init */
(async function init() {
  applyTheme(localStorage.getItem('musica_theme') || 'auto');
  const _ts = $('themeSelect'); if (_ts) _ts.addEventListener('change', (e) => applyTheme(e.target.value));
  applyAccent(localStorage.getItem('musica_accent') || '#fa243c');
  updateNetworkUI();
  try { await openDB(); await reloadData({ startup: true }); setTimeout(() => runWhenIdle(() => { backfillCoverThumbs(); }, 500), 2500); }
  catch (e) { toast('Хранилище недоступно в этом режиме Safari'); }

  setTimeout(async () => {
    if (navigator.storage && navigator.storage.persist) {
      try { $('persistVal').textContent = (await navigator.storage.persist()) ? 'Защищено' : 'Стандартно'; }
      catch (e) { $('persistVal').textContent = 'Стандартно'; }
    } else $('persistVal').textContent = 'Стандартно';
  }, 60);

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then((reg) => {
      reg.onupdatefound = () => {
        const nw = reg.installing; if (!nw) return;
        nw.onstatechange = () => {
          if (nw.state === 'installed' && navigator.serviceWorker.controller) {
            toast('Обновление установлено — перезагрузите страницу');
          }
        };
      };
    }).catch(() => {});
  }
})();

/* === v4.4: Native Sheets, Gestures, iTunes Cover Finder & Equalizer === */
let activePlActionId = null;
let currentEqPreset = localStorage.getItem('musica_eq') || 'flat';
let eqCtx = null;
let eqFilters = null;

$('createPlSaveBtn').onclick = async () => {
  const name = ($('createPlInput').value || '').trim();
  if (!name) return;
  await idbAdd(STORE_PLAYLISTS, { name, trackIds: [], created: Date.now() });
  closeAllModals();
  await reloadData();
  toast('Плейлист создан');
};

$('plRenameSaveBtn').onclick = async () => {
  const p = playlists.find((x) => x.id === activePlActionId);
  const val = ($('plRenameInput').value || '').trim();
  if (!p || !val) { closeAllModals(); return; }
  p.name = val;
  await idbPut(STORE_PLAYLISTS, p);
  closeAllModals();
  await reloadData();
  toast('Плейлист переименован');
};

$('plDeleteBtn').onclick = () => {
  const p = playlists.find((x) => x.id === activePlActionId);
  if (!p) return;
  openNativeConfirm(`Удалить плейлист «${p.name}»?`, 'Удалить', async () => {
    await idbDel(STORE_PLAYLISTS, p.id);
    closeAllModals();
    await reloadData();
    toast('Плейлист удалён');
  });
};

$('confirmSheetOkBtn').onclick = async () => {
  const fn = pendingConfirmFn;
  pendingConfirmFn = null;
  if (typeof fn === 'function') await fn();
  closeModal('confirmSheet');
};

// Queue top pills
if ($('qShufflePill')) {
  $('qShufflePill').onclick = () => { shuffleOn = !shuffleOn; updatePlayerUI(); syncQueuePills(); toast(shuffleOn ? 'Перемешивание включено' : 'Перемешивание выключено'); };
}
if ($('qRepeatPill')) {
  $('qRepeatPill').onclick = () => { repeatMode = repeatMode === 'off' ? 'all' : repeatMode === 'all' ? 'one' : 'off'; updatePlayerUI(); syncQueuePills(); toast(repeatMode === 'off' ? 'Повтор выключен' : repeatMode === 'all' ? 'Повтор списка' : 'Повтор трека'); };
}

// Web Audio API Equalizer presets
function applyEqPreset(preset) {
  const isLocalTrack = !audio.src || audio.src.startsWith('blob:') || audio.src.startsWith('data:');
  if (preset !== 'flat' && !isLocalTrack && !eqCtx) {
    toast('Эквалайзер работает только на локальных треках');
    return;
  }
  currentEqPreset = preset || 'flat';
  localStorage.setItem('musica_eq', currentEqPreset);
  document.querySelectorAll('[data-eq]').forEach((b) => b.classList.toggle('active', b.dataset.eq === currentEqPreset));
  syncQueuePills();
  try {
    if (!isLocalTrack && !eqCtx) return;
    if (currentEqPreset === 'flat' && !eqCtx) return;
    if (!eqCtx && (window.AudioContext || window.webkitAudioContext)) {
      const AC = window.AudioContext || window.webkitAudioContext;
      eqCtx = new AC();
      const src = eqCtx.createMediaElementSource(audio);
      const low = eqCtx.createBiquadFilter(); low.type = 'lowshelf'; low.frequency.value = 180;
      const mid = eqCtx.createBiquadFilter(); mid.type = 'peaking'; mid.frequency.value = 1200; mid.Q.value = 1.0;
      const high = eqCtx.createBiquadFilter(); high.type = 'highshelf'; high.frequency.value = 6000;
      src.connect(low); low.connect(mid); mid.connect(high); high.connect(eqCtx.destination);
      eqFilters = { low, mid, high };
    }
    if (eqCtx && eqCtx.state === 'suspended') eqCtx.resume().catch(() => {});
    if (eqFilters) {
      const presets = {
        flat:  { low: 0, mid: 0, high: 0 },
        bass:  { low: 7, mid: -1, high: 1 },
        vocal: { low: -2, mid: 5, high: 2 },
        night: { low: -4, mid: 2, high: -3 }
      };
      const p = presets[currentEqPreset] || presets.flat;
      eqFilters.low.gain.value = p.low;
      eqFilters.mid.gain.value = p.mid;
      eqFilters.high.gain.value = p.high;
    }
  } catch (e) {
    // Some cross-origin streams block Web Audio; ignore safely so playback keeps working
  }
}

document.addEventListener('click', (e) => {
  const eqBtn = e.target.closest('[data-eq]');
  if (eqBtn) {
    const prev = currentEqPreset;
    applyEqPreset(eqBtn.dataset.eq);
    if (currentEqPreset !== prev || eqBtn.dataset.eq === 'flat') toast('Эквалайзер: ' + eqBtn.textContent);
  }
});

// (v11: duplicate mini-player & edge-swipe handlers removed)

// Prevent iOS AudioContext from staying suspended after lock screen / backgrounding
function resumeEqIfNeeded() {
  if (eqCtx && eqCtx.state === 'suspended') eqCtx.resume().catch(() => {});
}
async function healAudioOnResume() {
  if (!currentTrackId) return;
  const t = getTrack(currentTrackId);
  if (!t || !hasLocalAudio(t)) return;
  if (audio.error || !audio.src || (audio.paused && audio.src.startsWith('blob:') && audio.readyState === 0)) {
    try {
      const safeBlob = await resolveTrackBlob(t);
      if (safeBlob) {
        const savedTime = audio.currentTime || 0;
        if (objectUrl && objectUrl.startsWith('blob:')) {
          try { URL.revokeObjectURL(objectUrl); } catch (_) {}
        }
        objectUrl = URL.createObjectURL(safeBlob);
        audio.src = objectUrl;
        audio.load();
        if (savedTime > 0) {
          audio.addEventListener('loadedmetadata', () => {
            try { audio.currentTime = savedTime; } catch (_) {}
          }, { once: true });
        }
      }
    } catch (_) {}
  }
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    if (!audio.paused) resumeEqIfNeeded();
    healAudioOnResume();
  }
});
window.addEventListener('pageshow', healAudioOnResume);
audio.addEventListener('play', resumeEqIfNeeded);

// (v11: MutationObserver & duplicate double-tap-like removed; #bigArt double-tap = ±15s)

/* === MUSICA v11.0 wiring: Custom Accent Picker, Reset, Cover Tint, Player Shuffle/Repeat === */
(function initV11Controls() {
  const customInput = $('customAccentInput');
  if (customInput) {
    customInput.addEventListener('input', (e) => applyAccent(e.target.value));
    customInput.addEventListener('change', (e) => applyAccent(e.target.value));
  }
  if ($('resetAccentBtn')) {
    $('resetAccentBtn').onclick = () => {
      applyAccent(DEFAULT_ACCENT);
      toast('Цвет акцента сброшен');
    };
  }
  const tintToggle = $('coverTintToggle');
  if (tintToggle) {
    const savedTint = localStorage.getItem('musica_cover_tint') !== '0';
    applyCoverTintPref(savedTint);
    tintToggle.onchange = () => applyCoverTintPref(tintToggle.checked);
  }
  // Sync initial accent ring including custom colors
  applyAccent(localStorage.getItem('musica_accent') || DEFAULT_ACCENT);

  if ($('playerShuffleBtn')) {
    $('playerShuffleBtn').onclick = () => {
      shuffleOn = !shuffleOn;
      syncQueuePills();
      toast(shuffleOn ? 'Перемешивание включено' : 'Перемешивание выключено');
    };
  }
  if ($('playerRepeatBtn')) {
    $('playerRepeatBtn').onclick = () => {
      repeatMode = repeatMode === 'off' ? 'all' : repeatMode === 'all' ? 'one' : 'off';
      syncQueuePills();
      toast(repeatMode === 'off' ? 'Повтор выключен' : repeatMode === 'all' ? 'Повтор списка' : 'Повтор трека');
    };
  }
  syncQueuePills();
})();

/* === MUSICA v11.21: Native <select> bindings + Liquid Glass Track Popover === */
(function initV115Controls() {
  // Bitrate native select
  const brSel = $('compressBitrateSelect');
  const brVal = $('compressBitrateVal');
  if (brSel) {
    brSel.value = String(compressBitrate || 128);
    if (brVal) brVal.textContent = brSel.value + ' кбит/с';
    brSel.addEventListener('change', (e) => {
      const v = Number(e.target.value) || 128;
      compressBitrate = v;
      localStorage.setItem('musica_compress_kbps', String(v));
      if (brVal) brVal.textContent = v + ' кбит/с';
    });
  }

  // Speed native select
  const spSel = $('menuSpeedSelect');
  const spVal = $('menuSpeedVal');
  if (spSel) {
    spSel.value = String(playbackSpeed || 1);
    spSel.addEventListener('change', (e) => {
      const v = Number(e.target.value) || 1;
      playbackSpeed = v;
      audio.playbackRate = v;
      localStorage.setItem('musica_speed', String(v));
      if (spVal) spVal.textContent = v + '×';
      if (typeof updatePlayerUI === 'function') updatePlayerUI();
    });
  }

  // Sleep timer native select
  const slSel = $('menuSleepSelect');
  if (slSel) {
    slSel.addEventListener('change', (e) => {
      const raw = e.target.value;
      const val = raw === 'track' ? 'track' : Number(raw);
      if (typeof setSleepTimer === 'function') setSleepTimer(val);
      const slVal = $('menuSleepVal');
      if (slVal) slVal.textContent = raw === '0' ? 'Выкл' : raw === 'track' ? 'Конец трека' : `${val} мин`;
    });
  }

  // Keep native selects visually synced when opening trackMenuSheet
  const origOpenTrackMenu = window.openTrackMenu || (typeof openTrackMenu === 'function' ? openTrackMenu : null);
  const origOpenModal = typeof openModal === 'function' ? openModal : null;
  if (origOpenModal) {
    // Sync when sheet opens
    document.addEventListener('click', () => {
      if (spSel) spSel.value = String(playbackSpeed || 1);
      if (brSel) brSel.value = String(compressBitrate || 128);
    }, true);
  }


  function fallbackDownloadBlob(blob, filename) {
    try {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 1500);
      toast('Файл сохранён — можно отправить из «Файлов»');
      return true;
    } catch (_) {
      return false;
    }
  }

  async function fallbackCopyText(str) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(str);
        toast('Скопировано в буфер обмена');
        return true;
      }
    } catch (_) {}
    try {
      const ta = document.createElement('textarea');
      ta.value = str;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, str.length);
      const ok = document.execCommand('copy');
      ta.remove();
      if (ok) { toast('Скопировано в буфер обмена'); return true; }
    } catch (_) {}
    return false;
  }

  async function shareTrackById(id) {
    const t = getTrack(id);
    if (!t) return;
    const title = t.title || 'Трек';
    const text = t.artist ? `${title} — ${t.artist}` : title;
    const shareUrl = t.url || t.sourceUrl || '';
    const safeName = (text.replace(/[\\/:*?"<>|]/g, '_').slice(0, 80) || 'track');

    // 1) If audio blob is ALREADY in memory cache, share file synchronously (keeps iOS user gesture!)
    let cachedBlob = (typeof audioBlobCache !== 'undefined' && audioBlobCache.has(t.id)) ? audioBlobCache.get(t.id) : null;
    if (cachedBlob && navigator.share) {
      const ext = (cachedBlob.type && cachedBlob.type.includes('mp4')) ? 'm4a' : (cachedBlob.type && cachedBlob.type.includes('flac') ? 'flac' : 'mp3');
      const file = new File([cachedBlob], `${safeName}.${ext}`, { type: cachedBlob.type || 'audio/mpeg' });
      try {
        if (!navigator.canShare || navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file] });
          return;
        }
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }

    // 2) Try sharing link or text immediately while user gesture is still active
    if (navigator.share) {
      try {
        const payload = shareUrl ? { title, text, url: shareUrl } : { title, text };
        await navigator.share(payload);
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
        // Fall through to local file download or clipboard copy
      }
    }

    // 3) Fallback: if local audio exists, fetch blob & save via <a download> (works in iOS PWA when gesture expired)
    if (hasLocalAudio(t)) {
      try {
        const blob = cachedBlob || await resolveTrackBlob(t);
        if (blob) {
          const ext = (blob.type && blob.type.includes('mp4')) ? 'm4a' : (blob.type && blob.type.includes('flac') ? 'flac' : 'mp3');
          if (fallbackDownloadBlob(blob, `${safeName}.${ext}`)) return;
        }
      } catch (_) {}
    }

    // 4) Final fallback: copy track title / URL to clipboard
    const copied = await fallbackCopyText(shareUrl ? `${text}\n${shareUrl}` : text);
    if (!copied) toast('Не удалось поделиться');
  }
  // Native iOS <select> handler on ••• (stock iOS Liquid Glass menu like Appearance selector)
  document.addEventListener('change', (e) => {
    const sel = e.target.closest('select.track-more-select');
    if (!sel) return;
    const act = sel.value;
    const rawId = sel.dataset.selMenuId;
    const id = getTrack(rawId) ? rawId : Number(rawId);
    const rawPl = sel.dataset.menuPl;
    const plId = rawPl ? (isNaN(Number(rawPl)) ? rawPl : Number(rawPl)) : null;
    sel.value = '';
    if (!act || id === '' || id === null || (typeof id === 'number' && Number.isNaN(id))) {
      try { sel.blur(); } catch (_) {}
      return;
    }
    if (act === 'share') {
      shareTrackById(id);
      setTimeout(() => { try { sel.blur(); } catch (_) {} }, 50);
      return;
    }
    try { sel.blur(); } catch (_) {}
    if (act === 'next') {
      menuTrackId = id;
      const b = $('menuPlayNextBtn');
      if (b) b.click();
    } else if (act === 'fav') {
      menuTrackId = id;
      const b = $('menuFavBtn');
      if (b) b.click();
    } else if (act === 'pl') {
      menuTrackId = id;
      const b = $('menuPlaylistBtn');
      if (b) b.click();
    } else if (act === 'share') {
      shareTrackById(id);
    } else if (act === 'more') {
      if (typeof openTrackMenu === 'function') openTrackMenu(id, plId);
    } else if (act === 'del') {
      menuTrackId = id;
      menuPlaylistId = plId;
      const b = $('menuDeleteBtn');
      if (b) b.click();
    }
  });
})();

(function(){
// Fill missing aria-labels on text buttons for VoiceOver / HIG completeness
  function enhanceA11y() {
    var btns = document.querySelectorAll('button:not([aria-label])');
    for (var i = 0; i < btns.length; i++) {
      var b = btns[i];
      var txt = (b.textContent || '').replace(/\s+/g, ' ').trim();
      if (txt) b.setAttribute('aria-label', txt.slice(0, 60));
    }
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', enhanceA11y, { once: true });
  } else {
    enhanceA11y();
  }
})();

(function(){
  function syncVis() {
    document.body.classList.toggle('app-hidden', document.hidden);
  }
  document.addEventListener('visibilitychange', syncVis, { passive: true });
  syncVis();
})();

/* MUSICA v11.23: 1:1 pull-to-dismiss swipe on ALL 12 modal sheets */
(function initModalSheetSwipes() {
  const THRESHOLD_PX = 84;
  const VELOCITY_CLOSE = 0.42; // px/ms

  function setupSheet(sheet) {
    if (!sheet || sheet._v1154Swipe) return;
    sheet._v1154Swipe = true;

    let dragging = false;
    let decided = false;
    let canDrag = false;
    let startX = 0;
    let startY = 0;
    let sheetTop = 0;
    let inTopHandle = false;
    let dy = 0;
    let prevY = 0;
    let prevT = 0;
    let velY = 0;
    let rafId = 0;
    const bd = document.getElementById('backdrop');

    const getScroller = () => sheet.querySelector('.sheet-body') || sheet;

    const applyFrame = () => {
      rafId = 0;
      if (!dragging) return;
      sheet.style.transform = `translate3d(0, ${dy}px, 0)`;
      if (bd) {
        const progress = Math.min(1, dy / 340);
        bd.style.opacity = String((1 - progress * 0.65).toFixed(3));
      }
    };

    sheet.addEventListener('touchstart', (e) => {
      if (!sheet.classList.contains('open') || e.touches.length !== 1) return;
      const t = e.target;
      if (t.closest('input, select, textarea, .modal-head button')) { canDrag = false; return; }

      const touch = e.touches[0];
      sheetTop = sheet.getBoundingClientRect().top;
      inTopHandle =
        !!t.closest('.sheet-chrome, .sheet-grabber, .modal-head') ||
        (touch.clientY - sheetTop) <= 56;

      const scroller = getScroller();
      const atTop = !scroller || scroller.scrollTop <= 1;

      canDrag = inTopHandle || atTop;
      if (!canDrag) return;

      startX = touch.clientX;
      startY = touch.clientY;
      prevY = touch.clientY;
      prevT = performance.now();
      velY = 0;
      dy = 0;
      decided = false;
      dragging = false;
    }, { passive: true });

    sheet.addEventListener('touchmove', (e) => {
      if (!canDrag || !sheet.classList.contains('open') || e.touches.length !== 1) return;
      const touch = e.touches[0];
      const moveY = touch.clientY - startY;
      const moveX = touch.clientX - startX;

      if (!decided) {
        if (Math.abs(moveY) < 7 && Math.abs(moveX) < 7) return;
        // Abort if horizontal swipe or scrolling down inside sheet
        if (moveY <= 0 || Math.abs(moveX) > Math.abs(moveY) * 1.1) {
          canDrag = false;
          return;
        }
        const scroller = getScroller();
        if (!inTopHandle && scroller && scroller.scrollTop > 1) {
          canDrag = false;
          return;
        }
        decided = true;
        dragging = true;
        sheet.classList.add('is-dragging');
        if (bd) bd.classList.add('is-dragging');
      }

      if (!dragging) return;
      if (e.cancelable) e.preventDefault();

      const now = performance.now();
      const dt = now - prevT;
      if (dt > 0) {
        const instV = (touch.clientY - prevY) / dt;
        velY = velY * 0.4 + instV * 0.6;
        prevY = touch.clientY;
        prevT = now;
      }

      dy = Math.max(0, moveY);
      if (!rafId) rafId = requestAnimationFrame(applyFrame);
    }, { passive: false });

    function finishDrag() {
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      if (!dragging) { canDrag = false; decided = false; return; }

      const shouldClose = dy > THRESHOLD_PX || (dy > 28 && velY > VELOCITY_CLOSE);

      dragging = false;
      decided = false;
      canDrag = false;

      sheet.classList.remove('is-dragging');
      if (bd) bd.classList.remove('is-dragging');

      // Force style flush so spring-back / close transition runs smoothly
      if (shouldClose && typeof closeModal === 'function') {
        sheet.style.transform = '';
        if (bd) bd.style.opacity = '';
        closeModal(sheet.id);
      } else {
        requestAnimationFrame(() => {
          sheet.style.transform = '';
          if (bd) bd.style.opacity = '';
        });
      }
    }

    sheet.addEventListener('touchend', finishDrag, { passive: true });
    sheet.addEventListener('touchcancel', finishDrag, { passive: true });
  }

  document.querySelectorAll('.modal-sheet').forEach(setupSheet);
})();

/* === v11.25: 44px Invisible Seek Bar Scrubbing + Dock Scroll Lock === */
(function initSeekTouchZone() {
  const zone = $('seekTouchZone');
  const range = $('seekRange');
  if (!zone || !range) return;
  let dragging = false;
  const applyFromClientX = (clientX, commit) => {
    const rect = zone.getBoundingClientRect();
    if (!rect.width) return;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const val = Math.round(ratio * 1000);
    range.value = String(val);
    range.style.setProperty('--pct', (ratio * 100).toFixed(2) + '%');
    if (isFinite(audio.duration) && audio.duration > 0) {
      const target = ratio * audio.duration;
      if ($('elapsedTime')) $('elapsedTime').textContent = fmtTime(target);
      if ($('remainTime')) $('remainTime').textContent = '−' + fmtTime(Math.max(0, audio.duration - target));
      if (commit) audio.currentTime = target;
    }
    range.dispatchEvent(new Event(commit ? 'change' : 'input', { bubbles: true }));
  };
  zone.addEventListener('touchstart', (e) => {
    if (!e.touches.length) return;
    dragging = true;
    zone.classList.add('seeking');
    e.stopPropagation();
    e.preventDefault();
    applyFromClientX(e.touches[0].clientX, false);
  }, { passive: false });
  zone.addEventListener('touchmove', (e) => {
    if (!dragging || !e.touches.length) return;
    e.stopPropagation();
    e.preventDefault();
    applyFromClientX(e.touches[0].clientX, false);
  }, { passive: false });
  const endTouch = (e) => {
    if (!dragging) return;
    dragging = false;
    zone.classList.remove('seeking');
    const x = (e.changedTouches && e.changedTouches[0]) ? e.changedTouches[0].clientX : null;
    if (x !== null) applyFromClientX(x, true);
  };
  zone.addEventListener('touchend', endTouch, { passive: true });
  zone.addEventListener('touchcancel', endTouch, { passive: true });

  // Desktop / mouse support
  let mouseDown = false;
  zone.addEventListener('mousedown', (e) => {
    mouseDown = true;
    zone.classList.add('seeking');
    e.preventDefault();
    applyFromClientX(e.clientX, false);
  });
  window.addEventListener('mousemove', (e) => {
    if (!mouseDown) return;
    applyFromClientX(e.clientX, false);
  });
  window.addEventListener('mouseup', (e) => {
    if (!mouseDown) return;
    mouseDown = false;
    zone.classList.remove('seeking');
    applyFromClientX(e.clientX, true);
  });
})();

// Strictly prevent page scrolling when touching/dragging bottom dock pill or buttons inside it
(function lockUiTouchScroll() {
  const selector = [
    '.tabbar', '.dock-orb-btn',
    '.ios-nav-toolbar', '.lib-sub-toolbar', '.topbar', '.topbar-center',
    '.circle-btn', '.back-btn'
  ].join(', ');
  document.addEventListener('touchmove', (e) => {
    if (!e.target || !e.target.closest) return;
    if (document.body.classList.contains('dock-collapsed') && e.target.closest('.tabbar')) return;
    if (e.target.closest(selector)) {
      e.preventDefault();
    }
  }, { passive: false });
})();

// Scroll-triggered full-width frosted blur header backdrop (v11.43 - capture phase)
(function initScrollTopBlur() {
  const el = document.getElementById('scrollTopBlur');
  if (!el) return;
  let ticking = false;
  let lastTarget = null;
  const getScrollY = (t) => {
    if (t && t !== document && t !== window && typeof t.scrollTop === 'number') {
      return Math.max(t.scrollTop, window.scrollY || 0, document.documentElement.scrollTop || 0, document.body.scrollTop || 0);
    }
    const app = document.querySelector('main.app');
    return Math.max(
      window.scrollY || 0,
      document.documentElement.scrollTop || 0,
      document.body.scrollTop || 0,
      app ? app.scrollTop : 0
    );
  };
  const update = () => {
    el.classList.toggle('visible', getScrollY(lastTarget) > 8);
    ticking = false;
  };
  const onScroll = (e) => {
    const t = e && e.target;
    if (t && t.closest && t.closest('.modal-sheet, .player-sheet')) return;
    lastTarget = t;
    if (!ticking) { ticking = true; requestAnimationFrame(update); }
  };
  document.addEventListener('scroll', onScroll, { passive: true, capture: true });
  window.addEventListener('scroll', onScroll, { passive: true });
  document.addEventListener('click', (e) => {
    if (e.target.closest('.tab-btn, #libBack, #searchBack, [data-open-pl], [data-open-cat], [data-genre]')) {
      lastTarget = null;
      setTimeout(update, 60);
    }
  }, true);
  update();
})();




(function initExtraTabSetting() {
  const sel = $('extraTabSelect');
  if (sel) sel.addEventListener('change', (e) => applyExtraTab(e.target.value));
  applyExtraTab(localStorage.getItem('musica_extra_tab') || 'none');
})();

/* MUSICA v11.97: Tap top status-bar / Dynamic Island zone to scroll smoothly to top */
(function initTopStatusTapScroll() {
  const anchor = document.querySelector('.top-status-anchor');
  if (!anchor) return;
  const scrollToTop = () => {
    if (document.body.classList.contains('sheet-open')) return;
    const pSheet = $('playerSheet');
    if (pSheet && pSheet.classList.contains('open')) return;
    const appEl = document.querySelector('main.app');
    const curY = Math.max(appEl ? appEl.scrollTop : 0, window.scrollY || 0, document.documentElement.scrollTop || 0);
    if (curY <= 2) return;
    if (appEl) appEl.scrollTo({ top: 0, behavior: 'smooth' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  anchor.addEventListener('click', scrollToTop, { passive: true });
})();
