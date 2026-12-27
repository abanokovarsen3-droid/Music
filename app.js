(function () {
  'use strict';

  var STORE_KEY = 'musica_v14_step1_store';
  function safeGetStorage(key, fallback) {
    try {
      var val = safeGetStorage(key);
      return val === null ? (fallback === undefined ? null : fallback) : val;
    } catch (e) {
      return fallback === undefined ? null : fallback;
    }
  }
  function safeSetStorage(key, value) {
    try {
      safeSetStorage(key, value);
      return true;
    } catch (e) {
      return false;
    }
  }
  var state = loadStore();
  var libSortMode = safeGetStorage('musica_v14_sort_mode', 'newest');
  var activeTab = 'home';
  var tabScrollPos = { home: 0, library: 0, search: 0, favorites: 0, playlists: 0 };
  var activeLibSection = null;
  var activeSearchSub = null;
  var sortAsc = true;
  var audioEl = document.getElementById('audio');
  var blobUrls = {};
  var currentTrackId = null;
  var isPlaying = false;

  function loadStore() {
    try {
      var raw = safeGetStorage(STORE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return { tracks: [], playlists: [] };
  }

  /* =========================================================
     CORE PACKAGE (ported from MUSICA v13.8):
     1) IndexedDB v3 (audio + covers stores, persistent offline)
     2) ID3v2.3/v2.4 & M4A tag + embedded cover art parser
     3) MediaSession API (Lock Screen / Dynamic Island / Headsets)
     ========================================================= */
  var IDB_NAME = 'musica_v14_db';
  var IDB_VER = 3;
  var _idb = null;
  var _idbReady = null;
  var _msCoverObjUrl = null;
  var _audioMemAvailable = new Set();

  function openV14DB() {
    if (_idbReady) return _idbReady;
    if (!('indexedDB' in window)) return Promise.resolve(null);
    _idbReady = new Promise(function (resolve) {
      try {
        var req = indexedDB.open(IDB_NAME, IDB_VER);
        req.onupgradeneeded = function (e) {
          var db = e.target.result;
          if (!db.objectStoreNames.contains('audio')) db.createObjectStore('audio', { keyPath: 'id' });
          if (!db.objectStoreNames.contains('covers')) db.createObjectStore('covers', { keyPath: 'id' });
          if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'id' });
        };
        req.onsuccess = function () {
          _idb = req.result;
          _idb.onversionchange = function () { try { _idb.close(); } catch (e) {} };
          resolve(_idb);
        };
        req.onerror = function () { resolve(null); };
        req.onblocked = function () { resolve(null); };
      } catch (e) { resolve(null); }
    });
    return _idbReady;
  }

  function idbPutRecord(storeName, obj) {
    return openV14DB().then(function (db) {
      if (!db) return false;
      return new Promise(function (res) {
        try {
          var tx = db.transaction(storeName, 'readwrite');
          tx.objectStore(storeName).put(obj);
          tx.oncomplete = function () { res(true); };
          tx.onerror = function () {
            var err = tx.error;
            if (err && (err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED')) {
              try {
                if (typeof toast === 'function') toast('Недостаточно места в хранилище браузера');
              } catch (e) {}
            }
            res(false);
          };
        } catch (e) { res(false); }
      });
    });
  }

  function idbGetRecord(storeName, key) {
    return openV14DB().then(function (db) {
      if (!db) return null;
      return new Promise(function (res) {
        try {
          var req = db.transaction(storeName, 'readonly').objectStore(storeName).get(key);
          req.onsuccess = function () { res(req.result || null); };
          req.onerror = function () { res(null); };
        } catch (e) { res(null); }
      });
    });
  }

  function idbDelRecord(storeName, key) {
    return openV14DB().then(function (db) {
      if (!db) return false;
      return new Promise(function (res) {
        try {
          var tx = db.transaction(storeName, 'readwrite');
          tx.objectStore(storeName).delete(key);
          tx.oncomplete = function () { res(true); };
          tx.onerror = function () { res(false); };
        } catch (e) { res(false); }
      });
    });
  }

  function idbClearStore(storeName) {
    return openV14DB().then(function (db) {
      if (!db) return false;
      return new Promise(function (res) {
        try {
          var tx = db.transaction(storeName, 'readwrite');
          tx.objectStore(storeName).clear();
          tx.oncomplete = function () { res(true); };
          tx.onerror = function () { res(false); };
        } catch (e) { res(false); }
      });
    });
  }

  function idbGetAllRecords(storeName) {
    return openV14DB().then(function (db) {
      if (!db) return [];
      return new Promise(function (res) {
        try {
          var req = db.transaction(storeName, 'readonly').objectStore(storeName).getAll();
          req.onsuccess = function () { res(req.result || []); };
          req.onerror = function () { res([]); };
        } catch (e) { res([]); }
      });
    });
  }

  function ensureTrackBlobUrl(id) {
    if (blobUrls[id]) return Promise.resolve(blobUrls[id]);
    return idbGetRecord('audio', id).then(function (rec) {
      if (!rec) return null;
      var blob = null;
      if (rec.buffer) blob = new Blob([rec.buffer], { type: rec.mime || 'audio/mpeg' });
      else if (rec.blob) blob = rec.blob;
      if (!blob) return null;
      try {
        blobUrls[id] = URL.createObjectURL(blob);
        _audioMemAvailable.add(id);
        return blobUrls[id];
      } catch (e) { return null; }
    });
  }

  function hydrateFromIDB() {
    openV14DB().then(function (db) {
      if (!db) return;
      idbGetAllRecords('covers').then(function (covers) {
        if (!covers || !covers.length) return;
        var map = {};
        covers.forEach(function (c) { if (c && c.id && c.dataUrl) map[c.id] = c.dataUrl; });
        var changed = false;
        state.tracks.forEach(function (tr) {
          if (map[tr.id] && tr.cover !== map[tr.id]) {
            tr.cover = map[tr.id];
            changed = true;
          }
        });
        if (changed) {
          try { renderAll(); renderMpState(); renderPlayerSheet(); } catch (e) {}
        }
      });
      try {
        var req = db.transaction('audio', 'readonly').objectStore('audio').getAllKeys();
        req.onsuccess = function () {
          (req.result || []).forEach(function (k) { _audioMemAvailable.add(k); });
        };
      } catch (e) {}
    });
  }

  function saveStore() {
    try {
      safeSetStorage(STORE_KEY, JSON.stringify(state));
      return true;
    } catch (e) {
      try {
        var slim = {
          tracks: state.tracks.map(function (tr) {
            var copy = Object.assign({}, tr);
            if (copy.cover && copy.cover.length > 5000) delete copy.cover;
            return copy;
          }),
          playlists: state.playlists
        };
        safeSetStorage(STORE_KEY, JSON.stringify(slim));
        return true;
      } catch (e2) { return false; }
    }
  }

  /* Pure-JS offline ID3v2.3/v2.4 & M4A tag + cover art parser */
  async function readM4ATags(file) {
    var out = {};
    try {
      var ab = await file.slice(0, Math.min(file.size, 2 * 1024 * 1024)).arrayBuffer();
      var u = new Uint8Array(ab);
      var dec = new TextDecoder('utf-8', { fatal: false });
      function findAtom(nameBytes, start, end) {
        for (var i = start; i + 8 <= end; i++) {
          if (u[i+4] === nameBytes[0] && u[i+5] === nameBytes[1] && u[i+6] === nameBytes[2] && u[i+7] === nameBytes[3]) {
            var sz = ((u[i] << 24) | (u[i+1] << 16) | (u[i+2] << 8) | u[i+3]) >>> 0;
            if (sz >= 8 && i + sz <= u.length) return { pos: i, size: sz };
          }
        }
        return null;
      }
      function readTextAtom(tag, is, ie) {
        var a = findAtom(tag, is, ie);
        if (!a) return '';
        var d = findAtom([0x64,0x61,0x74,0x61], a.pos + 8, a.pos + a.size);
        if (!d || d.size <= 16) return '';
        return dec.decode(u.subarray(d.pos + 16, d.pos + d.size)).trim();
      }
      var ilst = findAtom([0x69,0x6c,0x73,0x74], 0, u.length);
      if (!ilst) return out;
      var is = ilst.pos + 8, ie = ilst.pos + ilst.size;
      out.title = readTextAtom([0xa9,0x6e,0x61,0x6d], is, ie);
      out.artist = readTextAtom([0xa9,0x41,0x52,0x54], is, ie);
      out.album = readTextAtom([0xa9,0x61,0x6c,0x62], is, ie);
      var covr = findAtom([0x63,0x6f,0x76,0x72], is, ie);
      if (covr) {
        var d = findAtom([0x64,0x61,0x74,0x61], covr.pos + 8, covr.pos + covr.size);
        if (d && d.size > 16) {
          var typeFlag = u[d.pos + 11];
          var mime = typeFlag === 14 ? 'image/png' : 'image/jpeg';
          out.coverBlob = new Blob([u.subarray(d.pos + 16, d.pos + d.size)], { type: mime });
        }
      }
    } catch (e) {}
    return out;
  }

  async function readID3(file) {
    var out = {};
    try {
      var slice = await file.slice(0, Math.min(file.size, 2 * 1024 * 1024)).arrayBuffer();
      var u = new Uint8Array(slice);
      if (u.length < 10 || u[0] !== 0x49 || u[1] !== 0x44 || u[2] !== 0x33) return out;
      var ver = u[3];
      if (ver !== 3 && ver !== 4) return out;
      var tagSize = ((u[6] & 0x7f) << 21) | ((u[7] & 0x7f) << 14) | ((u[8] & 0x7f) << 7) | (u[9] & 0x7f);
      var limit = Math.min(u.length, 10 + tagSize);
      var pos = 10;
      if ((u[5] & 0x40) && pos + 4 <= limit) {
        var extSize = ver === 4
          ? (((u[pos] & 0x7f) << 21) | ((u[pos+1] & 0x7f) << 14) | ((u[pos+2] & 0x7f) << 7) | (u[pos+3] & 0x7f))
          : ((u[pos] << 24) | (u[pos+1] << 16) | (u[pos+2] << 8) | u[pos+3]) + 4;
        pos += extSize;
      }
      function decodeText(bytes) {
        if (!bytes.length) return '';
        var enc = bytes[0], data = bytes.subarray(1);
        try {
          if (enc === 0) return new TextDecoder('iso-8859-1').decode(data).replace(/\0+$/, '').trim();
          if (enc === 1) return new TextDecoder('utf-16').decode(data).replace(/\0+$/, '').trim();
          if (enc === 2) return new TextDecoder('utf-16be').decode(data).replace(/\0+$/, '').trim();
          return new TextDecoder('utf-8').decode(data).replace(/\0+$/, '').trim();
        } catch (e) {
          return new TextDecoder('utf-8', { fatal: false }).decode(data).replace(/\0+$/, '').trim();
        }
      }
      while (pos + 10 <= limit) {
        var id = String.fromCharCode(u[pos], u[pos+1], u[pos+2], u[pos+3]);
        if (!/^[A-Z0-9]{4}$/.test(id)) break;
        var size = ver === 4
          ? (((u[pos+4] & 0x7f) << 21) | ((u[pos+5] & 0x7f) << 14) | ((u[pos+6] & 0x7f) << 7) | (u[pos+7] & 0x7f))
          : ((u[pos+4] << 24) | (u[pos+5] << 16) | (u[pos+6] << 8) | u[pos+7]);
        if (size <= 0 || pos + 10 + size > limit) break;
        var frame = u.subarray(pos + 10, pos + 10 + size);
        if (id === 'TIT2') out.title = decodeText(frame);
        else if (id === 'TPE1') out.artist = decodeText(frame);
        else if (id === 'TALB') out.album = decodeText(frame);
        else if (id === 'TCON') out.genre = decodeText(frame).replace(/^\(\d+\)\s*/, '');
        else if (id === 'APIC' && !out.coverBlob) {
          var enc = frame[0], p = 1;
          while (p < frame.length && frame[p] !== 0) p++;
          var mime = new TextDecoder('ascii').decode(frame.subarray(1, p)) || 'image/jpeg';
          p += 2;
          if (enc === 1 || enc === 2) {
            while (p + 1 < frame.length && !(frame[p] === 0 && frame[p+1] === 0)) p += 2;
            p += 2;
          } else {
            while (p < frame.length && frame[p] !== 0) p++;
            p += 1;
          }
          if (p < frame.length) {
            out.coverBlob = new Blob([frame.subarray(p)], { type: mime.indexOf('image/') === 0 ? mime : 'image/jpeg' });
          }
        }
        pos += 10 + size;
      }
    } catch (e) {}
    return out;
  }

  function blobToCoverDataUrl(blob, maxDim) {
    maxDim = maxDim || 600;
    return new Promise(function (resolve) {
      try {
        var objUrl = URL.createObjectURL(blob);
        var img = new Image();
        img.onload = function () {
          try {
            var w = img.naturalWidth || img.width;
            var h = img.naturalHeight || img.height;
            if (w > maxDim || h > maxDim) {
              var scale = maxDim / Math.max(w, h);
              w = Math.round(w * scale);
              h = Math.round(h * scale);
            }
            var c = document.createElement('canvas');
            c.width = w; c.height = h;
            c.getContext('2d').drawImage(img, 0, 0, w, h);
            URL.revokeObjectURL(objUrl);
            resolve(c.toDataURL('image/jpeg', 0.84));
          } catch (e) { URL.revokeObjectURL(objUrl); resolve(null); }
        };
        img.onerror = function () { URL.revokeObjectURL(objUrl); resolve(null); };
        img.src = objUrl;
      } catch (e) { resolve(null); }
    });
  }

  /* MediaSession API (Lock Screen / Dynamic Island / Headsets) */
  function dataUrlToBlobSafe(dataUrl) {
    var parts = dataUrl.split(',');
    var mimeMatch = parts[0].match(/:(.*?);/);
    var mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
    var bin = atob(parts[1] || '');
    var arr = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: mime });
  }

  function updateMediaSession(tr) {
    if (!('mediaSession' in navigator) || !tr) return;
    try {
      if (_msCoverObjUrl) { URL.revokeObjectURL(_msCoverObjUrl); _msCoverObjUrl = null; }
      var artwork = [];
      if (tr.cover) {
        var artSrc = tr.cover;
        var artType = 'image/jpeg';
        if (tr.cover.indexOf('data:') === 0) {
          _msCoverObjUrl = URL.createObjectURL(dataUrlToBlobSafe(tr.cover));
          artSrc = _msCoverObjUrl;
          artType = tr.cover.indexOf('data:image/png') === 0 ? 'image/png' : 'image/jpeg';
        }
        artwork = [
          { src: artSrc, sizes: '512x512', type: artType },
          { src: artSrc, sizes: '192x192', type: artType }
        ];
      }
      navigator.mediaSession.metadata = new MediaMetadata({
        title: tr.title || 'Без названия',
        artist: tr.artist || 'Неизвестный исполнитель',
        album: tr.album || 'Музыка',
        artwork: artwork
      });
      navigator.mediaSession.setActionHandler('play', function () {
        if (!isPlaying) togglePlay();
        syncMediaPosition();
      });
      navigator.mediaSession.setActionHandler('pause', function () {
        if (isPlaying) togglePlay();
        syncMediaPosition();
      });
      navigator.mediaSession.setActionHandler('previoustrack', function () {
        if (!state.tracks.length) return;
        if (audioEl && audioEl.currentTime > 3) { audioEl.currentTime = 0; syncMediaPosition(); return; }
        var idx = state.tracks.findIndex(function (t) { return t.id === currentTrackId; });
        var prev = state.tracks[(idx - 1 + state.tracks.length) % state.tracks.length];
        if (prev) playTrackById(prev.id);
      });
      navigator.mediaSession.setActionHandler('nexttrack', function () {
        playNext(false);
      });
      navigator.mediaSession.setActionHandler('seekto', function (d) {
        if (d && d.seekTime != null && audioEl && isFinite(audioEl.duration)) {
          audioEl.currentTime = d.seekTime;
          syncMediaPosition();
        }
      });
      navigator.mediaSession.setActionHandler('seekbackward', function (d) {
        if (audioEl) { audioEl.currentTime = Math.max(0, audioEl.currentTime - (d && d.seekOffset || 15)); syncMediaPosition(); }
      });
      navigator.mediaSession.setActionHandler('seekforward', function (d) {
        if (audioEl && isFinite(audioEl.duration)) { audioEl.currentTime = Math.min(audioEl.duration, audioEl.currentTime + (d && d.seekOffset || 15)); syncMediaPosition(); }
      });
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
    } catch (e) {}
  }

  function syncMediaPosition() {
    if (!('mediaSession' in navigator) || !navigator.mediaSession.setPositionState) return;
    if (!audioEl || !isFinite(audioEl.duration) || audioEl.duration <= 0) return;
    try {
      navigator.mediaSession.setPositionState({
        duration: audioEl.duration,
        playbackRate: audioEl.playbackRate || 1,
        position: Math.max(0, Math.min(audioEl.currentTime || 0, audioEl.duration))
      });
    } catch (e) {}
  }


  /* Liquid Glass Engine Setup */
  var api = window.LiquidGlassHQ;
  if (!api) return;
  var engine = api.theEngine();
  var toastTimer = null;

  var _toastGlassMounted = false;
  function ensureToastGlass() {
    if (_toastGlassMounted) return;
    var el = document.getElementById('toast');
    if (!el || !api || typeof api.glass !== 'function') return;
    _toastGlassMounted = true;
    var g = api.glass(el, {
      radius: 'capsule',
      material: safeGetStorage('musica_v14_glass_preset') || 'headerFrost',
      appearance: currentTheme()
    });
    glassHandles.push({ handle: g, radius: 'capsule' });
  }
  function toast(msg) {
    var el = document.getElementById('toast');
    if (!el) return;
    var txt = el.querySelector('.toast-txt');
    if (!txt) {
      txt = document.createElement('span');
      txt.className = 'toast-txt';
      el.appendChild(txt);
    }
    txt.textContent = msg;
    ensureToastGlass();
    el.classList.add('show');
    try { if (engine && engine.invalidate) engine.invalidate(); } catch (e) {}
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 1600);
  }

  function currentTheme() {
    return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
  }

  api.setGlassBackdrop(currentTheme() === 'light' ? '#f4f4f7' : '#000000');

  function currentGlassMaterial() {
    var p = safeGetStorage('musica_v14_glass_preset') || 'headerFrost';
    return (p === 'headerFrost' || p === 'regular') ? p : 'headerFrost';
  }
  var glassHandles = [];
  var _headerOrbIds = { morphLeftBack: 1, morphRightMain: 1, morphRightMore: 1 };
  function mount(el) {
    if (!el) return null;
    var isHdr = !!(el.id && _headerOrbIds[el.id]);
    var g = api.glass(el, {
      radius: 'capsule',
      material: currentGlassMaterial(),
      appearance: currentTheme(),
      interactive: true,
    });
    glassHandles.push({ handle: g, radius: 'capsule', isHeaderOrb: isHdr });
    return g;
  }

  mount(document.getElementById('morphLeftBack'));
  mount(document.getElementById('morphRightMain'));
  mount(document.getElementById('morphRightMore'));
  mount(document.getElementById('miniPlayer'));
  mount(document.getElementById('colTabBtn'));
  mount(document.getElementById('colMiniPill'));
  mount(document.getElementById('colSearchBtn'));
  var _searchGlassMounted = false;
  function ensureSearchGlass() {
    if (_searchGlassMounted) return;
    _searchGlassMounted = true;
    mount(document.getElementById('lgSearchPill'));
    mount(document.getElementById('lgSearchCancel'));
    api.refreshGlass();
    if (engine && engine.wake) engine.wake();
  }

  /* Official Lab TabsMotion bottom bar */
  var bar = document.getElementById('tabBar');
  var btns = Array.prototype.slice.call(bar.querySelectorAll(':scope > .tabbtn'));
  bar.setAttribute('data-lg-tabbar', '');

  var tPill = document.createElement('div');
  tPill.setAttribute('data-lg-pill', '');
  var tRow = document.createElement('div');
  tRow.setAttribute('data-lg-tabs', '');
  btns.forEach(function (b) {
    b.setAttribute('data-lg-tab', '');
    tRow.appendChild(b);
  });
  var tTinted = document.createElement('div');
  tTinted.setAttribute('data-lg-tabs', 'tinted');
  var copies = btns.map(function (b) {
    var c = b.cloneNode(true);
    c.setAttribute('tabindex', '-1');
    c.setAttribute('aria-hidden', 'true');
    tTinted.appendChild(c);
    return c;
  });
  bar.appendChild(tPill);
  bar.appendChild(tRow);
  bar.appendChild(tTinted);

  var tabSurface = engine.add(bar, { radius: 'capsule', material: 'headerFrost', appearance: currentTheme() });
  glassHandles.push({ handle: { update: function (n) { tabSurface.options = n; engine.invalidate(); } }, radius: 'capsule' });

  var navHeader = document.getElementById('navHeader');
  var navCompactTitle = document.getElementById('navCompactTitle');
  var views = {
    home: document.getElementById('view-home'),
    library: document.getElementById('view-library'),
    search: document.getElementById('view-search')
  };

  var _morphRaf = 0;
  function pulseMorphGlass(durationMs) {
    cancelAnimationFrame(_morphRaf);
    if (engine && engine.invalidate) engine.invalidate();
    var t0 = performance.now();
    function tick(now) {
      if (engine && engine.wake) engine.wake();
      if (now - t0 < durationMs) {
        _morphRaf = requestAnimationFrame(tick);
      } else if (engine && engine.invalidate) {
        try { engine.invalidate(); } catch (e) {}
      }
    }
    _morphRaf = requestAnimationFrame(tick);
  }

  var _hdrDriveStops = [];
  var _hdrDriveTimer = 0;
  function driveHeaderMorph(ms) {
    clearTimeout(_hdrDriveTimer);
    if (_hdrDriveStops.length) {
      _hdrDriveStops.forEach(function (fn) { try { fn(); } catch (e) {} });
      _hdrDriveStops = [];
    }
    if (engine && typeof engine.drive === 'function') {
      ['morphLeftBack', 'morphRightMain', 'morphRightMore'].forEach(function (id) {
        var el = document.getElementById(id);
        if (el) _hdrDriveStops.push(engine.drive(el));
      });
    }
    _hdrDriveTimer = setTimeout(function () {
      _hdrDriveStops.forEach(function (fn) { try { fn(); } catch (e) {} });
      _hdrDriveStops = [];
      try { if (engine && engine.invalidate) engine.invalidate(); } catch (e) {}
    }, ms || 440);
  }

  function syncHeader(headerState, compactTitle) {
    var prevHdr = navHeader.getAttribute('data-hdr');
    var fromSearchSub = (prevHdr === 'searchSub' && headerState !== 'searchSub');
    if (fromSearchSub) {
      navHeader.classList.add('hdr-no-anim');
      navHeader.setAttribute('data-hdr', headerState);
      navCompactTitle.textContent = compactTitle;
      void navHeader.offsetWidth;
      try { if (engine && engine.invalidate) engine.invalidate(); } catch (e) {}
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          navHeader.classList.remove('hdr-no-anim');
        });
      });
      return;
    }
    navHeader.setAttribute('data-hdr', headerState);
    navCompactTitle.textContent = compactTitle;
    driveHeaderMorph(460);
    pulseMorphGlass(460);
  }

  function showTab(tabKey) {
    if (tabKey === 'favorites' || tabKey === 'playlists') {
      activeTab = tabKey;
      Object.keys(views).forEach(function (k) {
        views[k].classList.toggle('active', k === 'library');
      });
      btns.forEach(function (b, i) {
        var on = b.dataset.tab === tabKey;
        b.classList.toggle('active', on);
        if (copies[i]) copies[i].classList.toggle('active', on);
      });
      openLibSub(tabKey);
      window.scrollTo({ top: 0 });
      return;
    }
    if (activeTab === tabKey) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      tabScrollPos[tabKey] = 0;
      return;
    }
    tabScrollPos[activeTab] = window.scrollY || document.documentElement.scrollTop || 0;
    activeTab = tabKey;
    activeLibSection = null;
    activeSearchSub = null;
    if (navHeader) navHeader.classList.remove('lib-no-add');
    document.getElementById('libMain').style.display = '';
    document.getElementById('libSub').classList.remove('active');
    document.getElementById('searchMain').style.display = '';
    document.getElementById('searchSub').classList.remove('active');

    Object.keys(views).forEach(function (k) {
      views[k].classList.toggle('active', k === tabKey);
    });
    btns.forEach(function (b) {
      b.classList.toggle('active', b.dataset.tab === tabKey);
    });
    var names = { home: 'Главная', library: 'Медиатека', search: 'Поиск' };
    navHeader.classList.remove('is-scrolled');
    syncHeader(tabKey, names[tabKey] || 'Главная');
    if (tabKey === 'search') { ensureSearchGlass(); }
    var restoreY = tabScrollPos[tabKey] || 0;
    requestAnimationFrame(function () {
      window.scrollTo({ top: restoreY, behavior: 'instant' });
      if (typeof updateEdgeBlur === "function") updateEdgeBlur();
      forceGlassNow();
    });
    requestAnimationFrame(forceGlassNow);
    pulseMorphGlass(380);
    renderAll(); if (typeof playerSheet !== "undefined" && playerSheet.classList.contains("open")) renderPlayerSheet();
  }

  var tabMotion = new api.TabsMotion(
    engine,
    function (glow) { tabSurface.glow = glow; },
    { control: bar, pill: tPill, row: tRow, tinted: tTinted },
    function (idx) { showTab(btns[idx].dataset.tab); }
  );

  var _extraBtn = null, _extraCopy = null;
  var _tabbarDock = document.querySelector('.tabbar-dock');
  function applyExtraTab(mode) {
    if (_extraBtn && _extraBtn.parentNode) _extraBtn.parentNode.removeChild(_extraBtn);
    if (_extraCopy && _extraCopy.parentNode) _extraCopy.parentNode.removeChild(_extraCopy);
    _extraBtn = null;
    _extraCopy = null;
    btns = btns.filter(function (b) { return b.dataset.extraTab !== '1'; });
    copies = copies.filter(function (c) { return c.dataset.extraTab !== '1'; });

    if (mode === 'favorites' || mode === 'playlists') {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tabbtn';
      btn.dataset.tab = mode;
      btn.dataset.extraTab = '1';
      btn.setAttribute('data-lg-tab', '');
      if (mode === 'favorites') {
        btn.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 20.6l-1.45-1.32C5.4 14.66 2 11.58 2 7.8 2 4.72 4.42 2.3 7.5 2.3c1.74 0 3.41.81 4.5 2.09A5.99 5.99 0 0116.5 2.3C19.58 2.3 22 4.72 22 7.8c0 3.78-3.4 6.86-8.55 11.49L12 20.6z"/></svg><span>Любимое</span>';
      } else {
        btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><path d="M4 6h10M4 11h10M4 16h6M17 15V6l4-1"/><circle cx="15" cy="16" r="2.1"/></svg><span>Плейлисты</span>';
      }
      var copy = btn.cloneNode(true);
      copy.setAttribute('tabindex', '-1');
      copy.setAttribute('aria-hidden', 'true');
      var searchIdx = btns.findIndex(function (b) { return b.dataset.tab === 'search'; });
      if (searchIdx >= 0) {
        tRow.insertBefore(btn, btns[searchIdx]);
        tTinted.insertBefore(copy, copies[searchIdx]);
        btns.splice(searchIdx, 0, btn);
        copies.splice(searchIdx, 0, copy);
      } else {
        tRow.appendChild(btn);
        tTinted.appendChild(copy);
        btns.push(btn);
        copies.push(copy);
      }
      _extraBtn = btn;
      _extraCopy = copy;
      if (_tabbarDock) _tabbarDock.style.width = 'min(calc(100% - 28px), 360px)';
    } else {
      if (_tabbarDock) _tabbarDock.style.width = '';
      if (activeTab === 'favorites' || activeTab === 'playlists') {
        showTab('home');
        tabMotion.select(0);
      }
    }
    var curIdx = Math.max(0, btns.findIndex(function (b) { return b.dataset.tab === activeTab; }));
    requestAnimationFrame(function () {
      tabMotion.layout(btns, copies);
      tabMotion.select(curIdx);
      if (typeof tabMotion.warm === 'function') tabMotion.warm();
      engine.invalidate();
      if (engine && engine.wake) engine.wake();
    });
  }

  requestAnimationFrame(function () {
    tabMotion.layout(btns, copies);
    tabMotion.select(0);
    var savedExtra = safeGetStorage('musica_v14_extra_tab_val') || 'none';
    if (savedExtra !== 'none') applyExtraTab(savedExtra);
    if (typeof tabMotion.warm === 'function') tabMotion.warm();
    engine.invalidate();
    if (engine && engine.wake) engine.wake();
    if (engine && typeof engine.draw === 'function') {
      try { engine.draw(); } catch (e) {}
    }
  });

  /* Exact Lab #iosEdgeBlur smooth scroll blur + large title fade */
  var _edgeBlurEl = document.getElementById('iosEdgeBlur');
  var _edgeRaf = 0;
  var _headerHasBlurState = false;
  function syncHeaderOrbMaterial(hasBlur) {
    if (_headerHasBlurState === hasBlur) return;
    _headerHasBlurState = hasBlur;
    var wantMat = hasBlur ? 'headerFrost' : (typeof _activeGlassPreset === 'string' ? _activeGlassPreset : currentGlassMaterial());
    var theme = currentTheme();
    try {
      glassHandles.forEach(function (item) {
        if (item && item.isHeaderOrb && item.handle && item.handle.update) {
          item.handle.update({ appearance: theme, material: wantMat, radius: item.radius });
        }
      });
      if (engine && engine.invalidate) engine.invalidate();
      if (engine && engine.wake) engine.wake();
    } catch (e) {}
  }
  function updateEdgeBlur() {
    _edgeRaf = 0;
    var y = Math.max(0, window.scrollY || document.documentElement.scrollTop || 0);
    var p = Math.max(0, Math.min(1, y / 36));
    if (_edgeBlurEl) _edgeBlurEl.style.opacity = p.toFixed(3);
    var hasBlur = _headerHasBlurState ? (y > 4) : (y > 18);
    if (navHeader) {
      navHeader.classList.toggle('has-edge-blur', hasBlur);
      navHeader.classList.toggle('is-scrolled', y > 28);
    }
    syncHeaderOrbMaterial(hasBlur);
    var activeTitle = document.querySelector('.view.active .ios-large-title');
    if (activeTitle) {
      activeTitle.style.opacity = String(Math.max(0, 1 - y / 34).toFixed(3));
    }
  }
  window.addEventListener('scroll', function () {
    if (!_edgeRaf) _edgeRaf = requestAnimationFrame(updateEdgeBlur);
  }, { passive: true });
  updateEdgeBlur();

  /* Rendering helpers */
  function escapeHtml(s) {
    return String(s || '').replace(/[&<>"']/g, function (c) {
      return ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' })[c];
    });
  }

  function parseFileName(name) {
    var clean = name.replace(/\.[^.]+$/, '').replace(/_/g, ' ').trim();
    var parts = clean.split(/\s+[-–—]\s+/);
    if (parts.length >= 2) {
      return { artist: parts[0].trim(), title: parts.slice(1).join(' — ').trim() };
    }
    return { artist: 'Неизвестный автор', title: clean };
  }

  function renderTrackRows(list) {
    if (!list.length) {
      return '<div class="empty-state-center"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg><p>Треков пока нет. Добавь аудиофайлы через «+» на экране Медиатеки или Поиска.</p></div>';
    }
    var rows = list.map(function (tr) {
      var ch = (tr.title || '♪').charAt(0).toUpperCase();
      var artHtml = tr.cover
        ? '<img src="' + tr.cover + '" alt="" loading="lazy" decoding="async">'
        : escapeHtml(ch);
      return (
        '<div class="track-row ' + (tr.id === currentTrackId ? 'is-playing' : '') + '" data-tid="' + escapeHtml(tr.id) + '">' +
          '<div class="track-art">' + artHtml + '</div>' +
          '<div class="track-meta">' +
            '<div class="track-title">' + escapeHtml(tr.title) + '</div>' +
            '<div class="track-artist">' + escapeHtml(tr.artist) + '</div>' +
          '</div>' +
          '<button type="button" class="fav-btn ' + (tr.fav ? 'is-fav' : '') + '" data-fav="' + escapeHtml(tr.id) + '" aria-label="Любимое">' +
            '<svg viewBox="0 0 24 24" fill="' + (tr.fav ? 'currentColor' : 'none') + '" stroke="currentColor" stroke-width="2"><path d="M12 20.2c-.3 0-.6-.1-.85-.3C6.8 16.5 3.6 13.5 3.6 9.8 3.6 6.8 5.9 4.5 8.7 4.5c1.6 0 2.9.8 3.3 1.9.4-1.1 1.7-1.9 3.3-1.9 2.8 0 5.1 2.3 5.1 5.3 0 3.7-3.2 6.7-7.55 10.1-.25.2-.55.3-.85.3Z"/></svg>' +
          '</button>' +
          '<button type="button" class="track-more-btn" data-ctx-id="' + escapeHtml(tr.id) + '" aria-label="Ещё">' +
            '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5.5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="18.5" cy="12" r="1.8"/></svg>' +
          '</button>' +
        '</div>'
      );
    }).join('');
    return '<div class="track-list">' + rows + '</div>';
  }

  function bindTrackActions(container) {
    container.querySelectorAll('[data-fav]').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        var id = btn.dataset.fav;
        var tr = state.tracks.find(function (x) { return x.id === id; });
        if (!tr) return;
        tr.fav = !tr.fav;
        saveStore();
        renderAll();
      });
    });
    container.querySelectorAll('.track-row[data-tid]').forEach(function (row) {
      row.addEventListener('click', function () {
        playTrackById(row.dataset.tid);
      });
    });
  }

  var _mpCollapsed = false;
  function renderMpState() {
    var dock = document.getElementById('miniPlayerDock');
    var tr = state.tracks.find(function (x) { return x.id === currentTrackId; });
    var titleEl = document.getElementById('mpTitle');
    var artistEl = document.getElementById('mpArtist');
    var iconEl = document.getElementById('mpPlayIcon');
    var shouldShow = !!tr;
    var isCol = (typeof _mpCollapsed !== 'undefined' && _mpCollapsed);
    if (dock) dock.classList.toggle('is-hidden', !shouldShow || isCol);
    if (tr) {
      titleEl.textContent = tr.title;
      artistEl.textContent = tr.artist;
      var mpCov = document.getElementById('mpCover');
      if (mpCov) {
        if (tr.cover) {
          mpCov.innerHTML = '<img src="' + tr.cover + '" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:7px;display:block">';
        } else {
          mpCov.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M19 3v11.5a3.5 3.5 0 11-2-3.16V6.8l-8 1.6v8.1a3.5 3.5 0 11-2-3.16V6.2c0-.72.5-1.35 1.2-1.5l9.5-1.9A1.2 1.2 0 0119 3z"/></svg>';
        }
      }
    }
    var _playSvg = isPlaying
      ? '<rect x="6" y="4.5" width="4.2" height="15" rx="1.4"/><rect x="13.8" y="4.5" width="4.2" height="15" rx="1.4"/>'
      : '<path d="M8 5.14v13.72a1 1 0 001.52.85l11-6.86a1 1 0 000-1.7l-11-6.86A1 1 0 008 5.14z"/>';
    iconEl.innerHTML = _playSvg;
    var _colIcon = document.getElementById('colPlayIcon');
    if (_colIcon) _colIcon.innerHTML = _playSvg;
    var _colTitle = document.getElementById('colTitle');
    if (_colTitle && tr) _colTitle.textContent = tr.title;
    var _colCov = document.getElementById('colCover');
    if (_colCov && tr) {
      _colCov.innerHTML = tr.cover
        ? '<img src="' + tr.cover + '" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:7px;display:block">'
        : '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M19 3v11.5a3.5 3.5 0 11-2-3.16V6.8l-8 1.6v8.1a3.5 3.5 0 11-2-3.16V6.2c0-.72.5-1.35 1.2-1.5l9.5-1.9A1.2 1.2 0 0119 3z"/></svg>';
    }
    if (!shouldShow && typeof setMiniPlayerCollapsed === 'function') setMiniPlayerCollapsed(false);
  }

  function playTrackById(id) {
    var tr = state.tracks.find(function (x) { return x.id === id; });
    if (!tr) return;
    currentTrackId = tr.id;
    safeSetStorage('musica_v14_plays', String(parseInt(safeGetStorage('musica_v14_plays') || '0', 10) + 1));
    function _startUrl(u) {
      if (u && audioEl) {
        if (audioEl.src !== u) audioEl.src = u;
        audioEl.play().then(function () {
          isPlaying = true;
          renderMpState();
          updateMediaSession(tr);
          syncMediaPosition();
        }).catch(function () {
          isPlaying = true;
          renderMpState();
          updateMediaSession(tr);
        });
      } else {
        isPlaying = false;
        renderMpState();
        toast('Файл не найден — передобавьте трек');
      }
      renderAll();
    }
    var url = blobUrls[tr.id];
    if (url) {
      _startUrl(url);
    } else if (tr.streamUrl && !_audioMemAvailable.has(tr.id)) {
      _startUrl(tr.streamUrl);
    } else {
      ensureTrackBlobUrl(tr.id).then(function (u) {
        _startUrl(u || tr.streamUrl || '');
      });
    }
    updateMediaSession(tr);
    renderMpState();
    renderAll();
  }

  function togglePlay() {
    if (!state.tracks.length) {
      openAddMusicSheet();
      return;
    }
    if (!currentTrackId) {
      playTrackById(state.tracks[0].id);
      return;
    }
    if (isPlaying) {
      if (audioEl) audioEl.pause();
      isPlaying = false;
      if ('mediaSession' in navigator) try { navigator.mediaSession.playbackState = 'paused'; } catch (e) {}
      syncMediaPosition();
    } else {
      isPlaying = true;
      var url = blobUrls[currentTrackId];
      if (url && audioEl) {
        if (!audioEl.src || audioEl.src !== url) audioEl.src = url;
        audioEl.play().catch(function () {});
      } else {
        ensureTrackBlobUrl(currentTrackId).then(function (u) {
          if (u && audioEl) {
            if (!audioEl.src || audioEl.src !== u) audioEl.src = u;
            if (isPlaying) audioEl.play().catch(function () {});
          }
        });
      }
      if ('mediaSession' in navigator) try { navigator.mediaSession.playbackState = 'playing'; } catch (e) {}
      syncMediaPosition();
    }
    renderMpState();
  }

  function playNext(autoEnded) {
    if (!state.tracks.length) return;
    var idx = state.tracks.findIndex(function (x) { return x.id === currentTrackId; });
    if (autoEnded && repeatMode === 'one' && idx >= 0) {
      if (audioEl) { audioEl.currentTime = 0; audioEl.play().catch(function () {}); }
      return;
    }
    var nextIdx;
    if (isShuffle && state.tracks.length > 1) {
      do { nextIdx = Math.floor(Math.random() * state.tracks.length); } while (nextIdx === idx);
    } else if (autoEnded && repeatMode === 'off' && idx >= state.tracks.length - 1) {
      isPlaying = false;
      renderMpState();
      renderPlayerSheet();
      return;
    } else {
      nextIdx = (idx + 1) % state.tracks.length;
    }
    var next = state.tracks[nextIdx];
    if (next) playTrackById(next.id);
  }

  document.getElementById('mpPlayBtn').addEventListener('click', function (e) {
    e.stopPropagation();
    togglePlay();
  });
  var _mpPrevBtn = document.getElementById('mpPrevBtn');
  if (_mpPrevBtn) _mpPrevBtn.addEventListener('click', function (e) {
    e.stopPropagation();
    if (!state.tracks.length) return;
    if (audioEl && audioEl.currentTime > 3) { audioEl.currentTime = 0; return; }
    var idx = state.tracks.findIndex(function (t) { return t.id === currentTrackId; });
    var prev = state.tracks[(idx - 1 + state.tracks.length) % state.tracks.length];
    playTrackById(prev.id);
  });
  document.getElementById('mpNextBtn').addEventListener('click', function (e) {
    e.stopPropagation();
    playNext();
  });
  var playerSheet = document.getElementById('playerSheet');
  var playerBackdrop = document.getElementById('playerBackdrop');
  var psBgArt = document.getElementById('psBgArt');
  var psTitle = document.getElementById('psTitle');
  var psArtist = document.getElementById('psArtist');
  var psFavBtn = document.getElementById('psFavBtn');
  var psSeek = document.getElementById('psSeek');
  var psElapsed = document.getElementById('psElapsed');
  var psRemain = document.getElementById('psRemain');
  var psPlayIcon = document.getElementById('psPlayIcon');
  var psShuffleBtn = document.getElementById('psShuffleBtn');
  var psRepeatBtn = document.getElementById('psRepeatBtn');
  var psSpeedBtn = document.getElementById('psSpeedBtn');
  var psQueueBtn = document.getElementById('psQueueBtn');
  var psToastEl = document.getElementById('psToast');

  var subSheetBackdrop = document.getElementById('subSheetBackdrop');
  var trackActionsSheet = document.getElementById('trackActionsSheet');
  var queueSheet = document.getElementById('queueSheet');
  var editTrackSheet = document.getElementById('editTrackSheet');
  var hiddenCoverPicker = document.getElementById('hiddenCoverPicker');

  var isShuffle = safeGetStorage('musica_v14_shuffle') === '1';
  var repeatMode = safeGetStorage('musica_v14_repeat') || 'off'; // off -> all -> one
  if (repeatMode !== 'off' && repeatMode !== 'all' && repeatMode !== 'one') repeatMode = 'off';
  var playbackSpeeds = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
  var speedIdx = 2; // 1x
  var seeking = false;
  var sleepTimerId = 0;
  var sleepMode = 'off';
  var editingTrackId = null;
  var editingCoverDraft = undefined; // undefined=unchanged, null=removed, string=dataURL
  var _psToastTimer = 0;

  var eqSheet = document.getElementById('eqSheet');
  var lyricsSheet = document.getElementById('lyricsSheet');
  var hiddenLrcPicker = document.getElementById('hiddenLrcPicker');
  var eqPreset = safeGetStorage('musica_v14_eq_preset') || 'flat';
  var EQ_PRESETS = {
    flat:  { bass: 0,  mid: 0,  treble: 0,  label: 'Стандарт' },
    bass:  { bass: 7,  mid: -1, treble: 1.5, label: 'Бас +' },
    vocal: { bass: -2, mid: 5,  treble: 2.5, label: 'Вокал' },
    night: { bass: 3,  mid: -2, treble: -5, label: 'Ночь' }
  };
  var _audioCtx = null, _eqLow = null, _eqMid = null, _eqHigh = null, _eqInited = false;
  var abStart = null, abEnd = null;
  var lyricsEditOpen = false;
  var _mountedSubGlass = new WeakSet();
  var _masterGain = null;
  var _analyser = null;
  var _vizData = null;
  var _vizRaf = 0;
  var crossfadeEnabled = safeGetStorage('musica_v14_crossfade') === '1';
  var crossfadeSec = parseFloat(safeGetStorage('musica_v14_crossfade_sec')) || 3;
  var visualizerEnabled = safeGetStorage('musica_v14_visualizer') !== '0';

  function ensureWebAudioEq() {
    if (_eqInited || !audioEl) return;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      _audioCtx = new AC();
      var srcNode = _audioCtx.createMediaElementSource(audioEl);
      _eqLow = _audioCtx.createBiquadFilter(); _eqLow.type = 'lowshelf'; _eqLow.frequency.value = 120;
      _eqMid = _audioCtx.createBiquadFilter(); _eqMid.type = 'peaking'; _eqMid.frequency.value = 1200; _eqMid.Q.value = 1;
      _eqHigh = _audioCtx.createBiquadFilter(); _eqHigh.type = 'highshelf'; _eqHigh.frequency.value = 6000;
      _analyser = _audioCtx.createAnalyser();
      _analyser.fftSize = 64;
      _analyser.smoothingTimeConstant = 0.78;
      _vizData = new Uint8Array(_analyser.frequencyBinCount);
      _masterGain = _audioCtx.createGain();
      _masterGain.gain.value = 1;
      srcNode.connect(_eqLow);
      _eqLow.connect(_eqMid);
      _eqMid.connect(_eqHigh);
      _eqHigh.connect(_analyser);
      _analyser.connect(_masterGain);
      _masterGain.connect(_audioCtx.destination);
      _eqInited = true;
    } catch (err) {
      console.warn('WebAudio EQ init skipped', err);
    }
  }

  function startVisualizerLoop() {
    cancelAnimationFrame(_vizRaf);
    var vizBar = document.getElementById('psVizBar');
    var artStage = document.getElementById('psArtStage');
    if (!vizBar || !artStage) return;
    var bars = vizBar.querySelectorAll('i');
    function tick() {
      var open = playerSheet && playerSheet.classList.contains('open');
      if (!visualizerEnabled || !isPlaying || !open) {
        vizBar.classList.remove('is-active');
        artStage.classList.remove('viz-pulse');
        artStage.style.setProperty('--viz-level', '0');
        return;
      }
      if (!_eqInited) ensureWebAudioEq();
      if (_audioCtx && _audioCtx.state === 'suspended') {
        try { _audioCtx.resume(); } catch (e) {}
      }
      if (_analyser && _vizData) {
        _analyser.getByteFrequencyData(_vizData);
        var bins = [1, 3, 6, 10, 14];
        var bass = (_vizData[1] + _vizData[2]) / 510;
        for (var i = 0; i < bars.length; i++) {
          var v = _vizData[bins[i]] / 255;
          bars[i].style.height = Math.round(4 + v * 16) + 'px';
        }
        vizBar.classList.add('is-active');
        artStage.classList.add('viz-pulse');
        artStage.style.setProperty('--viz-level', bass.toFixed(3));
      }
      _vizRaf = requestAnimationFrame(tick);
    }
    _vizRaf = requestAnimationFrame(tick);
  }

  function applyEqPreset(key, silent) {
    if (!EQ_PRESETS[key]) key = 'flat';
    eqPreset = key;
    safeSetStorage('musica_v14_eq_preset', key);
    var p = EQ_PRESETS[key];
    ensureWebAudioEq();
    if (_audioCtx && _audioCtx.state === 'suspended') {
      try { _audioCtx.resume(); } catch (e) {}
    }
    if (_eqLow && _eqMid && _eqHigh) {
      _eqLow.gain.value = p.bass;
      _eqMid.gain.value = p.mid;
      _eqHigh.gain.value = p.treble;
    }
    document.querySelectorAll('#eqPresetList [data-eq]').forEach(function (row) {
      row.classList.toggle('is-active', row.dataset.eq === key);
    });
    if (!silent) showPlayerToast('EQ: ' + p.label);
  }

  function parseLrc(raw) {
    if (!raw) return [];
    var out = [];
    raw.split(/\r?\n/).forEach(function (line) {
      var trimmed = line.trim();
      if (!trimmed) return;
      var m = trimmed.match(/^\[(\d{1,2}):(\d{2})(?:[.,](\d{1,3}))?\]\s*(.*)$/);
      if (m) {
        var frac = m[3] ? parseInt(m[3].padEnd(3, '0'), 10) / 1000 : 0;
        var t = parseInt(m[1], 10) * 60 + parseInt(m[2], 10) + frac;
        out.push({ time: t, text: m[4] || '' });
      } else {
        out.push({ time: null, text: trimmed });
      }
    });
    return out;
  }

  function renderLyricsSheet() {
    var body = document.getElementById('lyrBody');
    if (!body) return;
    var tr = currentTrack();
    if (!tr) {
      body.innerHTML = '<div class="lyr-empty"><p>Сначала выбери трек.</p></div>';
      return;
    }
    if (lyricsEditOpen) {
      body.innerHTML = '<textarea class="lyr-editor" id="lyrTextarea" placeholder="Вставь текст или строки формата [00:12.50] Текст...">' + escapeHtml(tr.lyrics || '') + '</textarea>'
        + '<div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">'
        +   '<button type="button" class="lyr-cta" id="lyrSaveTextBtn">Сохранить текст</button>'
        +   '<button type="button" class="ss-pill-btn lyr-action-btn" id="lyrImportFileBtn"><span>Выбрать .lrc</span></button>'
        + '</div>';
      document.getElementById('lyrSaveTextBtn').addEventListener('click', function () {
        tr.lyrics = document.getElementById('lyrTextarea').value.trim();
        lyricsEditOpen = false;
        saveStore();
        renderLyricsSheet();
        showPlayerToast('Текст сохранён');
      });
      document.getElementById('lyrImportFileBtn').addEventListener('click', function () {
        if (hiddenLrcPicker) { hiddenLrcPicker.value = ''; hiddenLrcPicker.click(); }
      });
      return;
    }
    var lines = parseLrc(tr.lyrics || '');
    if (!lines.length) {
      body.innerHTML = '<div class="lyr-empty"><p>Для этого трека пока нет текста</p>'
        + '<button type="button" class="lyr-cta" id="lyrAddBtn">Добавить текст или .lrc</button></div>';
      document.getElementById('lyrAddBtn').addEventListener('click', function () {
        lyricsEditOpen = true;
        renderLyricsSheet();
      });
      return;
    }
    var curT = audioEl ? (audioEl.currentTime || 0) : 0;
    var activeIdx = -1;
    lines.forEach(function (ln, idx) {
      if (ln.time !== null && ln.time <= curT) activeIdx = idx;
    });
    body.innerHTML = '<div class="lyr-lines">' + lines.map(function (ln, idx) {
      var ts = ln.time !== null ? '<span class="lyr-ts">' + fmtTime(ln.time) + '</span>' : '';
      return '<div class="lyr-line' + (idx === activeIdx ? ' active' : '') + '" data-ltime="' + (ln.time !== null ? ln.time : '') + '">' + ts + escapeHtml(ln.text || '♪') + '</div>';
    }).join('') + '</div>'
    + '<div style="text-align:center;margin-top:4px"><button type="button" class="ss-pill-btn lyr-action-btn" id="lyrEditOpenBtn"><span>Изменить текст</span></button></div>';
    body.querySelectorAll('.lyr-line').forEach(function (el) {
      el.addEventListener('click', function () {
        var tv = parseFloat(el.dataset.ltime);
        if (!isNaN(tv) && audioEl) {
          audioEl.currentTime = tv;
          renderLyricsSheet();
        }
      });
    });
    var eo = document.getElementById('lyrEditOpenBtn');
    if (eo) eo.addEventListener('click', function () { lyricsEditOpen = true; renderLyricsSheet(); });
  }

  function updateAbLabel() {
    var abEl = document.getElementById('taAbVal');
    if (!abEl) return;
    if (abStart !== null && abEnd !== null) abEl.textContent = fmtTime(abStart) + ' – ' + fmtTime(abEnd);
    else if (abStart !== null) abEl.textContent = 'A: ' + fmtTime(abStart) + ' → ...';
    else abEl.textContent = 'Выкл';
  }

  function ensureSubSheetGlass(sheet) {
    if (!sheet) return;
    var body = sheet.querySelector('.sub-sheet-body');
    var blurBar = sheet.querySelector('.sub-sheet-blur');
    var syncBlur = function () {
      if (!body || !blurBar) return;
      var o = Math.max(0, Math.min(1, body.scrollTop / 42));
      blurBar.style.opacity = o.toFixed(3);
      sheet.classList.toggle('is-scrolled', body.scrollTop > 6);
    };
    if (body && !_mountedSubGlass.has(body)) {
      _mountedSubGlass.add(body);
      body.addEventListener('scroll', syncBlur, { passive: true });
    }
    syncBlur();
    sheet.querySelectorAll('.ss-pill-btn').forEach(function (btn) {
      if (_mountedSubGlass.has(btn)) return;
      _mountedSubGlass.add(btn);
      try { mount(btn); } catch (e) {}
    });
    try { if (engine && engine.forceWalk) engine.forceWalk(); } catch (e) {}
    try { if (engine && engine.invalidate) engine.invalidate(); } catch (e) {}
    try { if (engine && engine.wake) engine.wake(); } catch (e) {}
  }

  // Reparent fullscreen player & sub-sheets directly to <body>
  [playerBackdrop, playerSheet, subSheetBackdrop, trackActionsSheet, queueSheet, editTrackSheet, eqSheet, lyricsSheet].forEach(function (el) {
    if (el && el.parentNode !== document.body) document.body.appendChild(el);
  });

  function showPlayerToast(msg) {
    if (!psToastEl) { toast(msg); return; }
    psToastEl.textContent = msg;
    psToastEl.classList.add('show');
    clearTimeout(_psToastTimer);
    _psToastTimer = setTimeout(function () { psToastEl.classList.remove('show'); }, 1700);
  }

  function fmtTime(sec) {
    sec = Math.max(0, Math.floor(sec || 0));
    var m = Math.floor(sec / 60);
    var s = sec % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  function currentTrack() {
    return state.tracks.find(function (x) { return x.id === currentTrackId; }) || null;
  }

  function updateSeekVisual() {
    var pct = (Number(psSeek.value) || 0) / 10;
    psSeek.style.setProperty('--pct', pct + '%');
  }

  function renderPlayerSheet() {
    var tr = currentTrack();
    psTitle.textContent = tr ? tr.title : 'Нет трека';
    psArtist.textContent = tr ? tr.artist : 'Добавь музыку кнопкой «+»';
    var hasCover = !!(tr && tr.cover);
    playerSheet.classList.toggle('has-cover', hasCover);
    if (psBgArt) {
      if (hasCover) psBgArt.src = tr.cover;
      else psBgArt.removeAttribute('src');
    }
    psFavBtn.classList.toggle('is-fav', !!(tr && tr.fav));
    var favPath = psFavBtn.querySelector('svg');
    if (favPath) favPath.setAttribute('fill', tr && tr.fav ? 'currentColor' : 'none');
    psPlayIcon.innerHTML = isPlaying
      ? '<rect x="6" y="4.5" width="4.2" height="15" rx="1.4"/><rect x="13.8" y="4.5" width="4.2" height="15" rx="1.4"/>'
      : '<path d="M8 5.14v13.72a1 1 0 001.52.85l11-6.86a1 1 0 000-1.7l-11-6.86A1 1 0 008 5.14z"/>';
    psShuffleBtn.classList.toggle('is-on', !!isShuffle);
    psShuffleBtn.classList.toggle('is-muted', !isShuffle);
    psRepeatBtn.classList.toggle('is-on', repeatMode !== 'off');
    psRepeatBtn.classList.toggle('is-muted', repeatMode === 'off');
    playerSheet.classList.toggle('has-tint', safeGetStorage('musica_v14_cover_tint') !== '0');
    var _rdot = document.getElementById('psRepeatOneDot');
    if (_rdot) _rdot.style.display = repeatMode === 'one' ? 'block' : 'none';
    updateSeekVisual();
  }

  function closeSubSheets() {
    if (subSheetBackdrop) subSheetBackdrop.classList.remove('open');
    [trackActionsSheet, queueSheet, editTrackSheet, eqSheet, lyricsSheet].forEach(function (s) {
      if (s) s.classList.remove('open');
    });
  }

  function openSubSheet(sheet) {
    closeSubSheets();
    if (subSheetBackdrop) subSheetBackdrop.classList.add('open');
    if (sheet) {
      sheet.classList.add('open');
      requestAnimationFrame(function () { ensureSubSheetGlass(sheet); });
    }
  }

  function openPlayer() {
    try { renderPlayerSheet(); } catch (err) { console.warn('renderPlayerSheet err', err); }
    playerSheet.style.transition = '';
    playerSheet.style.transform = '';
    document.body.classList.add('player-open');
    playerBackdrop.classList.add('open');
    playerSheet.classList.add('open');
  }
  function closePlayer() {
    closeSubSheets();
    playerSheet.style.transition = '';
    playerSheet.style.transform = '';
    document.body.classList.remove('player-open');
    playerBackdrop.classList.remove('open');
    playerSheet.classList.remove('open');
  }

  function openActionsSheet(trackId) {
    var tr = trackId ? state.tracks.find(function (x) { return x.id === trackId; }) : currentTrack();
    if (!tr) { showPlayerToast('Сначала добавь или выбери трек'); return; }
    editingTrackId = tr.id;
    document.getElementById('taSheetTitle').textContent = tr.title;
    document.getElementById('taFavLabel').textContent = tr.fav ? 'Убрать из избранного' : 'В избранное';
    var curSpd = String(playbackSpeeds[speedIdx] || 1);
    document.getElementById('taSpeedSelect').value = curSpd;
    var spdValEl = document.getElementById('taSpeedVal');
    if (spdValEl) spdValEl.textContent = curSpd + '×';
    document.getElementById('taSleepSelect').value = sleepMode;
    var slpMap = { off: 'Выкл', '15': '15 мин', '30': '30 мин', '45': '45 мин', '60': '60 мин', end: 'В конце трека' };
    var slpValEl = document.getElementById('taSleepVal');
    if (slpValEl) slpValEl.textContent = slpMap[sleepMode] || 'Выкл';
    updateAbLabel();
    openSubSheet(trackActionsSheet);
  }

  function renderQueueSheet() {
    var qShuffle = document.getElementById('qShuffleBtn');
    var qRepeat = document.getElementById('qRepeatBtn');
    var qRepeatLabel = document.getElementById('qRepeatLabel');
    if (qShuffle) qShuffle.classList.toggle('is-on', !!isShuffle);
    if (qRepeat) qRepeat.classList.toggle('is-on', repeatMode !== 'off');
    if (qRepeatLabel) qRepeatLabel.textContent = repeatMode === 'one' ? 'Повтор 1' : repeatMode === 'all' ? 'Повтор списка' : 'Повтор';
    var qList = document.getElementById('qList');
    if (!qList) return;
    if (!state.tracks.length) {
      qList.innerHTML = '<div class="empty-state-center" style="min-height:140px"><p>Очередь пуста — добавь треки.</p></div>';
      return;
    }
    qList.innerHTML = state.tracks.map(function (t) {
      var cov = t.cover
        ? '<img src="' + t.cover + '" alt="" loading="lazy" decoding="async">'
        : '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M19 3v11.5a3.5 3.5 0 11-2-3.16V6.8l-8 1.6v8.1a3.5 3.5 0 11-2-3.16V6.2c0-.72.5-1.35 1.2-1.5l9.5-1.9A1.2 1.2 0 0119 3z"/></svg>';
      return '<div class="q-item' + (t.id === currentTrackId ? ' active' : '') + '" draggable="true" data-qid="' + escapeHtml(t.id) + '">'
        + '<span class="q-drag-handle" aria-label="Перетащить" title="Перетащить"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 9h14M5 15h14"/></svg></span>'
        + '<div class="q-cover">' + cov + '</div>'
        + '<div class="q-meta"><div class="q-title">' + escapeHtml(t.title) + '</div><div class="q-artist">' + escapeHtml(t.artist) + '</div></div>'
        + '<button type="button" class="q-icon-btn' + (t.fav ? ' is-fav' : '') + '" data-qfav="' + escapeHtml(t.id) + '" aria-label="В избранное">'
        +   '<svg viewBox="0 0 24 24" fill="' + (t.fav ? 'currentColor' : 'none') + '" stroke="currentColor" stroke-width="2"><path d="M12 20.6l-1.45-1.32C5.4 14.66 2 11.58 2 7.8 2 4.72 4.42 2.3 7.5 2.3c1.74 0 3.41.81 4.5 2.09A5.99 5.99 0 0116.5 2.3C19.58 2.3 22 4.72 22 7.8c0 3.78-3.4 6.86-8.55 11.49L12 20.6z"/></svg>'
        + '</button>'
        + '<button type="button" class="q-icon-btn" data-qdel="' + escapeHtml(t.id) + '" aria-label="Убрать">'
        +   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>'
        + '</button>'
        + '</div>';
    }).join('');
    qList.querySelectorAll('.q-item').forEach(function (el) {
      el.addEventListener('click', function (e) {
        if (e.target.closest('button')) return;
        playTrackById(el.dataset.qid);
        renderPlayerSheet();
        renderQueueSheet();
      });
    });
    qList.querySelectorAll('[data-qfav]').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        var tr = state.tracks.find(function (x) { return x.id === btn.dataset.qfav; });
        if (!tr) return;
        tr.fav = !tr.fav;
        saveStore(); renderAll(); renderPlayerSheet(); renderQueueSheet();
      });
    });
    qList.querySelectorAll('[data-qdel]').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        var id = btn.dataset.qdel;
        state.tracks = state.tracks.filter(function (x) { return x.id !== id; });
        if (currentTrackId === id) {
          currentTrackId = state.tracks[0] ? state.tracks[0].id : null;
          if (!currentTrackId && audioEl) { audioEl.pause(); audioEl.removeAttribute('src'); isPlaying = false; }
        }
        saveStore(); renderAll(); renderMpState(); renderPlayerSheet(); renderQueueSheet();
      });
    });
    // Queue drag-and-drop reordering (HTML5 desktop + touch/pointer handle)
    var _dragSrcId = null;
    function moveQueueTrack(srcId, dstId) {
      if (!srcId || !dstId || srcId === dstId) return;
      var from = state.tracks.findIndex(function (x) { return x.id === srcId; });
      var to = state.tracks.findIndex(function (x) { return x.id === dstId; });
      if (from < 0 || to < 0 || from === to) return;
      var moved = state.tracks.splice(from, 1)[0];
      state.tracks.splice(to, 0, moved);
      saveStore();
      renderAll();
      renderQueueSheet();
    }
    qList.querySelectorAll('.q-item').forEach(function (item) {
      item.addEventListener('dragstart', function (e) {
        _dragSrcId = item.dataset.qid;
        item.classList.add('is-dragging');
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', _dragSrcId);
        }
      });
      item.addEventListener('dragend', function () {
        _dragSrcId = null;
        qList.querySelectorAll('.q-item').forEach(function (x) { x.classList.remove('is-dragging', 'is-drag-over'); });
      });
      item.addEventListener('dragover', function (e) {
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
        qList.querySelectorAll('.q-item.is-drag-over').forEach(function (x) { if (x !== item) x.classList.remove('is-drag-over'); });
        if (item.dataset.qid !== _dragSrcId) item.classList.add('is-drag-over');
      });
      item.addEventListener('drop', function (e) {
        e.preventDefault();
        var srcId = _dragSrcId || (e.dataTransfer && e.dataTransfer.getData('text/plain'));
        moveQueueTrack(srcId, item.dataset.qid);
      });
      var handle = item.querySelector('.q-drag-handle');
      if (handle) {
        handle.addEventListener('pointerdown', function (e) {
          if (e.pointerType === 'mouse') return;
          e.preventDefault(); e.stopPropagation();
          var srcId = item.dataset.qid;
          var lastTarget = null;
          item.classList.add('is-dragging');
          try { handle.setPointerCapture(e.pointerId); } catch (err) {}
          function onMove(ev) {
            var el = document.elementFromPoint(ev.clientX, ev.clientY);
            var target = el && el.closest ? el.closest('.q-item') : null;
            if (lastTarget && lastTarget !== target) lastTarget.classList.remove('is-drag-over');
            if (target && target !== item) { target.classList.add('is-drag-over'); lastTarget = target; }
            else lastTarget = null;
          }
          function onUp() {
            handle.removeEventListener('pointermove', onMove);
            handle.removeEventListener('pointerup', onUp);
            handle.removeEventListener('pointercancel', onUp);
            item.classList.remove('is-dragging');
            if (lastTarget) {
              lastTarget.classList.remove('is-drag-over');
              moveQueueTrack(srcId, lastTarget.dataset.qid);
            }
          }
          handle.addEventListener('pointermove', onMove);
          handle.addEventListener('pointerup', onUp);
          handle.addEventListener('pointercancel', onUp);
        });
      }
    });
  }

  function openQueueSheet() {
    renderQueueSheet();
    openSubSheet(queueSheet);
  }

  function renderEditCoverPreview(src) {
    var box = document.getElementById('edCoverPreview');
    if (!box) return;
    if (src) box.innerHTML = '<img src="' + src + '" alt="">';
    else box.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M19 3v11.5a3.5 3.5 0 11-2-3.16V6.8l-8 1.6v8.1a3.5 3.5 0 11-2-3.16V6.2c0-.72.5-1.35 1.2-1.5l9.5-1.9A1.2 1.2 0 0119 3z"/></svg>';
  }

  function openEditSheet(trackId) {
    var tr = trackId ? state.tracks.find(function (x) { return x.id === trackId; }) : currentTrack();
    if (!tr) return;
    editingTrackId = tr.id;
    editingCoverDraft = undefined;
    document.getElementById('edTitle').value = tr.title || '';
    document.getElementById('edArtist').value = tr.artist || '';
    document.getElementById('edAlbum').value = tr.album || '';
    document.getElementById('edGenre').value = tr.genre || '';
    document.getElementById('edCategory').value = tr.category || '';
    renderEditCoverPreview(tr.cover || null);
    openSubSheet(editTrackSheet);
  }

  function saveEditSheet() {
    var tr = state.tracks.find(function (x) { return x.id === editingTrackId; });
    if (!tr) { closeSubSheets(); return; }
    tr.title = document.getElementById('edTitle').value.trim() || tr.title;
    tr.artist = document.getElementById('edArtist').value.trim() || 'Неизвестен';
    tr.album = document.getElementById('edAlbum').value.trim();
    tr.genre = document.getElementById('edGenre').value.trim();
    tr.category = document.getElementById('edCategory').value.trim();
    if (editingCoverDraft === null) {
      delete tr.cover;
      idbDelRecord('covers', tr.id);
    } else if (typeof editingCoverDraft === 'string') {
      tr.cover = editingCoverDraft;
      idbPutRecord('covers', { id: tr.id, dataUrl: editingCoverDraft });
    }
    var savedOk = saveStore();
    if (tr.id === currentTrackId) updateMediaSession(tr);
    renderAll();
    renderMpState();
    renderPlayerSheet();
    closeSubSheets();
    showPlayerToast(savedOk ? 'Сохранено' : 'Сохранено (без записи — мало места)');
  }

  function setSleepTimer(val) {
    sleepMode = val;
    clearTimeout(sleepTimerId);
    sleepTimerId = 0;
    if (val === 'off') { showPlayerToast('Таймер сна выкл'); return; }
    if (val === 'end') { showPlayerToast('Остановится в конце трека'); return; }
    var mins = parseInt(val, 10);
    if (mins > 0) {
      sleepTimerId = setTimeout(function () {
        if (audioEl) audioEl.pause();
        isPlaying = false;
        sleepMode = 'off';
        renderMpState();
        renderPlayerSheet();
        showPlayerToast('Таймер сна сработал');
      }, mins * 60000);
      showPlayerToast('Таймер сна: ' + mins + ' мин');
    }
  }

  window.__openPlayerSheet = openPlayer;
  window.__closePlayerSheet = closePlayer;
  window.__openTrackActions = openActionsSheet;
  window.__openEditTrack = openEditSheet;

  var _mpHost = document.getElementById('miniPlayer');
  var _mpInner = _mpHost ? _mpHost.querySelector('.mp-inner') : null;
  var _lastOpenAt = 0;
  var _mpDownX = 0, _mpDownY = 0;
  function tryOpenPlayer(e) {
    if (e && e.target && e.target.closest && e.target.closest('.mp-btn')) return;
    var now = Date.now();
    if (now - _lastOpenAt < 350) return;
    _lastOpenAt = now;
    openPlayer();
  }
  if (_mpHost) {
    _mpHost.addEventListener('click', tryOpenPlayer);
    _mpHost.addEventListener('pointerdown', function (e) {
      _mpDownX = e.clientX;
      _mpDownY = e.clientY;
    }, { passive: true });
    _mpHost.addEventListener('pointerup', function (e) {
      if (e.target && e.target.closest && e.target.closest('.mp-btn')) return;
      if (Math.abs(e.clientX - _mpDownX) > 12 || Math.abs(e.clientY - _mpDownY) > 12) return;
      tryOpenPlayer(e);
    }, { passive: true });
    _mpHost.addEventListener('touchend', function (e) {
      if (e.target && e.target.closest && e.target.closest('.mp-btn')) return;
      tryOpenPlayer(e);
    }, { passive: true });
  }
  if (_mpInner) _mpInner.addEventListener('click', tryOpenPlayer);

  playerBackdrop.addEventListener('click', closePlayer);
  subSheetBackdrop.addEventListener('click', closeSubSheets);
  document.getElementById('psGrabber').addEventListener('click', closePlayer);

  // Universal smooth finger-tracking swipe-down-to-close for ALL sheets (touch + velocity aware)
  function attachSheetSwipe(sheet, closeFn, backdropEl) {
    if (!sheet) return;
    var startY = 0, startX = 0, lastY = 0, lastT = 0, dy = 0, active = false, decided = false, isVert = false;
    sheet.addEventListener('touchstart', function (e) {
      if (!sheet.classList.contains('open')) return;
      if (e.touches.length !== 1) return;
      var tgt = e.target;
      if (tgt && tgt.closest && tgt.closest('input, textarea, select')) return;
      if (sheet.scrollTop > 2) return;
      startY = lastY = e.touches[0].clientY;
      startX = e.touches[0].clientX;
      lastT = Date.now();
      dy = 0;
      active = true;
      decided = false;
      isVert = false;
    }, { passive: true });
    sheet.addEventListener('touchmove', function (e) {
      if (!active || e.touches.length !== 1) return;
      var y = e.touches[0].clientY;
      var x = e.touches[0].clientX;
      var rawY = y - startY;
      var rawX = x - startX;
      if (!decided) {
        if (Math.abs(rawY) < 6 && Math.abs(rawX) < 6) return;
        decided = true;
        isVert = rawY > Math.abs(rawX) && sheet.scrollTop <= 2;
        if (!isVert) { active = false; return; }
        sheet.classList.add('is-dragging');
        if (backdropEl) backdropEl.style.transition = 'none';
      }
      if (rawY > 0) {
        dy = rawY;
        if (e.cancelable) e.preventDefault();
      } else {
        dy = rawY * 0.16;
      }
      sheet.style.transform = 'translate3d(-50%, ' + dy.toFixed(1) + 'px, 0)';
      if (backdropEl) {
        var prog = Math.max(0, Math.min(1, dy / 340));
        backdropEl.style.opacity = String((1 - prog * 0.85).toFixed(3));
      }
      lastY = y;
      lastT = Date.now();
    }, { passive: false });
    function finish() {
      if (!active) return;
      active = false;
      if (!decided || !isVert) return;
      var dt = Math.max(16, Date.now() - lastT);
      var vy = (lastY - startY) / Math.max(dt, 40);
      sheet.classList.remove('is-dragging');
      sheet.style.transform = '';
      if (backdropEl) {
        backdropEl.style.transition = '';
        backdropEl.style.opacity = '';
      }
      if (dy > 90 || vy > 0.55) {
        closeFn();
      }
    }
    sheet.addEventListener('touchend', finish, { passive: true });
    sheet.addEventListener('touchcancel', finish, { passive: true });
  }

  attachSheetSwipe(playerSheet, closePlayer, playerBackdrop);
  attachSheetSwipe(trackActionsSheet, closeSubSheets, subSheetBackdrop);
  attachSheetSwipe(queueSheet, closeSubSheets, subSheetBackdrop);
  attachSheetSwipe(editTrackSheet, closeSubSheets, subSheetBackdrop);
  attachSheetSwipe(eqSheet, closeSubSheets, subSheetBackdrop);
  attachSheetSwipe(lyricsSheet, closeSubSheets, subSheetBackdrop);
  
  /* Exact Lab Collapsible Mini-Player auto-collapse on scroll */
  var _colDock = document.getElementById('collapsedDock');
  var _tabDock = document.querySelector('.tabbar-dock');
  var _miniDock = document.getElementById('miniPlayerDock');
  var _colTabBtn = document.getElementById('colTabBtn');
  var _colMiniPill = document.getElementById('colMiniPill');
  var _colPlayBtn = document.getElementById('colPlayBtn');
  var _colSearchBtn = document.getElementById('colSearchBtn');
  _mpCollapsed = !!_mpCollapsed;
  var _lastScrollY = 0;

  function setMiniPlayerCollapsed(collapsed) {
    collapsed = !!collapsed;
    if (_mpCollapsed === collapsed) return;
    _mpCollapsed = collapsed;
    if (_miniDock) _miniDock.classList.toggle('is-hidden', collapsed || !_hasVisibleTrack());
    if (_tabDock) _tabDock.classList.toggle('is-hidden', collapsed);
    if (_colDock) {
      _colDock.classList.toggle('is-open', collapsed);
      _colDock.setAttribute('aria-hidden', collapsed ? 'false' : 'true');
    }
    try {
      if (engine && engine.drive) {
        if (_miniDock) engine.drive(_miniDock, 440);
        if (_tabDock) engine.drive(_tabDock, 440);
        if (_colDock) engine.drive(_colDock, 440);
      }
      setTimeout(function () {
        if (api && api.refreshGlass) api.refreshGlass();
      }, 450);
    } catch (e) {}
  }
  function _hasVisibleTrack() {
    var tr = currentTrack();
    return !!tr;
  }

  window.addEventListener('scroll', function () {
    var y = Math.max(0, window.scrollY || document.documentElement.scrollTop || 0);
    var dy = y - _lastScrollY;
    _lastScrollY = y;
    if (document.body.classList.contains('player-open') || document.body.classList.contains('settings-open')) return;
    if (!_hasVisibleTrack()) { if (_mpCollapsed) setMiniPlayerCollapsed(false); return; }
    if (y < 16) { setMiniPlayerCollapsed(false); return; }
    if (dy > 2 && y > 20) setMiniPlayerCollapsed(true);
    else if (dy < -3) setMiniPlayerCollapsed(false);
  }, { passive: true });

  if (_colTabBtn) _colTabBtn.addEventListener('click', function () { setMiniPlayerCollapsed(false); });
  if (_colSearchBtn) _colSearchBtn.addEventListener('click', function () {
    setMiniPlayerCollapsed(false);
    showTab('search');
  });
  if (_colPlayBtn) _colPlayBtn.addEventListener('click', function (e) {
    e.stopPropagation();
    togglePlay();
  });
  if (_colMiniPill) _colMiniPill.addEventListener('click', function (e) {
    if (e.target && e.target.closest && e.target.closest('.mp-btn')) return;
    openPlayer();
  });

  if (typeof settingsSheet !== 'undefined' && typeof closeSettings === 'function') {
    attachSheetSwipe(settingsSheet, closeSettings, settingsBackdrop);
  }

  document.getElementById('psPlayBtn').addEventListener('click', function () {
    togglePlay();
    renderPlayerSheet();
  });
  document.getElementById('psNextBtn').addEventListener('click', function () {
    if (safeGetStorage('musica_v14_reset_speed') === '1') {
      speedIdx = 2; if (audioEl) audioEl.playbackRate = 1;
    }
    playNext();
    renderPlayerSheet();
  });
  document.getElementById('psPrevBtn').addEventListener('click', function () {
    if (!state.tracks.length) return;
    if (audioEl && audioEl.currentTime > 3) { audioEl.currentTime = 0; return; }
    var idx = state.tracks.findIndex(function (t) { return t.id === currentTrackId; });
    var prev = state.tracks[(idx - 1 + state.tracks.length) % state.tracks.length];
    if (safeGetStorage('musica_v14_reset_speed') === '1') {
      speedIdx = 2; if (audioEl) audioEl.playbackRate = 1;
    }
    playTrackById(prev.id);
    renderPlayerSheet();
  });
  psShuffleBtn.addEventListener('click', function () {
    isShuffle = !isShuffle;
    try { safeSetStorage('musica_v14_shuffle', isShuffle ? '1' : '0'); } catch (e) {}
    renderPlayerSheet();
    renderQueueSheet();
    showPlayerToast(isShuffle ? 'Перемешивание включено' : 'Перемешивание выключено');
  });
  psRepeatBtn.addEventListener('click', function () {
    repeatMode = repeatMode === 'off' ? 'all' : repeatMode === 'all' ? 'one' : 'off';
    try { safeSetStorage('musica_v14_repeat', repeatMode); } catch (e) {}
    if (audioEl) audioEl.loop = (repeatMode === 'one');
    renderPlayerSheet();
    renderQueueSheet();
    showPlayerToast(repeatMode === 'off' ? 'Повтор выключен' : repeatMode === 'all' ? 'Повтор списка' : 'Повтор трека');
  });
  psFavBtn.addEventListener('click', function () {
    var tr = currentTrack();
    if (!tr) return;
    tr.fav = !tr.fav;
    saveStore();
    renderAll();
    renderPlayerSheet();
    showPlayerToast(tr.fav ? 'Добавлено в любимые' : 'Убрано из любимых');
  });
  document.getElementById('psMoreBtn').addEventListener('click', function () { openActionsSheet(currentTrackId); });
  document.getElementById('psLyricsBtn').addEventListener('click', function () {
    lyricsEditOpen = false;
    renderLyricsSheet();
    openSubSheet(lyricsSheet);
  });
  psSpeedBtn.addEventListener('click', function () {
    document.querySelectorAll('#eqPresetList [data-eq]').forEach(function (row) {
      row.classList.toggle('is-active', row.dataset.eq === eqPreset);
    });
    openSubSheet(eqSheet);
  });
  psQueueBtn.addEventListener('click', openQueueSheet);

  // Actions sheet listeners
  document.getElementById('taCloseBtn').addEventListener('click', closeSubSheets);
  document.getElementById('taPlayNextBtn').addEventListener('click', function () {
    var idx = state.tracks.findIndex(function (x) { return x.id === editingTrackId; });
    var curIdx = state.tracks.findIndex(function (x) { return x.id === currentTrackId; });
    if (idx >= 0 && curIdx >= 0 && idx !== curIdx) {
      var moved = state.tracks.splice(idx, 1)[0];
      var insertAt = state.tracks.findIndex(function (x) { return x.id === currentTrackId; }) + 1;
      state.tracks.splice(insertAt, 0, moved);
      saveStore();
    }
    closeSubSheets();
    showPlayerToast('Будет играть следующим');
  });
  document.getElementById('taFavBtn').addEventListener('click', function () {
    var tr = state.tracks.find(function (x) { return x.id === editingTrackId; });
    if (!tr) return;
    tr.fav = !tr.fav;
    saveStore(); renderAll(); renderPlayerSheet();
    closeSubSheets();
    showPlayerToast(tr.fav ? 'Добавлено в любимые' : 'Убрано из любимых');
  });
  document.getElementById('taSimilarBtn').addEventListener('click', function () {
    closeSubSheets();
    showPlayerToast('Подбор похожих по тегам — скоро');
  });
  document.getElementById('taSpeedSelect').addEventListener('change', function (e) {
    var val = parseFloat(e.target.value) || 1;
    var found = playbackSpeeds.indexOf(val);
    if (found >= 0) speedIdx = found;
    if (audioEl) audioEl.playbackRate = val;
    var spdValEl = document.getElementById('taSpeedVal');
    if (spdValEl) spdValEl.textContent = val + '×';
    showPlayerToast('Скорость: ' + val + '×');
  });
  document.getElementById('taAbBtn').addEventListener('click', function () {
    var cur = audioEl ? (audioEl.currentTime || 0) : 0;
    if (abStart === null) {
      abStart = cur; abEnd = null;
      showPlayerToast('Точка A: ' + fmtTime(abStart));
    } else if (abEnd === null) {
      if (cur <= abStart + 1) {
        abEnd = Math.min(audioEl && audioEl.duration ? audioEl.duration : abStart + 10, abStart + 10);
      } else {
        abEnd = cur;
      }
      showPlayerToast('Повтор A–B: ' + fmtTime(abStart) + ' – ' + fmtTime(abEnd));
    } else {
      abStart = null; abEnd = null;
      showPlayerToast('Повтор A–B выключен');
    }
    updateAbLabel();
  });
  document.getElementById('taSleepSelect').addEventListener('change', function (e) {
    var slpMap = { off: 'Выкл', '15': '15 мин', '30': '30 мин', '45': '45 мин', '60': '60 мин', end: 'В конце трека' };
    var slpValEl = document.getElementById('taSleepVal');
    if (slpValEl) slpValEl.textContent = slpMap[e.target.value] || 'Выкл';
    setSleepTimer(e.target.value);
  });
  document.getElementById('taEditBtn').addEventListener('click', function () {
    openEditSheet(editingTrackId);
  });
  document.getElementById('taAddMoreBtn').addEventListener('click', function () {
    closeSubSheets();
    openAddMusicSheet();
  });
  document.getElementById('taDeleteBtn').addEventListener('click', function () {
    var id = editingTrackId;
    state.tracks = state.tracks.filter(function (x) { return x.id !== id; });
    try { if (blobUrls[id]) { URL.revokeObjectURL(blobUrls[id]); delete blobUrls[id]; } } catch (e) {}
    idbDelRecord('audio', id);
    idbDelRecord('covers', id);
    if (currentTrackId === id) {
      currentTrackId = state.tracks[0] ? state.tracks[0].id : null;
      if (!currentTrackId && audioEl) { audioEl.pause(); audioEl.removeAttribute('src'); isPlaying = false; }
    }
    saveStore(); renderAll(); renderMpState(); renderPlayerSheet();
    closeSubSheets();
    showPlayerToast('Трек удалён');
  });

  // Queue sheet listeners
  document.getElementById('qCloseBtn').addEventListener('click', closeSubSheets);
  document.getElementById('qShuffleBtn').addEventListener('click', function () {
    isShuffle = !isShuffle;
    try { safeSetStorage('musica_v14_shuffle', isShuffle ? '1' : '0'); } catch (e) {}
    renderPlayerSheet(); renderQueueSheet();
    showPlayerToast(isShuffle ? 'Перемешивание включено' : 'Перемешивание выключено');
  });
  document.getElementById('qRepeatBtn').addEventListener('click', function () {
    repeatMode = repeatMode === 'off' ? 'all' : repeatMode === 'all' ? 'one' : 'off';
    try { safeSetStorage('musica_v14_repeat', repeatMode); } catch (e) {}
    if (audioEl) audioEl.loop = (repeatMode === 'one');
    renderPlayerSheet(); renderQueueSheet();
  });

  // Edit sheet listeners + Canvas downscale for cover image
  document.getElementById('edCancelBtn').addEventListener('click', closeSubSheets);
  document.getElementById('edSaveBtn').addEventListener('click', saveEditSheet);
  document.getElementById('edPickCoverBtn').addEventListener('click', function () {
    if (hiddenCoverPicker) { hiddenCoverPicker.value = ''; hiddenCoverPicker.click(); }
  });
  document.getElementById('edRemoveCoverBtn').addEventListener('click', function () {
    editingCoverDraft = null;
    renderEditCoverPreview(null);
  });
  document.getElementById('edImportLrcBtn').addEventListener('click', function () {
    if (hiddenLrcPicker) { hiddenLrcPicker.value = ''; hiddenLrcPicker.click(); }
  });
  document.getElementById('eqCloseBtn').addEventListener('click', closeSubSheets);
  document.getElementById('lyrCloseBtn').addEventListener('click', closeSubSheets);
  document.getElementById('lyrTimingBtn').addEventListener('click', function () {
    var tr = currentTrack();
    if (!tr) return;
    var raw = (tr.lyrics || '').split(/\r?\n/);
    var cur = audioEl ? (audioEl.currentTime || 0) : 0;
    var stamp = '[' + String(Math.floor(cur / 60)).padStart(2, '0') + ':' + String(Math.floor(cur % 60)).padStart(2, '0') + '.' + String(Math.floor((cur % 1) * 100)).padStart(2, '0') + '] ';
    var stamped = false;
    for (var i = 0; i < raw.length; i++) {
      if (raw[i].trim() && !/^\[\d{1,2}:\d{2}/.test(raw[i].trim())) {
        raw[i] = stamp + raw[i].trim();
        stamped = true;
        break;
      }
    }
    if (!stamped) raw.push(stamp + '♪');
    tr.lyrics = raw.join('\n');
    saveStore();
    lyricsEditOpen = false;
    renderLyricsSheet();
    showPlayerToast('Метка ' + fmtTime(cur));
  });
  document.querySelectorAll('#eqPresetList [data-eq]').forEach(function (row) {
    row.addEventListener('click', function () { applyEqPreset(row.dataset.eq); });
  });
  if (hiddenLrcPicker) {
    hiddenLrcPicker.addEventListener('change', function (e) {
      var file = e.target.files && e.target.files[0];
      if (!file) return;
      var tr = state.tracks.find(function (x) { return x.id === (editingTrackId || currentTrackId); });
      if (!tr) return;
      var r = new FileReader();
      r.onload = function (ev) {
        tr.lyrics = String(ev.target.result || '').trim();
        saveStore();
        lyricsEditOpen = false;
        if (lyricsSheet.classList.contains('open')) renderLyricsSheet();
        showPlayerToast('.lrc импортирован');
      };
      r.readAsText(file, 'utf-8');
    });
  }
  if (hiddenCoverPicker) {
    hiddenCoverPicker.addEventListener('change', function (e) {
      var file = e.target.files && e.target.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function (ev) {
        var img = new Image();
        img.onload = function () {
          var maxSide = 600;
          var w = img.width, h = img.height;
          if (w > maxSide || h > maxSide) {
            if (w > h) { h = Math.round(h * maxSide / w); w = maxSide; }
            else { w = Math.round(w * maxSide / h); h = maxSide; }
          }
          var cv = document.createElement('canvas');
          cv.width = w; cv.height = h;
          cv.getContext('2d').drawImage(img, 0, 0, w, h);
          editingCoverDraft = cv.toDataURL('image/jpeg', 0.82);
          renderEditCoverPreview(editingCoverDraft);
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    });
  }

  var psSeekZone = document.getElementById('psSeekZone');
  var psTimes = document.getElementById('psTimes');
  var _seekPtrId = null;
  function setScrubbing(on) {
    seeking = !!on;
    if (psSeekZone) psSeekZone.classList.toggle('is-scrubbing', !!on);
    if (psTimes) psTimes.classList.toggle('is-scrubbing', !!on);
  }
  function seekFromClientX(clientX) {
    var rect = psSeek.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    var ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    psSeek.value = Math.round(ratio * 1000);
    updateSeekVisual();
    if (audioEl && audioEl.duration) {
      var targetTime = ratio * audioEl.duration;
      audioEl.currentTime = targetTime;
      psElapsed.textContent = fmtTime(targetTime);
      psRemain.textContent = '-' + fmtTime(audioEl.duration - targetTime);
    }
  }
  if (psSeekZone) {
    psSeekZone.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      _seekPtrId = e.pointerId;
      e.preventDefault();
      e.stopPropagation();
      try { psSeekZone.setPointerCapture(e.pointerId); } catch (err) {}
      setScrubbing(true);
      seekFromClientX(e.clientX);
    });
    psSeekZone.addEventListener('pointermove', function (e) {
      if (_seekPtrId !== e.pointerId) return;
      e.preventDefault();
      e.stopPropagation();
      seekFromClientX(e.clientX);
    });
    ['pointerup', 'pointercancel'].forEach(function (ev) {
      psSeekZone.addEventListener(ev, function (e) {
        if (_seekPtrId !== e.pointerId) return;
        _seekPtrId = null;
        try { psSeekZone.releasePointerCapture(e.pointerId); } catch (err) {}
        setScrubbing(false);
      });
    });
  }
  window.addEventListener('pointerup', function () {
    if (seeking) { _seekPtrId = null; setScrubbing(false); }
  });
  window.addEventListener('blur', function () {
    if (seeking) { _seekPtrId = null; setScrubbing(false); }
  });
  psSeek.addEventListener('input', function () {
    updateSeekVisual();
    if (audioEl && audioEl.duration) {
      audioEl.currentTime = (psSeek.value / 1000) * audioEl.duration;
      psElapsed.textContent = fmtTime(audioEl.currentTime);
      psRemain.textContent = '-' + fmtTime(audioEl.duration - audioEl.currentTime);
    }
  });
  if (audioEl) {
    audioEl.addEventListener('timeupdate', function () {
      if (abStart !== null && abEnd !== null && audioEl.currentTime >= abEnd) {
        audioEl.currentTime = abStart;
      }
      if (seeking || !audioEl.duration) return;
      psSeek.value = Math.round((audioEl.currentTime / audioEl.duration) * 1000);
      updateSeekVisual();
      psElapsed.textContent = fmtTime(audioEl.currentTime);
      psRemain.textContent = '-' + fmtTime(audioEl.duration - audioEl.currentTime);
      if (crossfadeEnabled && audioEl.duration > 6 && sleepMode !== 'end' && repeatMode !== 'one') {
        var rem = audioEl.duration - audioEl.currentTime;
        var tCur = audioEl.currentTime;
        var cfSec = crossfadeSec;
        var targetGain = 1;
        if (rem < cfSec && rem > 0) targetGain = Math.max(0.02, rem / cfSec);
        else if (tCur < 1.2) targetGain = Math.min(1, Math.max(0.08, tCur / 1.2));
        if (_masterGain && _audioCtx) {
          _masterGain.gain.setTargetAtTime(targetGain, _audioCtx.currentTime, 0.06);
        }
      } else if (_masterGain && _audioCtx && _masterGain.gain.value < 0.99) {
        _masterGain.gain.setTargetAtTime(1, _audioCtx.currentTime, 0.06);
      }
      if (visualizerEnabled && isPlaying && playerSheet && playerSheet.classList.contains('open') && !_vizRaf) {
        startVisualizerLoop();
      }
      if (lyricsSheet && lyricsSheet.classList.contains('open') && !lyricsEditOpen) {
        var nodes = lyricsSheet.querySelectorAll('.lyr-line');
        var active = -1;
        nodes.forEach(function (el, idx) {
          var tv = parseFloat(el.dataset.ltime);
          if (!isNaN(tv) && tv <= audioEl.currentTime) active = idx;
        });
        nodes.forEach(function (el, idx) { el.classList.toggle('active', idx === active); });
      }
    });
    audioEl.addEventListener('play', function () {
      if (crossfadeEnabled) ensureWebAudioEq();
      if (_masterGain && _audioCtx && crossfadeEnabled) {
        _masterGain.gain.setValueAtTime(0.08, _audioCtx.currentTime);
        _masterGain.gain.linearRampToValueAtTime(1, _audioCtx.currentTime + 1.2);
      } else if (_masterGain && _audioCtx) {
        _masterGain.gain.setValueAtTime(1, _audioCtx.currentTime);
      }
      if (visualizerEnabled) startVisualizerLoop();
    });
    audioEl.addEventListener('pause', function () {
      cancelAnimationFrame(_vizRaf); _vizRaf = 0;
      var vb = document.getElementById('psVizBar');
      var st = document.getElementById('psArtStage');
      if (vb) vb.classList.remove('is-active');
      if (st) st.classList.remove('viz-pulse');
    });
    audioEl.addEventListener('ended', function () {
      if (sleepMode === 'end') {
        sleepMode = 'off';
        isPlaying = false;
        renderMpState(); renderPlayerSheet();
        showPlayerToast('Таймер сна: конец трека');
        return;
      }
      playNext(true);
      renderPlayerSheet();
    });
    audioEl.addEventListener('error', function () {
      if (!audioEl.getAttribute('src')) return;
      isPlaying = false;
      try { renderMpState(); renderPlayerSheet(); } catch (e) {}
      showPlayerToast('Не удалось воспроизвести трек');
    });
  }

  function computeCounts() {
    var artists = new Set(state.tracks.map(function (t) { return t.artist; }));
    var albums = new Set(state.tracks.map(function (t) { return t.album || 'Сингл'; }));
    var cats = new Set(state.tracks.map(function (t) { return t.category; }).filter(Boolean));
    var favs = state.tracks.filter(function (t) { return t.fav; });
    return {
      playlists: state.playlists.length,
      artists: artists.size,
      albums: state.tracks.length ? albums.size : 0,
      favorites: favs.length,
      categories: cats.size,
      all: state.tracks.length
    };
  }

  function renderAll() {
    var c = computeCounts();
    function setCnt(id, n) {
      var el = document.getElementById(id);
      if (el) el.textContent = n > 0 ? String(n) : '';
    }
    setCnt('cntPlaylists', c.playlists);
    setCnt('cntArtists', c.artists);
    setCnt('cntAlbums', c.albums);
    setCnt('cntFavorites', c.favorites);
    setCnt('cntCategories', c.categories);
    setCnt('cntAll', c.all);
    setCnt('sCntRecent', filterSearchSubTracks('recent').length);
    setCnt('sCntFav', c.favorites);
    setCnt('sCntAdded', c.all);
    setCnt('sCntTop', filterSearchSubTracks('top').length);
    setCnt('sCntOld', filterSearchSubTracks('old').length);
    setCnt('sCntNoCover', filterSearchSubTracks('nocover').length);
    setCnt('sCntNoLyrics', filterSearchSubTracks('nolyrics').length);
    setCnt('sCntAdded', c.all);
    setCnt('sCntTop', c.all);
    setCnt('sCntOld', c.all);
    setCnt('sCntNoCover', c.all);
    setCnt('sCntNoLyrics', c.all);

    // Home
    var homeEl = document.getElementById('homeContent');
    if (!state.tracks.length) {
      homeEl.innerHTML =
        '<div class="empty-card">' +
          '<strong>Медиатека пока пуста</strong>' +
          'Выбери аудиофайлы с устройства — они появятся здесь, в Медиатеке и в Поиске.' +
          '<div><button type="button" class="empty-cta" id="homeAddBtn">Добавить треки</button></div>' +
        '</div>';
      var b = document.getElementById('homeAddBtn');
      if (b) b.addEventListener('click', openAddMusicSheet);
    } else {
      var homeFilter = window._homeFilter || 'recent';
      var ordered = state.tracks.slice();
      if (homeFilter === 'recent') ordered.reverse();
      var heroList = ordered.slice(0, 3);
      var discSvg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5.5"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/></svg>';
      var playSvg = '<svg viewBox="0 0 24 24" fill="currentColor"><polygon points="8.6,5.8 8.6,18.2 18.6,12" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>';
      var shuffleSvg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/></svg>';
      var moreSvg = '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5.5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="18.5" cy="12" r="1.7"/></svg>';

      var chipsHtml =
        '<div class="home-chips-row">' +
          '<div class="home-chips-scroll">' +
            '<button type="button" class="home-chip' + (homeFilter === 'recent' ? ' active' : '') + '" data-hf="recent">Недавнее</button>' +
            '<button type="button" class="home-chip' + (homeFilter === 'top' ? ' active' : '') + '" data-hf="top">Топ</button>' +
            '<button type="button" class="home-chip' + (homeFilter === 'old' ? ' active' : '') + '" data-hf="old">Давно не слушал</button>' +
          '</div>' +
          '<button type="button" class="home-mix-btn" id="homeMixBtn">' + shuffleSvg + '<span>Микс</span></button>' +
        '</div>';

      var heroHtml =
        '<div class="home-hero-track" id="homeHeroTrack">' +
          heroList.map(function (t) {
            var pCount = parseInt(safeGetStorage('musica_v14_plays') || '1', 10) || 1;
            var heroCov = t.cover ? '<img src="' + t.cover + '" alt="" loading="lazy" decoding="async">' : discSvg;
            return '<div class="home-hero-card" data-play-id="' + t.id + '">' +
              '<span class="home-vinyl">' + heroCov + '</span>' +
              '<div class="home-hero-meta">' +
                '<div class="home-hero-kicker">' + (homeFilter === 'recent' ? 'Недавно' : pCount + ' просл.') + '</div>' +
                '<div class="home-hero-title">' + escapeHtml(t.title) + '</div>' +
                '<div class="home-hero-artist">' + escapeHtml(t.artist) + '</div>' +
              '</div>' +
              '<button type="button" class="home-hero-play" data-play-id="' + t.id + '" aria-label="Слушать">' + playSvg + '</button>' +
            '</div>';
          }).join('') +
        '</div>' +
        '<div class="home-hero-dots" id="homeHeroDots">' +
          heroList.map(function (_, idx) {
            return '<span class="home-dot' + (idx === 0 ? ' active' : '') + '"></span>';
          }).join('') +
        '</div>';

      var novinkiHtml =
        '<div class="home-novinki-head"><h2>Новинки</h2><button type="button" class="home-all-btn" id="homeAllBtn">Все</button></div>' +
        '<div class="home-novinki-list">' +
          ordered.slice(0, 6).map(function (t) {
            var rowCov = t.cover ? '<img src="' + t.cover + '" alt="" loading="lazy" decoding="async">' : discSvg;
            return '<div class="home-n-row" data-play-id="' + t.id + '">' +
              '<span class="home-vinyl">' + rowCov + '</span>' +
              '<div class="home-n-meta">' +
                '<div class="home-n-title">' + escapeHtml(t.title) + '</div>' +
                '<div class="home-n-artist">' + escapeHtml(t.artist) + '</div>' +
              '</div>' +
              (t.fav ? '<button type="button" class="home-fav-badge" data-toggle-fav="' + t.id + '" aria-label="Убрать из избранного"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 20.2c-.3 0-.6-.1-.85-.3C6.8 16.5 3.6 13.5 3.6 9.8 3.6 6.8 5.9 4.5 8.7 4.5c1.6 0 2.9.8 3.3 1.9.4-1.1 1.7-1.9 3.3-1.9 2.8 0 5.1 2.3 5.1 5.3 0 3.7-3.2 6.7-7.55 10.1-.25.2-.55.3-.85.3Z"/></svg></button>' : '') +
              '<button type="button" class="home-n-more" data-fav-id="' + t.id + '" aria-label="Ещё">' + moreSvg + '</button>' +
            '</div>';
          }).join('') +
        '</div>';

      homeEl.innerHTML = chipsHtml + heroHtml + novinkiHtml;

      homeEl.querySelectorAll('.home-chip').forEach(function (ch) {
        ch.addEventListener('click', function () {
          window._homeFilter = ch.dataset.hf;
          renderAll();
        });
      });
      var mixBtn = document.getElementById('homeMixBtn');
      if (mixBtn) mixBtn.addEventListener('click', function () {
        isShuffle = true;
        var rnd = state.tracks[Math.floor(Math.random() * state.tracks.length)];
        if (rnd) playTrackById(rnd.id);
      });
      var allBtn = document.getElementById('homeAllBtn');
      if (allBtn) allBtn.addEventListener('click', function () {
        showTab('library');
        var libIdx = btns.findIndex(function (b) { return b.dataset.tab === 'library'; });
        if (libIdx >= 0) tabMotion.select(libIdx);
        openLibSub('all');
      });
      homeEl.querySelectorAll('[data-play-id]').forEach(function (el) {
        el.addEventListener('click', function (e) {
          if (e.target.closest('[data-fav-id], [data-toggle-fav]')) return;
          playTrackById(el.dataset.playId);
        });
      });
      homeEl.querySelectorAll('[data-toggle-fav]').forEach(function (el) {
        el.addEventListener('click', function (e) {
          e.stopPropagation();
          var tr = state.tracks.find(function (x) { return x.id === el.dataset.toggleFav; });
          if (tr) {
            tr.fav = !tr.fav;
            saveStore();
            renderAll();
            renderPlayerSheet();
            toast(tr.fav ? 'Добавлено в любимые' : 'Убрано из любимых');
          }
        });
      });
      homeEl.querySelectorAll('[data-fav-id]').forEach(function (el) {
        el.addEventListener('click', function (e) {
          e.stopPropagation();
          var tr = state.tracks.find(function (x) { return x.id === el.dataset.favId; });
          if (tr) {
            tr.fav = !tr.fav;
            saveStore();
            renderAll();
            toast(tr.fav ? 'Добавлено в любимые' : 'Убрано из любимых');
          }
        });
      });
      var heroTrack = document.getElementById('homeHeroTrack');
      var dots = homeEl.querySelectorAll('#homeHeroDots .home-dot');
      if (heroTrack && dots.length > 1) {
        heroTrack.addEventListener('scroll', function () {
          var cardW = heroTrack.firstElementChild ? heroTrack.firstElementChild.offsetWidth + 12 : 1;
          var idx = Math.max(0, Math.min(dots.length - 1, Math.round(heroTrack.scrollLeft / cardW)));
          dots.forEach(function (d, i) { d.classList.toggle('active', i === idx); });
        }, { passive: true });
      }
    }

    // Library recent
    var recentWrap = document.getElementById('libRecentWrap');
    if (state.tracks.length) {
      recentWrap.innerHTML =
        '<div class="home-section-title">Недавно добавленные</div>' +
        renderTrackRows(state.tracks.slice().reverse().slice(0, 4));
      bindTrackActions(recentWrap);
    } else {
      recentWrap.innerHTML = '';
    }

    if (activeLibSection) renderLibSub(activeLibSection);
    if (activeSearchSub) renderSearchSub(activeSearchSub);
    renderSearchResults();
    renderMpState();
  }

  var libTitles = {
    playlists: 'Плейлисты',
    artists: 'Авторы',
    albums: 'Альбомы',
    favorites: 'Любимая музыка',
    categories: 'Категории',
    all: 'Все треки'
  };

  function openLibSub(key) {
    activeLibSection = key;
    if (key === 'playlists' && (libFilterMode === 'fav' || libFilterMode === 'downloaded')) libFilterMode = 'all';
    if (key !== 'playlists' && (libFilterMode === 'nonempty' || libFilterMode === 'empty')) libFilterMode = 'all';
    if (navHeader) navHeader.classList.toggle('lib-no-add', key !== 'playlists');
    document.getElementById('libMain').style.display = 'none';
    document.getElementById('libSub').classList.add('active');
    syncHeader('libSub', libTitles[key] || 'Раздел');
    window.scrollTo({ top: 0 });
    renderLibSub(key);
  }

  function renderLibSub(key) {
    document.getElementById('libSubTitle').textContent = libTitles[key] || 'Раздел';
    var body = document.getElementById('libSubBody');
    var _fBtn = document.getElementById('libSubFilterBtn');
    if (_fBtn) _fBtn.classList.toggle('is-filtered', libFilterMode !== 'all');
    body.classList.toggle('lib-grid-view', libViewMode === 'grid' && key !== 'playlists');
    var list = state.tracks.slice();
    if (libSortField === 'date') {
      if (libSortDir === 'desc') list.reverse();
    } else if (libSortField === 'title') {
      list.sort(function (a, b) {
        var r = String(a.title || '').localeCompare(String(b.title || ''), 'ru');
        return libSortDir === 'desc' ? -r : r;
      });
    } else if (libSortField === 'artist') {
      list.sort(function (a, b) {
        var r = String(a.artist || '').localeCompare(String(b.artist || ''), 'ru');
        return libSortDir === 'desc' ? -r : r;
      });
    } else if (libSortField === 'year') {
      list.sort(function (a, b) {
        var ya = parseInt(a.year, 10) || 0;
        var yb = parseInt(b.year, 10) || 0;
        return libSortDir === 'desc' ? (yb - ya) : (ya - yb);
      });
    }
    if (key !== 'playlists') {
      if (libFilterMode === 'fav') {
        list = list.filter(function (t) { return t.fav; });
      } else if (libFilterMode === 'downloaded') {
        list = list.filter(function (t) { return !!(t.hasAudio || t.idbKey || t.size || blobUrls[t.id]); });
      }
    }

    if (key === 'all') {
      body.innerHTML = renderTrackRows(list);
      bindTrackActions(body);
    } else if (key === 'favorites') {
      var favs = list.filter(function (t) { return t.fav; });
      body.innerHTML = favs.length ? renderTrackRows(favs) : '<div class="empty-state-center"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 20.6l-1.45-1.32C5.4 14.66 2 11.58 2 7.8 2 4.72 4.42 2.3 7.5 2.3c1.74 0 3.41.81 4.5 2.09A5.99 5.99 0 0116.5 2.3C19.58 2.3 22 4.72 22 7.8c0 3.78-3.4 6.86-8.55 11.49L12 20.6z"/></svg><p>Нажми на сердечко рядом с треком, чтобы добавить его в любимые.</p></div>';
      bindTrackActions(body);
    } else if (key === 'playlists') {
      if (navHeader) navHeader.classList.remove('in-open-playlist');
      var plList = state.playlists.slice();
      if (libFilterMode === 'nonempty') {
        plList = plList.filter(function (p) { return Array.isArray(p.tracks) && p.tracks.length > 0; });
      } else if (libFilterMode === 'empty') {
        plList = plList.filter(function (p) { return !Array.isArray(p.tracks) || p.tracks.length === 0; });
      }
      if (libSortField === 'title') {
        plList.sort(function (a, b) {
          var r = String(a.name || '').localeCompare(String(b.name || ''), 'ru');
          return libSortDir === 'desc' ? -r : r;
        });
      } else if (libSortField === 'date') {
        plList.sort(function (a, b) {
          var ta = parseInt(String(a.id || '').replace(/\D/g, ''), 10) || 0;
          var tb = parseInt(String(b.id || '').replace(/\D/g, ''), 10) || 0;
          return libSortDir === 'desc' ? (tb - ta) : (ta - tb);
        });
      } else if (libSortField === 'artist' || libSortField === 'year') {
        plList.sort(function (a, b) {
          var ca = Array.isArray(a.tracks) ? a.tracks.length : 0;
          var cb = Array.isArray(b.tracks) ? b.tracks.length : 0;
          return libSortDir === 'desc' ? (cb - ca) : (ca - cb);
        });
      }
      if (!plList.length) {
        var emptyMsg = state.playlists.length
          ? 'По этому фильтру плейлистов нет.'
          : 'Плейлистов пока нет. Нажми «+» в правом верхнем углу, чтобы создать первый.';
        body.innerHTML = '<div class="empty-state-center"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 6h10M4 11h10M4 16h6M17 15V6l4-1"/><circle cx="15" cy="16" r="2.1"/></svg><p>' + emptyMsg + '</p></div>';
      } else {
        var glowPalette = ['rgba(52,199,89,0.45)', 'rgba(250,45,72,0.42)', 'rgba(10,132,255,0.42)', 'rgba(191,90,242,0.42)', 'rgba(255,159,10,0.42)'];
        var noteIcon = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M19 3v11.5a3.5 3.5 0 11-2-3.16V6.8l-8 1.6v8.1a3.5 3.5 0 11-2-3.16V6.2c0-.72.5-1.35 1.2-1.5l9.5-1.9A1.2 1.2 0 0119 3z"/></svg>';
        if (libViewMode === 'list') {
          var chev = '<svg class="pl-list-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>';
          body.innerHTML = '<div class="pl-list-view">' + plList.map(function (pl) {
            var ids = Array.isArray(pl.tracks) ? pl.tracks : [];
            var firstTr = ids.length ? state.tracks.find(function (t) { return t.id === ids[0]; }) : null;
            var thumb = (firstTr && firstTr.cover) ? '<img src="' + firstTr.cover + '" alt="" loading="lazy" decoding="async">' : noteIcon;
            var cnt = ids.length;
            return '<button type="button" class="pl-list-row" data-pl-id="' + escapeHtml(pl.id) + '">' +
              '<div class="pl-list-thumb">' + thumb + '</div>' +
              '<div class="pl-list-meta">' +
                '<div class="pl-list-title">' + escapeHtml(pl.name) + '</div>' +
                '<div class="pl-list-sub">' + cnt + (cnt === 1 ? ' трек' : (cnt >= 2 && cnt <= 4 ? ' трека' : ' треков')) + '</div>' +
              '</div>' + chev +
            '</button>';
          }).join('') + '</div>';
        } else {
          var gfSvgDefs = '<svg width="0" height="0" style="position:absolute;pointer-events:none" aria-hidden="true"><defs><linearGradient id="gfBackGrad" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="rgba(110,112,126,0.58)"/><stop offset="100%" stop-color="rgba(34,35,42,0.72)"/></linearGradient></defs></svg>';
          var gfBackPath = 'M 18 4 C 8 4 0 12 0 22 L 0 144 C 0 156 10 166 22 166 L 178 166 C 190 166 200 156 200 144 L 200 50 C 200 38 190 28 178 28 L 116 28 C 102 28 94 20 86 12 C 78 6 70 4 58 4 Z';
          body.innerHTML = gfSvgDefs + '<div class="pl-folder-grid">' + plList.map(function (pl, pIdx) {
            var ids = Array.isArray(pl.tracks) ? pl.tracks : [];
            var plTracks = ids.map(function (id) { return state.tracks.find(function (t) { return t.id === id; }); }).filter(Boolean);
            var covers = plTracks.slice(0, 3);
            var cL = covers[1], cC = covers[0], cR = covers[2];
            var peek = function (tr, cls) {
              if (!tr) return '';
              var inner = tr.cover ? '<img src="' + tr.cover + '" alt="" loading="lazy" decoding="async">' : noteIcon;
              return '<div class="gf-peek-card ' + cls + '">' + inner + '</div>';
            };
            var hasPeek = covers.length > 0;
            var glow;
            if (pl.glow) {
              glow = pl.glow;
            } else if (typeof pl.colorIdx === 'number') {
              glow = glowPalette[Math.abs(pl.colorIdx) % glowPalette.length];
            } else {
              var _h = 0, _sid = String(pl.id || pl.name || '');
              for (var _hi = 0; _hi < _sid.length; _hi++) _h = ((_h * 31) + _sid.charCodeAt(_hi)) | 0;
              glow = glowPalette[Math.abs(_h) % glowPalette.length];
            }
            var cnt = ids.length;
            return '<button type="button" class="pl-folder glass-folder" data-pl-id="' + escapeHtml(pl.id) + '" style="--pl-glow:' + glow + '">' +
              '<div class="gf-wrap">' +
                '<svg class="gf-back" viewBox="0 0 200 168" preserveAspectRatio="none" aria-hidden="true"><path d="' + gfBackPath + '"/></svg>' +
                (hasPeek ? '<div class="gf-peek">' + peek(cL, 'p-left') + peek(cR, 'p-right') + peek(cC, 'p-center') + '</div>' : '') +
                '<div class="gf-front">' +
                  '<div class="gf-front-glow"></div>' +
                  '<div class="gf-title">' + escapeHtml(pl.name) + '</div>' +
                  '<div class="gf-count">' + cnt + (cnt === 1 ? ' трек' : (cnt >= 2 && cnt <= 4 ? ' трека' : ' треков')) + '</div>' +
                '</div>' +
              '</div>' +
            '</button>';
          }).join('') + '</div>';
          body.querySelectorAll('.pl-folder.glass-folder').forEach(function (card) {
            var setSpot = function (e) {
              var r = card.getBoundingClientRect();
              var x = ((e.clientX - r.left) / Math.max(1, r.width)) * 100;
              var y = ((e.clientY - r.top) / Math.max(1, r.height)) * 100;
              card.style.setProperty('--gx', x.toFixed(1) + '%');
              card.style.setProperty('--gy', y.toFixed(1) + '%');
            };
            card.addEventListener('pointerdown', function (e) { card.classList.add('is-pressed'); setSpot(e); });
            card.addEventListener('pointermove', function (e) { if (card.classList.contains('is-pressed')) setSpot(e); });
            ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) {
              card.addEventListener(ev, function () { card.classList.remove('is-pressed'); });
            });
          });
        }
        window._renderOpenPlaylist = function (plId) {
          var pl = state.playlists.find(function (x) { return x.id === plId; });
          if (!pl) { renderLibSub('playlists'); return; }
          window._currentOpenPlId = pl.id;
          var ids = Array.isArray(pl.tracks) ? pl.tracks : [];
          var trs = ids.map(function (id) { return state.tracks.find(function (t) { return t.id === id; }); }).filter(Boolean);
          document.getElementById('navCompactTitle').textContent = pl.name;
          var lt = document.getElementById('libSubTitle');
          if (lt) lt.textContent = pl.name;
          var listHtml = trs.length
            ? renderTrackRows(trs)
            : '<div class="empty-state-center"><p>В плейлисте «' + escapeHtml(pl.name) + '» пока нет треков. Нажми «+» в правом верхнем углу, чтобы добавить.</p></div>';
          body.classList.toggle('lib-grid-view', libViewMode === 'grid');
          body.innerHTML = listHtml;
          bindTrackActions(body);
          if (navHeader) navHeader.classList.add('in-open-playlist');
        };
        body.querySelectorAll('[data-pl-id]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            window._renderOpenPlaylist(btn.dataset.plId);
          });
        });
      }
    } else if (key === 'artists') {
      var names = Array.from(new Set(list.map(function (t) { return t.artist; })));
      body.innerHTML = names.length
        ? '<div class="lib-rows">' + names.map(function (a) {
            var cnt = list.filter(function (t) { return t.artist === a; }).length;
            return '<button type="button" class="lib-card"><span class="lib-name">' + escapeHtml(a) + '</span><span class="lib-count">' + cnt + '</span></button>';
          }).join('') + '</div>'
        : '<div class="empty-state-center"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="8" r="3.6"/><path d="M5 20a7 7 0 0 1 14 0"/></svg><p>Авторы появятся из ID3-тегов после добавления треков.</p></div>';
    } else {
      if (key === 'albums') {
        body.innerHTML = '<div class="empty-state-center"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="4" y="9" width="16" height="12" rx="3"/><path d="M7 6h10M9 3h6"/></svg><p>Альбомы появятся из ID3-тегов или при редактировании трека.</p></div>';
      } else {
        body.innerHTML = '<div class="empty-state-center"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M20.5 13.5l-7 7a2 2 0 0 1-2.8 0L3 12.8V4h8.8l8.7 8.7a2 2 0 0 1 0 .8z"/><circle cx="7.5" cy="8.5" r="1.3"/></svg><p>' + escapeHtml(libTitles[key]) + ' появятся после добавления треков и тегов.</p></div>';
      }
    }
  }

  var searchSubTitles = {
    all: 'Все треки',
    recent: 'Недавно слушали',
    favorites: 'Любимые',
    added: 'Недавно добавлено',
    top: 'Топ прослушиваний',
    old: 'Давно не слушал',
    nocover: 'Без обложки',
    nolyrics: 'Без текста'
  };
  function getSearchSubTitle(key) {
    if (!key) return 'Подборка';
    if (key.indexOf('cat:') === 0) return key.slice(4);
    return searchSubTitles[key] || libTitles[key] || 'Подборка';
  }
  function filterSearchSubTracks(key) {
    var all = state.tracks.slice();
    if (!key || key === 'all') return all;
    if (key === 'favorites') return all.filter(function (t) { return t.fav; });
    if (key === 'nocover') return all.filter(function (t) { return !t.cover; });
    if (key === 'nolyrics') return all.filter(function (t) { return !t.lyrics || !String(t.lyrics).trim(); });
    if (key === 'added') return all.slice().reverse();
    if (key === 'recent') return all.filter(function (t) { return t.lastPlayed; }).sort(function (a, b) { return (b.lastPlayed || 0) - (a.lastPlayed || 0); });
    if (key === 'top') return all.filter(function (t) { return (t.plays || 0) > 0; }).sort(function (a, b) { return (b.plays || 0) - (a.plays || 0); });
    if (key === 'old') return all.filter(function (t) { return !t.lastPlayed; }).concat(all.filter(function (t) { return t.lastPlayed; }).sort(function (a, b) { return (a.lastPlayed || 0) - (b.lastPlayed || 0); }));
    if (key.indexOf('cat:') === 0) {
      var cat = key.slice(4).toLowerCase();
      return all.filter(function (t) {
        var hay = [t.category, t.genre, t.album, t.title, t.artist].filter(Boolean).join(' ').toLowerCase();
        return hay.indexOf(cat) !== -1;
      });
    }
    return all;
  }

  function openSearchSub(key) {
    activeSearchSub = key;
    document.getElementById('searchMain').style.display = 'none';
    document.getElementById('searchSub').classList.add('active');
    syncHeader('searchSub', getSearchSubTitle(key));
    window.scrollTo({ top: 0 });
    renderSearchSub(key);
  }

  function renderSearchSub(key) {
    var title = getSearchSubTitle(key);
    document.getElementById('searchSubTitle').textContent = title;
    var body = document.getElementById('searchSubBody');
    var list = filterSearchSubTracks(key);
    if (!list.length) {
      var hint = key && key.indexOf('cat:') === 0
        ? 'В категории «' + escapeHtml(title) + '» пока нет треков. Добавь категорию в редактировании трека.'
        : 'В подборке «' + escapeHtml(title) + '» пока нет треков.';
      body.innerHTML = '<div class="empty-state-center"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M9 12h6"/></svg><p>' + hint + '</p></div>';
      return;
    }
    body.innerHTML = renderTrackRows(list);
    bindTrackActions(body);
  }

  function renderSearchResults() {
    var q = document.getElementById('searchInput').value.trim().toLowerCase();
    var res = document.getElementById('searchResults');
    var grid = document.getElementById('genreGrid');

    if (!q) {
      res.style.display = 'none';
      grid.style.display = '';
      return;
    }
    grid.style.display = 'none';
    res.style.display = '';
    var hits = state.tracks.filter(function (t) {
      return (t.title + ' ' + t.artist).toLowerCase().indexOf(q) !== -1;
    });
    res.innerHTML = hits.length
      ? renderTrackRows(hits)
      : '<div class="empty-card">Ничего не найдено по запросу «' + escapeHtml(q) + '».</div>';
    bindTrackActions(res);
  }

  function pickAudioFiles() {
    document.getElementById('hiddenAudioPicker').click();
  }

  document.getElementById('hiddenAudioPicker').addEventListener('change', async function (e) {
    var files = Array.prototype.slice.call(e.target.files || []);
    if (!files.length) return;
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (_) {}
    toast('Импорт: ' + files.length + '…');
    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      var fallback = parseFileName(f.name);
      var ext = (f.name.split('.').pop() || '').toLowerCase();
      var tags = {};
      try {
        tags = (ext === 'm4a' || ext === 'aac' || ext === 'mp4') ? await readM4ATags(f) : await readID3(f);
      } catch (_) {}
      var tid = 't_' + Date.now() + '_' + i + '_' + Math.random().toString(36).slice(2, 6);
      try { blobUrls[tid] = URL.createObjectURL(f); } catch (_) {}
      var coverUrl = '';
      if (tags.coverBlob) {
        coverUrl = await blobToCoverDataUrl(tags.coverBlob, 600) || '';
        if (coverUrl) await idbPutRecord('covers', { id: tid, dataUrl: coverUrl });
      }
      try {
        var ab = await f.arrayBuffer();
        await idbPutRecord('audio', { id: tid, buffer: ab, mime: f.type || 'audio/mpeg', name: f.name, size: f.size || ab.byteLength });
        _audioMemAvailable.add(tid);
      } catch (_) {}
      var trObj = {
        id: tid,
        title: tags.title || fallback.title,
        artist: tags.artist || fallback.artist,
        album: tags.album || '',
        genre: tags.genre || '',
        category: '',
        fav: false
      };
      if (coverUrl) trObj.cover = coverUrl;
      state.tracks.push(trObj);
    }
    saveStore();
    renderAll();
    renderMpState();
    toast('Сохранено офлайн: ' + files.length);
    if (typeof closeAddMusicSheet === 'function') closeAddMusicSheet();
    e.target.value = '';
  });

  /* Wire DOM events */
  document.querySelectorAll('#view-library .lib-card').forEach(function (btn) {
    btn.addEventListener('click', function () { openLibSub(btn.dataset.lib); });
  });
  document.querySelectorAll('#genreGrid .browse-tile, #genreGrid .sq-row').forEach(function (btn) {
    btn.addEventListener('click', function () { openSearchSub(btn.dataset.browse); });
  });
  document.getElementById('morphLeftBack').addEventListener('click', function () {
    if (activeTab === 'library' && activeLibSection === 'playlists' && window._currentOpenPlId) {
      window._currentOpenPlId = null;
      if (navHeader) navHeader.classList.remove('in-open-playlist');
      document.getElementById('navCompactTitle').textContent = 'Плейлисты';
      renderLibSub('playlists');
      return;
    }
    if (activeTab === 'library' && activeLibSection) {
      activeLibSection = null;
      window._currentOpenPlId = null;
      if (navHeader) navHeader.classList.remove('lib-no-add', 'in-open-playlist');
      document.getElementById('libSub').classList.remove('active');
      document.getElementById('libMain').style.display = '';
      syncHeader('library', 'Медиатека');
    } else if (activeTab === 'search' && activeSearchSub) {
      activeSearchSub = null;
      document.getElementById('searchSub').classList.remove('active');
      document.getElementById('searchMain').style.display = '';
      syncHeader('search', 'Поиск');
    }
  });

  document.getElementById('shuffleAllBtn').addEventListener('click', function () { if (!state.tracks.length) { openAddMusicSheet(); return; } var rnd = state.tracks[Math.floor(Math.random() * state.tracks.length)]; playTrackById(rnd.id); toast('Перемешано'); });
  document.getElementById('openAddFromLib').addEventListener('click', openAddMusicSheet);
  document.getElementById('btnSearchAdd').addEventListener('click', openAddMusicSheet);

  /* === Add Music Sheet Controller === */
  var addMusicBackdrop = document.getElementById('addMusicBackdrop');
  var addMusicSheet = document.getElementById('addMusicSheet');
  var addMusicDoneBtn = document.getElementById('addMusicDoneBtn');
  var addPickFilesBtn = document.getElementById('addPickFilesBtn');
  var addUrlInput = document.getElementById('addUrlInput');
  var addUrlSubmitBtn = document.getElementById('addUrlSubmitBtn');
  var _addOfflineEnabled = safeGetStorage('musica_v14_add_offline') !== '0';
  var _addSwInited = false;

  function openAddMusicSheet() {
    if (!addMusicSheet || !addMusicBackdrop) { pickAudioFiles(); return; }
    addMusicBackdrop.classList.add('open');
    addMusicSheet.classList.add('open');
    if (typeof ensureRealGlass === 'function' && addMusicDoneBtn) {
      try { ensureRealGlass(addMusicDoneBtn, 'capsule', true); } catch (e) {}
    }
    if (!_addSwInited) {
      _addSwInited = true;
      var swEl = document.getElementById('swAddSaveOffline');
      if (swEl) {
        var fill = swEl.querySelector('[data-lg-fill]');
        var pill = swEl.querySelector('[data-lg-thumb]');
        swEl.setAttribute('aria-checked', String(_addOfflineEnabled));
        if (fill) fill.style.opacity = _addOfflineEnabled ? '1' : '0';
        if (pill) {
          pill.style.width = '37px';
          pill.style.height = '24px';
          pill.style.transform = _addOfflineEnabled ? 'translate3d(24px, 2px, 0)' : 'translate3d(2px, 2px, 0)';
        }
        try {
          if (api && typeof api.SwitchMotion === 'function' && fill && pill) {
            var swAdd = new api.SwitchMotion(engine, { control: swEl, fill: fill, pill: pill }, _addOfflineEnabled, function (next) {
              _addOfflineEnabled = !!next;
              swEl.setAttribute('aria-checked', String(_addOfflineEnabled));
              safeSetStorage('musica_v14_add_offline', _addOfflineEnabled ? '1' : '0');
            });
            swAdd.layout();
            if (typeof _switchMotionRefs !== 'undefined') _switchMotionRefs.push(swAdd);
            requestAnimationFrame(function () {
              try { swAdd.layout(); if (typeof swAdd.warm === 'function') swAdd.warm(); } catch (e) {}
            });
          } else {
            swEl.addEventListener('click', function () {
              _addOfflineEnabled = !_addOfflineEnabled;
              swEl.setAttribute('aria-checked', String(_addOfflineEnabled));
              if (fill) fill.style.opacity = _addOfflineEnabled ? '1' : '0';
              if (pill) pill.style.transform = _addOfflineEnabled ? 'translate3d(24px, 2px, 0)' : 'translate3d(2px, 2px, 0)';
              safeSetStorage('musica_v14_add_offline', _addOfflineEnabled ? '1' : '0');
            });
          }
        } catch (e) {}
      }
    }
    try { if (engine && engine.invalidate) engine.invalidate(); if (engine && engine.wake) engine.wake(); } catch (e) {}
  }

  function closeAddMusicSheet() {
    if (addMusicBackdrop) addMusicBackdrop.classList.remove('open');
    if (addMusicSheet) addMusicSheet.classList.remove('open');
  }

  async function addTrackFromUrl() {
    if (!addUrlInput) return;
    var raw = String(addUrlInput.value || '').trim();
    if (!raw) { toast('Вставь прямую ссылку на аудио'); addUrlInput.focus(); return; }
    if (!/^https?:\/\//i.test(raw)) { toast('Ссылка должна начинаться с https:// или http://'); return; }
    if (/(youtube\.com|youtu\.be|spotify\.com|music\.apple\.com)/i.test(raw)) {
      toast('YouTube, Spotify и Apple Music не поддерживаются');
      return;
    }
    var fname = '';
    try {
      var uObj = new URL(raw);
      fname = decodeURIComponent(uObj.pathname.split('/').pop() || '');
    } catch (e) {}
    var fallback = parseFileName(fname || 'Online Track');
    var tid = 't_' + Date.now() + '_u_' + Math.random().toString(36).slice(2, 6);
    var savedOffline = false;
    if (_addOfflineEnabled) {
      toast('Загрузка для офлайна…');
      try {
        var resp = await fetch(raw);
        if (!resp.ok) throw new Error('HTTP ' + resp.status);
        var ab = await resp.arrayBuffer();
        var mime = resp.headers.get('content-type') || 'audio/mpeg';
        var ok = await idbPutRecord('audio', { id: tid, buffer: ab, mime: mime, name: fname || (tid + '.mp3'), size: ab.byteLength });
        if (ok) {
          _audioMemAvailable.add(tid);
          try { blobUrls[tid] = URL.createObjectURL(new Blob([ab], { type: mime })); } catch (_) {}
          savedOffline = true;
        }
      } catch (err) {
        savedOffline = false;
      }
    }
    var trObj = {
      id: tid,
      title: fallback.title || 'Аудио по ссылке',
      artist: fallback.artist || 'Из сети',
      album: '',
      genre: '',
      category: '',
      fav: false,
      streamUrl: raw
    };
    state.tracks.push(trObj);
    saveStore();
    renderAll();
    renderMpState();
    addUrlInput.value = '';
    if (_addOfflineEnabled && savedOffline) toast('Сохранено офлайн: ' + trObj.title);
    else if (_addOfflineEnabled && !savedOffline) toast('Добавлено онлайн (CORS ограничил скачивание)');
    else toast('Добавлено по ссылке (0 МБ)');
  }

  if (addMusicBackdrop) addMusicBackdrop.addEventListener('click', closeAddMusicSheet);
  if (addMusicDoneBtn) addMusicDoneBtn.addEventListener('click', closeAddMusicSheet);
  if (addPickFilesBtn) addPickFilesBtn.addEventListener('click', function () {
    pickAudioFiles();
  });
  if (addUrlSubmitBtn) addUrlSubmitBtn.addEventListener('click', addTrackFromUrl);
  if (addUrlInput) addUrlInput.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); addTrackFromUrl(); }
  });

  if (addMusicSheet) {
    var _amDragActive = false, _amStartY = 0, _amStartT = 0, _amCurDy = 0, _amPtrId = null;
    function _resetAddDragStyle() {
      addMusicSheet.classList.remove('is-dragging');
      if (addMusicBackdrop) addMusicBackdrop.classList.remove('is-dragging');
      addMusicSheet.style.transform = '';
      if (addMusicBackdrop) addMusicBackdrop.style.opacity = '';
    }
    addMusicSheet.addEventListener('pointerdown', function (e) {
      if (!addMusicSheet.classList.contains('open')) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (e.target && e.target.closest && e.target.closest('input, button, [data-lg-switch]')) return;
      _amDragActive = true;
      _amPtrId = e.pointerId;
      _amStartY = e.clientY;
      _amStartT = performance.now();
      _amCurDy = 0;
      addMusicSheet.classList.add('is-dragging');
      if (addMusicBackdrop) addMusicBackdrop.classList.add('is-dragging');
      try { addMusicSheet.setPointerCapture(e.pointerId); } catch (err) {}
    });
    addMusicSheet.addEventListener('pointermove', function (e) {
      if (!_amDragActive || _amPtrId !== e.pointerId) return;
      var dy = e.clientY - _amStartY;
      _amCurDy = dy;
      var shift = dy > 0 ? dy : dy * 0.16;
      addMusicSheet.style.transform = 'translate3d(0, ' + shift.toFixed(1) + 'px, 0)';
      if (addMusicBackdrop) {
        var fade = Math.max(0, Math.min(1, 1 - Math.max(0, dy) / 320));
        addMusicBackdrop.style.opacity = fade.toFixed(3);
      }
      if (dy > 4) e.preventDefault();
    });
    ['pointerup', 'pointercancel'].forEach(function (ev) {
      addMusicSheet.addEventListener(ev, function (e) {
        if (!_amDragActive || _amPtrId !== e.pointerId) return;
        _amDragActive = false;
        _amPtrId = null;
        try { addMusicSheet.releasePointerCapture(e.pointerId); } catch (err) {}
        var dt = Math.max(16, performance.now() - _amStartT);
        var vel = _amCurDy / dt;
        var shouldClose = _amCurDy > 88 || (_amCurDy > 36 && vel > 0.45);
        _resetAddDragStyle();
        if (shouldClose) closeAddMusicSheet();
      });
    });
  }


  /* === Shared WebGL Liquid Glass Helper for Modals & Popovers === */
  var _mountedPolishGlass = new WeakSet();
  function ensureRealGlass(el, radius, isInteractive) {
    if (!el || !api || typeof api.glass !== 'function') return;
    if (_mountedPolishGlass.has(el)) return;
    _mountedPolishGlass.add(el);
    var interactive = (isInteractive === true);
    try {
      var g = api.glass(el, {
        radius: radius,
        material: safeGetStorage('musica_v14_glass_preset') || 'headerFrost',
        appearance: currentTheme(),
        interactive: interactive
      });
      glassHandles.push({ handle: g, radius: radius });
    } catch (e) {}
  }
  function wakeGlassFor(el) {
    if (engine && typeof engine.drive === 'function' && el) {
      var _stop = engine.drive(el);
      setTimeout(function () { if (_stop) _stop(); }, 650);
    }
    try { if (engine && engine.forceWalk) engine.forceWalk(); } catch (e) {}
    try { if (engine && engine.invalidate) engine.invalidate(); } catch (e) {}
    try { if (engine && engine.wake) engine.wake(); } catch (e) {}
  }

  var libFilterMode = safeGetStorage('musica_v14_filter_mode', 'all');
  var libViewMode = safeGetStorage('musica_v14_view_mode', 'list');
  var libSortField = safeGetStorage('musica_v14_sort_field', 'date');
  var libSortDir = safeGetStorage('musica_v14_sort_dir', 'desc');

  /* === Create Playlist / Category Real WebGL Glass Modal === */
  var plModalOverlay = document.getElementById('plModalOverlay');
  var plModalCard = document.getElementById('plModalCard');
  var plModalTitle = document.getElementById('plModalTitle');
  var plModalSub = document.getElementById('plModalSub');
  var plModalInput = document.getElementById('plModalInput');
  var plModalErr = document.getElementById('plModalErr');
  var plModalCancel = document.getElementById('plModalCancel');
  var plModalCreate = document.getElementById('plModalCreate');
  var _plModalMode = 'playlist';
  var _plRenameTargetId = null;

  function openCreatePlaylistModal(mode) {
    if (!plModalOverlay || !plModalInput) return;
    _plModalMode = (mode === 'category' || mode === 'rename') ? mode : 'playlist';
    if (_plModalMode === 'rename') {
      var _rpl = state.playlists.find(function (x) { return x.id === _plRenameTargetId; });
      if (plModalTitle) plModalTitle.textContent = 'Переименовать плейлист';
      if (plModalSub) plModalSub.textContent = 'Введи новое название';
      if (plModalCreate) plModalCreate.innerHTML = '<span>Сохранить</span>';
      plModalInput.placeholder = 'Название плейлиста';
      plModalInput.value = _rpl ? _rpl.name : '';
    } else if (_plModalMode === 'category') {
      if (plModalTitle) plModalTitle.textContent = 'Новая категория';
      if (plModalSub) plModalSub.textContent = 'Название жанра или тега для фильтра';
      if (plModalCreate) plModalCreate.innerHTML = '<span>Создать</span>';
      plModalInput.placeholder = 'Например: Лоу-фай, Спорт';
      plModalInput.value = '';
    } else {
      if (plModalTitle) plModalTitle.textContent = 'Новый плейлист';
      if (plModalSub) plModalSub.textContent = 'Придумай название для подборки';
      if (plModalCreate) plModalCreate.innerHTML = '<span>Создать</span>';
      plModalInput.placeholder = 'Название плейлиста';
      plModalInput.value = 'Новый плейлист';
    }
    plModalErr.textContent = '';
    ensureRealGlass(plModalCard, 26, false);
    ensureRealGlass(plModalCancel, 'capsule', true);
    ensureRealGlass(plModalCreate, 'capsule', true);
    plModalOverlay.classList.add('open');
    plModalOverlay.setAttribute('aria-hidden', 'false');
    wakeGlassFor(plModalCard);
    setTimeout(function () {
      plModalInput.focus();
      if (_plModalMode === 'playlist' || _plModalMode === 'rename') plModalInput.select();
    }, 60);
  }
  function closeCreatePlaylistModal() {
    if (!plModalOverlay) return;
    plModalOverlay.classList.remove('open');
    plModalOverlay.setAttribute('aria-hidden', 'true');
  }
  function submitCreatePlaylistModal() {
    var name = (plModalInput && plModalInput.value ? plModalInput.value : '').trim();
    if (!name) {
      if (plModalErr) plModalErr.textContent = _plModalMode === 'category' ? 'Введи название категории' : 'Введи название плейлиста';
      if (plModalInput) plModalInput.focus();
      return;
    }
    if (_plModalMode === 'rename') {
      var _targetPl = state.playlists.find(function (x) { return x.id === _plRenameTargetId; });
      if (_targetPl) {
        _targetPl.name = name;
        saveStore();
        renderAll();
        closeCreatePlaylistModal();
        if (typeof window._renderOpenPlaylist === 'function') window._renderOpenPlaylist(_targetPl.id);
        toast('Переименовано в «' + name + '»');
      }
      return;
    }
    if (_plModalMode === 'category') {
      if (!Array.isArray(state.customCategories)) state.customCategories = [];
      if (state.customCategories.indexOf(name) === -1) state.customCategories.push(name);
      saveStore();
      renderAll();
      if (activeLibSection) renderLibSub(activeLibSection);
      closeCreatePlaylistModal();
      toast('Категория «' + name + '» добавлена');
      return;
    }
    state.playlists.push({ id: 'pl_' + Date.now(), name: name, tracks: [], colorIdx: state.playlists.length % 5 });
    saveStore();
    renderAll();
    if (activeLibSection === 'playlists') renderLibSub('playlists');
    closeCreatePlaylistModal();
    toast('Плейлист «' + name + '» создан');
  }
  if (plModalCancel) plModalCancel.addEventListener('click', closeCreatePlaylistModal);
  if (plModalCreate) plModalCreate.addEventListener('click', submitCreatePlaylistModal);
  if (plModalOverlay) {
    plModalOverlay.addEventListener('click', function (e) {
      if (e.target === plModalOverlay) closeCreatePlaylistModal();
    });
  }
  if (plModalInput) {
    plModalInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') submitCreatePlaylistModal();
      else if (e.key === 'Escape') closeCreatePlaylistModal();
    });
    plModalInput.addEventListener('input', function () {
      if (plModalErr) plModalErr.textContent = '';
    });
  }


  /* === Step 3 Helpers: Playlist Track Picker, Rename & Delete Confirm === */
  var plPickerOverlay = document.getElementById('plPickerOverlay');
  var plPickerCard = document.getElementById('plPickerCard');
  var plPickerList = document.getElementById('plPickerList');
  var plPickerDone = document.getElementById('plPickerDone');
  var plDeleteOverlay = document.getElementById('plDeleteOverlay');
  var plDeleteCard = document.getElementById('plDeleteCard');
  var plDeleteSub = document.getElementById('plDeleteSub');
  var plDeleteCancel = document.getElementById('plDeleteCancel');
  var plDeleteConfirm = document.getElementById('plDeleteConfirm');
  var _activePickerPlId = null;
  var _pendingDeletePlId = null;

  window._openPlRename = function (plId) {
    _plRenameTargetId = plId;
    openCreatePlaylistModal('rename');
  };
  var plPickerSearch = document.getElementById('plPickerSearch');
  function renderPlPickerRows(pl, q) {
    if (!plPickerList) return;
    var query = String(q || '').trim().toLowerCase();
    var rows = state.tracks.filter(function (t) {
      if (!query) return true;
      return String(t.title || '').toLowerCase().indexOf(query) !== -1 ||
             String(t.artist || '').toLowerCase().indexOf(query) !== -1 ||
             String(t.album || '').toLowerCase().indexOf(query) !== -1;
    });
    if (!state.tracks.length) {
      plPickerList.innerHTML = '<div class="empty-state-center" style="padding:18px 8px"><p>В медиатеке пока нет треков. Сначала добавь аудиофайлы.</p></div>';
      return;
    }
    if (!rows.length) {
      plPickerList.innerHTML = '<div class="empty-state-center" style="padding:18px 8px"><p>Ничего не найдено по запросу «' + escapeHtml(q) + '».</p></div>';
      return;
    }
    plPickerList.innerHTML = rows.map(function (t) {
      var isIn = pl.tracks.indexOf(t.id) !== -1;
      return '<button type="button" class="pl-picker-row' + (isIn ? ' is-in' : '') + '" data-pick-tid="' + escapeHtml(t.id) + '">' +
        '<div class="pl-picker-meta">' +
          '<div class="pl-picker-title">' + escapeHtml(t.title || 'Без названия') + '</div>' +
          '<div class="pl-picker-sub">' + escapeHtml(t.artist || 'Неизвестный автор') + '</div>' +
        '</div>' +
        '<span class="pl-picker-chk">' + (isIn ? '✓' : '') + '</span>' +
      '</button>';
    }).join('');
    plPickerList.querySelectorAll('[data-pick-tid]').forEach(function (row) {
      row.addEventListener('click', function () {
        var tid = row.dataset.pickTid;
        var idx = pl.tracks.indexOf(tid);
        if (idx === -1) {
          pl.tracks.push(tid);
          row.classList.add('is-in');
          row.querySelector('.pl-picker-chk').textContent = '✓';
        } else {
          pl.tracks.splice(idx, 1);
          row.classList.remove('is-in');
          row.querySelector('.pl-picker-chk').textContent = '';
        }
        saveStore();
        renderAll();
      });
    });
  }
  if (plPickerSearch) {
    plPickerSearch.addEventListener('input', function () {
      var pl = state.playlists.find(function (x) { return x.id === _activePickerPlId; });
      if (pl) renderPlPickerRows(pl, plPickerSearch.value);
    });
  }
  window._openPlPicker = function (plId) {
    var pl = state.playlists.find(function (x) { return x.id === plId; });
    if (!pl || !plPickerOverlay || !plPickerList) return;
    _activePickerPlId = plId;
    if (!Array.isArray(pl.tracks)) pl.tracks = [];
    if (plPickerSearch) plPickerSearch.value = '';
    renderPlPickerRows(pl, '');
    ensureRealGlass(plPickerCard, 26, false);
    ensureRealGlass(document.getElementById('plPickerSearchWrap'), 'capsule', true);
    ensureRealGlass(plPickerDone, 'capsule', true);
    plPickerOverlay.classList.add('open');
    plPickerOverlay.setAttribute('aria-hidden', 'false');
    wakeGlassFor(plPickerCard);
  };
  function closePlPicker() {
    if (!plPickerOverlay) return;
    plPickerOverlay.classList.remove('open');
    plPickerOverlay.setAttribute('aria-hidden', 'true');
    if (_activePickerPlId && typeof window._renderOpenPlaylist === 'function') {
      window._renderOpenPlaylist(_activePickerPlId);
    }
  }
  if (plPickerDone) plPickerDone.addEventListener('click', closePlPicker);
  if (plPickerOverlay) plPickerOverlay.addEventListener('click', function (e) { if (e.target === plPickerOverlay) closePlPicker(); });

  window._openPlDelete = function (plId) {
    var pl = state.playlists.find(function (x) { return x.id === plId; });
    if (!pl || !plDeleteOverlay) return;
    _pendingDeletePlId = plId;
    if (plDeleteSub) plDeleteSub.textContent = '«' + pl.name + '» будет удалён. Треки останутся в медиатеке.';
    ensureRealGlass(plDeleteCard, 26, false);
    ensureRealGlass(plDeleteCancel, 'capsule', true);
    ensureRealGlass(plDeleteConfirm, 'capsule', true);
    plDeleteOverlay.classList.add('open');
    plDeleteOverlay.setAttribute('aria-hidden', 'false');
    wakeGlassFor(plDeleteCard);
  };
  function closePlDelete() {
    if (!plDeleteOverlay) return;
    plDeleteOverlay.classList.remove('open');
    plDeleteOverlay.setAttribute('aria-hidden', 'true');
  }
  if (plDeleteCancel) plDeleteCancel.addEventListener('click', closePlDelete);
  if (plDeleteOverlay) plDeleteOverlay.addEventListener('click', function (e) { if (e.target === plDeleteOverlay) closePlDelete(); });
  if (plDeleteConfirm) plDeleteConfirm.addEventListener('click', function () {
    if (_pendingDeletePlId) {
      state.playlists = state.playlists.filter(function (x) { return x.id !== _pendingDeletePlId; });
      saveStore();
      renderAll();
      window._currentOpenPlId = null;
      _pendingDeletePlId = null;
      closePlDelete();
      document.getElementById('navCompactTitle').textContent = 'Плейлисты';
      renderLibSub('playlists');
      toast('Плейлист удалён');
    }
  });

  /* === Popover Helpers === */
  var libMoreOverlay = document.getElementById('libMoreOverlay');
  var libMoreMenu = document.getElementById('libMoreMenu');
  var libFilterOverlay = document.getElementById('libFilterOverlay');
  var libFilterMenu = document.getElementById('libFilterMenu');
  var libAddOverlay = document.getElementById('libAddOverlay');
  var libAddMenu = document.getElementById('libAddMenu');

  function closeAllLibPopovers() {
    [libMoreOverlay, libFilterOverlay, libAddOverlay].forEach(function (ov) {
      if (ov) {
        ov.classList.remove('open');
        ov.setAttribute('aria-hidden', 'true');
      }
    });
  }
  function closeLibMoreMenu() {
    if (libMoreOverlay) {
      libMoreOverlay.classList.remove('open');
      libMoreOverlay.setAttribute('aria-hidden', 'true');
    }
  }
  function syncLibSortMenus() {
    if (libMoreMenu) {
      libMoreMenu.querySelectorAll('.lg-pop-item[data-view]').forEach(function (btn) {
        btn.classList.toggle('active', btn.dataset.view === libViewMode);
      });
      libMoreMenu.querySelectorAll('.lg-pop-item[data-sort]').forEach(function (btn) {
        btn.classList.toggle('active', btn.dataset.sort === libSortField);
      });
      var st = document.getElementById('sortSubTitle');
      var sd = document.getElementById('sortSubDate');
      var sa = document.getElementById('sortSubArtist');
      var sy = document.getElementById('sortSubYear');
      if (st) st.textContent = (libSortField === 'title') ? (libSortDir === 'asc' ? 'А–Я' : 'Я–А') : '';
      if (sd) sd.textContent = (libSortField === 'date') ? (libSortDir === 'desc' ? 'Сначала новые' : 'Сначала старые') : '';
      if (sa) sa.textContent = (libSortField === 'artist') ? (libSortDir === 'asc' ? 'А–Я' : 'Я–А') : '';
      if (sy) sy.textContent = (libSortField === 'year') ? (libSortDir === 'desc' ? 'Сначала новые' : 'Сначала старые') : '';
    }
  }
  function renderLibFilterItems() {
    var wrap = document.getElementById('libFilterItems');
    if (!wrap) return;
    var allLabel = 'Все';
    if (activeLibSection === 'all') allLabel = 'Все песни';
    else if (activeLibSection === 'albums') allLabel = 'Все альбомы';
    else if (activeLibSection === 'artists') allLabel = 'Все авторы';
    else if (activeLibSection === 'favorites') allLabel = 'Все любимые';
    else if (activeLibSection === 'categories') allLabel = 'Все категории';
    else if (activeLibSection === 'playlists') allLabel = 'Все плейлисты';

    var icoAll = '<svg class="lm-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>';
    var icoFav = '<svg class="lm-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3.5l2.6 5.3 5.9.8-4.2 4.1 1 5.8-5.3-2.8-5.3 2.8 1-5.8-4.2-4.1 5.9-.8z"/></svg>';
    var icoDl  = '<svg class="lm-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v7M8.8 12.2L12 15.4l3.2-3.2"/></svg>';

    var opts = [
      { key: 'all', label: allLabel, ico: icoAll }
    ];
    if (activeLibSection === 'playlists') {
      opts.push({ key: 'nonempty', label: 'С треками', ico: icoFav });
      opts.push({ key: 'empty', label: 'Пустые', ico: icoDl });
    } else {
      if (activeLibSection !== 'favorites') opts.push({ key: 'fav', label: 'Избранное', ico: icoFav });
      opts.push({ key: 'downloaded', label: 'Загруженные', ico: icoDl });
    }

    wrap.innerHTML = opts.map(function (o) {
      var active = libFilterMode === o.key ? ' active' : '';
      return '<button type="button" class="lg-pop-item has-icon' + active + '" data-fmode="' + o.key + '" role="menuitem">' +
        '<span class="lm-left">' + o.ico + '<span>' + escapeHtml(o.label) + '</span></span>' +
        '<span class="lm-check">✓</span>' +
      '</button>';
    }).join('');
    wrap.querySelectorAll('[data-fmode]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        libFilterMode = btn.dataset.fmode;
        safeSetStorage('musica_v14_filter_mode', libFilterMode);
        if (activeLibSection) renderLibSub(activeLibSection);
        closeAllLibPopovers();
      });
    });
  }
  function openLibMoreMenu() {
    if (!libMoreOverlay || !libMoreMenu) return;
    closeAllLibPopovers();
    syncLibSortMenus();
    var _plActs = document.getElementById('plOpenMoreActions');
    if (_plActs) _plActs.style.display = (activeLibSection === 'playlists' && window._currentOpenPlId) ? '' : 'none';
    ensureRealGlass(libMoreMenu, 24, false);
    libMoreOverlay.classList.add('open');
    libMoreOverlay.setAttribute('aria-hidden', 'false');
    wakeGlassFor(libMoreMenu);
  }
  function openLibFilterMenu() {
    if (!libFilterOverlay || !libFilterMenu) return;
    closeAllLibPopovers();
    renderLibFilterItems();
    ensureRealGlass(libFilterMenu, 24, false);
    libFilterOverlay.classList.add('open');
    libFilterOverlay.setAttribute('aria-hidden', 'false');
    wakeGlassFor(libFilterMenu);
  }

  [libMoreOverlay, libFilterOverlay, libAddOverlay].forEach(function (ov) {
    if (!ov) return;
    ov.addEventListener('click', function (e) {
      if (e.target === ov) closeAllLibPopovers();
    });
  });

  if (libMoreMenu) {
    var _pmAdd = document.getElementById('pmAddTracks');
    if (_pmAdd) _pmAdd.addEventListener('click', function () {
      closeAllLibPopovers();
      if (window._currentOpenPlId && typeof window._openPlPicker === 'function') window._openPlPicker(window._currentOpenPlId);
    });
    var _pmRen = document.getElementById('pmRenamePl');
    if (_pmRen) _pmRen.addEventListener('click', function () {
      closeAllLibPopovers();
      if (window._currentOpenPlId && typeof window._openPlRename === 'function') window._openPlRename(window._currentOpenPlId);
    });
    var _pmDel = document.getElementById('pmDeletePl');
    if (_pmDel) _pmDel.addEventListener('click', function () {
      closeAllLibPopovers();
      if (window._currentOpenPlId && typeof window._openPlDelete === 'function') window._openPlDelete(window._currentOpenPlId);
    });
    libMoreMenu.querySelectorAll('.lg-pop-item[data-view]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        libViewMode = btn.dataset.view;
        safeSetStorage('musica_v14_view_mode', libViewMode);
        syncLibSortMenus();
        if (activeLibSection) renderLibSub(activeLibSection);
        closeAllLibPopovers();
      });
    });
    libMoreMenu.querySelectorAll('.lg-pop-item[data-sort]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var field = btn.dataset.sort;
        if (libSortField === field) {
          libSortDir = (libSortDir === 'asc') ? 'desc' : 'asc';
        } else {
          libSortField = field;
          libSortDir = (field === 'date' || field === 'year') ? 'desc' : 'asc';
        }
        sortAsc = (libSortDir === 'asc');
        safeSetStorage('musica_v14_sort_field', libSortField);
        safeSetStorage('musica_v14_sort_dir', libSortDir);
        syncLibSortMenus();
        if (activeLibSection) renderLibSub(activeLibSection);
        closeAllLibPopovers();
      });
    });
  }

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      closeAllLibPopovers();
      closeCreatePlaylistModal();
    }
  });

  document.getElementById('libSubAction').addEventListener('click', function () {
    if (activeLibSection === 'playlists' && window._currentOpenPlId) {
      if (typeof window._openPlPicker === 'function') window._openPlPicker(window._currentOpenPlId);
    } else if (activeLibSection === 'playlists') {
      openCreatePlaylistModal('playlist');
    }
  });
  document.getElementById('libSubFilterBtn').addEventListener('click', function () {
    if (libFilterOverlay && libFilterOverlay.classList.contains('open')) {
      closeAllLibPopovers();
    } else {
      openLibFilterMenu();
    }
  });
  var _toggleMoreMenu = function () {
    if (libMoreOverlay && libMoreOverlay.classList.contains('open')) {
      closeAllLibPopovers();
    } else {
      openLibMoreMenu();
    }
  };
  document.getElementById('morphRightMore').addEventListener('click', _toggleMoreMenu);
  var _moreInline = document.getElementById('libSubMoreInline');
  if (_moreInline) _moreInline.addEventListener('click', _toggleMoreMenu);

  var lgSearchBox = document.getElementById('lgSearchBox');
  var lgSearchInput = document.getElementById('searchInput');
  var lgSearchCancel = document.getElementById('lgSearchCancel');
  function forceGlassNow() {
    try { if (api.refreshGlass) api.refreshGlass(); } catch (e) {}
      try { if (engine && engine.invalidate) engine.invalidate(); } catch (e) {}
    try { if (engine && engine.wake) engine.wake(); } catch (e) {}
    try { if (engine && typeof engine.draw === 'function') engine.draw(); } catch (e) {}
  }

  function openSearchFocus() {
    ensureSearchGlass();
    if (!lgSearchBox.classList.contains('is-focused')) {
      lgSearchBox.classList.add('is-focused');
      forceGlassNow();
      requestAnimationFrame(forceGlassNow);
      pulseMorphGlass(320);
    }
  }
  lgSearchInput.addEventListener('pointerdown', openSearchFocus, { passive: true });
  lgSearchInput.addEventListener('focus', openSearchFocus);
  lgSearchInput.addEventListener('input', renderSearchResults);
  lgSearchCancel.addEventListener('click', function () {
    lgSearchInput.value = '';
    lgSearchInput.blur();
    lgSearchBox.classList.remove('is-focused');
    renderSearchResults();
    pulseMorphGlass(360);
  });

  window.addEventListener('resize', function () {
    tabMotion.layout(btns, copies);
    api.refreshGlass();
  }, { passive: true });

  var themeMode = safeGetStorage('musica_v14_theme') || 'dark';
  var extraTabOn = safeGetStorage('musica_v14_extra_tab') === '1';

  function syncSystemChrome(resolved) {
    var bg = resolved === 'light' ? '#f4f4f7' : '#000000';
    document.documentElement.setAttribute('data-theme', resolved);
    document.documentElement.style.colorScheme = resolved;
    document.documentElement.style.backgroundColor = bg;
    if (document.body) document.body.style.backgroundColor = bg;
    var metaTheme = document.getElementById('metaThemeColor');
    if (metaTheme) metaTheme.setAttribute('content', bg);
    var metaBar = document.getElementById('metaStatusBar');
    if (metaBar) metaBar.setAttribute('content', resolved === 'light' ? 'default' : 'black-translucent');
    try { api.setGlassBackdrop(bg); } catch (e) {}
  }

  var _themeTimer = 0;
  function commitResolvedTheme(resolved) {
    window.__lgSnapTheme = true;
    syncSystemChrome(resolved);
    glassHandles.forEach(function (item) {
      try {
        if (item.handle && item.handle.update) {
          item.handle.update({ appearance: resolved, material: currentGlassMaterial(), radius: item.radius });
        }
      } catch (e) {}
    });
    try { if (engine && engine.invalidate) engine.invalidate(); } catch (e) {}
    try { if (engine && engine.wake) engine.wake(); } catch (e) {}
    requestAnimationFrame(function () {
      try { if (engine && engine.invalidate) engine.invalidate(); } catch (e) {}
      requestAnimationFrame(function () {
        window.__lgSnapTheme = false;
      });
    });
  }

  function applyThemeMode(mode, immediate) {
    themeMode = mode;
    safeSetStorage('musica_v14_theme', mode);
    var resolved = mode === 'auto'
      ? (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark')
      : mode;
    clearTimeout(_themeTimer);
    if (document.documentElement.getAttribute('data-theme') === resolved) {
      syncSystemChrome(resolved);
      return;
    }
    syncSystemChrome(resolved);
    if (immediate) {
      commitResolvedTheme(resolved);
      return;
    }
    requestAnimationFrame(function () {
      commitResolvedTheme(resolved);
    });
  }

  // Sync system status bar immediately on load and react live to iOS Dark/Light changes in Auto mode
  syncSystemChrome(currentTheme());
  var _mqLight = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)');
  if (_mqLight) {
    var _onSysTheme = function () {
      if (themeMode === 'auto') applyThemeMode('auto', true);
    };
    if (_mqLight.addEventListener) _mqLight.addEventListener('change', _onSysTheme);
    else if (_mqLight.addListener) _mqLight.addListener(_onSysTheme);
  }

  // Lazy-mount Settings sheet controls on first open (exact real size, zero 0x0 SDF)
  var settingsInited = false;
  var settingsSheet = document.getElementById('settingsSheet');
  var settingsBackdrop = document.getElementById('settingsBackdrop');

  function initSettingsControls() {
    if (settingsInited) return;
    settingsInited = true;

    mount(document.getElementById('settingsCloseBtn'));

    // 1. Apple iOS Оформление card (Светлое / Тёмное + Автоматически switch)
    var apOpts = Array.prototype.slice.call(document.querySelectorAll('#iosAppearCard [data-ap-theme]'));
    function syncThemeCards(mode) {
      var resolved = mode === 'auto'
        ? ((window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) ? 'light' : 'dark')
        : mode;
      apOpts.forEach(function (btn) {
        btn.classList.toggle('is-selected', btn.dataset.apTheme === resolved);
      });
      if (window._swAppearAutoCtrl && typeof window._swAppearAutoCtrl.set === 'function') {
        window._swAppearAutoCtrl.set(mode === 'auto');
      }
      var _swEl = document.getElementById('swAppearAuto');
      if (_swEl) _swEl.setAttribute('aria-checked', String(mode === 'auto'));
    }
    apOpts.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var target = btn.dataset.apTheme;
        syncThemeCards(target);
        applyThemeMode(target);
      });
    });
    syncThemeCards(themeMode);

    // 2. Real Lab LiquidGlass SegmentedControl for Glass Material Presets
    var segEl = document.getElementById('segGlassSettings');
    if (segEl) {
      var segPill = segEl.querySelector('[data-lg-pill]');
      var segBtns = Array.prototype.slice.call(segEl.querySelectorAll('[data-lg-segment]'));
      var segSurface = engine.add(segEl, { radius: 'capsule', material: currentGlassMaterial(), appearance: currentTheme() });
      glassHandles.push({ handle: { update: function (n) { segSurface.options = { radius: 'capsule', material: n.material || currentGlassMaterial(), appearance: n.appearance }; } }, radius: 'capsule' });

      function setSegSelected(idx) {
        segBtns.forEach(function (b, i) {
          var has = b.hasAttribute('data-selected');
          if (i === idx && !has) b.setAttribute('data-selected', '');
          else if (i !== idx && has) b.removeAttribute('data-selected');
        });
      }

      var curGp = safeGetStorage('musica_v14_glass_preset') || 'headerFrost';
      var startIdx = Math.max(0, segBtns.findIndex(function (b) { return b.dataset.gp === curGp; }));
      setSegSelected(startIdx);

      if (typeof api.SegmentedMotion === 'function') {
        try {
          var segMotion = new api.SegmentedMotion(
            engine,
            { control: segEl, pill: segPill },
            function (idx) {
              setSegSelected(idx);
              var p = segBtns[idx].dataset.gp;
              if (typeof applyGlassPreset === 'function') applyGlassPreset(p);
            }
          );
          _segMotionRef = segMotion;
          _segBtnsRef = segBtns;
          segMotion.layout(segBtns);
          segMotion.select(startIdx);
          if (typeof segMotion.warm === 'function') segMotion.warm();
        } catch (e) {
          console.warn('SegmentedMotion error:', e);
        }
      }
    }

    function wireSwitch(id, initial, onChange) {
      var control = document.getElementById(id);
      if (!control) return;
      var fill = control.querySelector('[data-lg-fill]');
      var pill = control.querySelector('[data-lg-thumb]');
      if (!fill || !pill) return;
      var isOn = !!initial;
      control.setAttribute('aria-checked', String(isOn));
      fill.style.opacity = isOn ? '1' : '0';
      pill.style.width = '37px';
      pill.style.height = '24px';
      pill.style.transform = isOn ? 'translate3d(24px, 2px, 0)' : 'translate3d(2px, 2px, 0)';
      try {
        var sw = new api.SwitchMotion(engine, { control: control, fill: fill, pill: pill }, isOn, function (next) {
          control.setAttribute('aria-checked', String(!!next));
          onChange(!!next);
        });
        sw.layout();
        _switchMotionRefs.push(sw);
        if (typeof sw.warm === 'function') sw.warm();
        return sw;
      } catch (e) {
        console.warn('SwitchMotion error:', e);
        fill.style.opacity = isOn ? '1' : '0';
        control.addEventListener('click', function () {
          isOn = !isOn;
          fill.style.opacity = isOn ? '1' : '0';
          control.setAttribute('aria-checked', String(isOn));
          onChange(isOn);
        });
      }
    }

    window._swAppearAutoCtrl = wireSwitch('swAppearAuto', themeMode === 'auto', function (on) {
      if (on) {
        syncThemeCards('auto');
        applyThemeMode('auto');
      } else {
        var cur = currentTheme();
        syncThemeCards(cur);
        applyThemeMode(cur);
      }
    });
    wireSwitch('swCoverTint', safeGetStorage('musica_v14_cover_tint') !== '0', function (on) {
      safeSetStorage('musica_v14_cover_tint', on ? '1' : '0');
      toast('Подсветка под обложку: ' + (on ? 'Вкл' : 'Выкл'));
    });
    wireSwitch('swAutoCompress', safeGetStorage('musica_v14_auto_compress') === '1', function (on) {
      safeSetStorage('musica_v14_auto_compress', on ? '1' : '0');
      toast('Автосжатие: ' + (on ? 'Вкл' : 'Выкл'));
    });
    wireSwitch('swResetSpeed', safeGetStorage('musica_v14_reset_speed') === '1', function (on) {
      safeSetStorage('musica_v14_reset_speed', on ? '1' : '0');
      toast('Сброс скорости: ' + (on ? 'Вкл' : 'Выкл'));
    });
    wireSwitch('swCrossfade', crossfadeEnabled, function (on) {
      crossfadeEnabled = on;
      safeSetStorage('musica_v14_crossfade', on ? '1' : '0');
      if (on) ensureWebAudioEq();
      if (!on && _masterGain && _audioCtx) _masterGain.gain.setTargetAtTime(1, _audioCtx.currentTime, 0.05);
      toast('Crossfade (' + crossfadeSec + ' сек): ' + (on ? 'Вкл' : 'Выкл'));
    });
    var sCfSel = document.getElementById('sCrossfadeSecSelect');
    if (sCfSel) {
      sCfSel.value = String(crossfadeSec);
      sCfSel.addEventListener('change', function () {
        crossfadeSec = Math.max(1, Math.min(12, parseFloat(sCfSel.value) || 3));
        safeSetStorage('musica_v14_crossfade_sec', String(crossfadeSec));
        toast('Crossfade: ' + crossfadeSec + ' сек');
      });
    }
    wireSwitch('swVisualizer', visualizerEnabled, function (on) {
      visualizerEnabled = on;
      safeSetStorage('musica_v14_visualizer', on ? '1' : '0');
      if (on && isPlaying) startVisualizerLoop();
      else {
        cancelAnimationFrame(_vizRaf); _vizRaf = 0;
        var vb = document.getElementById('psVizBar');
        var st = document.getElementById('psArtStage');
        if (vb) vb.classList.remove('is-active');
        if (st) st.classList.remove('viz-pulse');
      }
      toast('Визуализатор: ' + (on ? 'Вкл' : 'Выкл'));
    });

    // Accent swatches
    var DEFAULT_ACCENT = '#fa2d48';
    function applyAccent(hex) {
      var col = hex || DEFAULT_ACCENT;
      document.documentElement.style.setProperty('--m-accent', col);
      document.documentElement.style.setProperty('--accent', col);
      safeSetStorage('musica_v14_accent', col);
      document.querySelectorAll('#settingsSwatches .s-swatch[data-accent]').forEach(function (sw) {
        sw.classList.toggle('is-selected', sw.dataset.accent.toLowerCase() === col.toLowerCase());
      });
      var av = document.getElementById('sAccentVal');
      if (av) av.textContent = col.toLowerCase() === DEFAULT_ACCENT ? 'Стандартный' : col.toUpperCase();
    }
    applyAccent(safeGetStorage('musica_v14_accent') || DEFAULT_ACCENT);
    document.querySelectorAll('#settingsSwatches .s-swatch[data-accent]').forEach(function (sw) {
      sw.addEventListener('click', function () { applyAccent(sw.dataset.accent); });
    });
    document.getElementById('sCustomAccent').addEventListener('input', function (e) { applyAccent(e.target.value); });
    document.getElementById('sResetAccentBtn').addEventListener('click', function () {
      applyAccent(DEFAULT_ACCENT);
      toast('Акцент сброшен');
    });

    // Selects
    var etSel = document.getElementById('sExtraTabSelect');
    etSel.value = safeGetStorage('musica_v14_extra_tab_val') || 'none';
    etSel.addEventListener('change', function () {
      safeSetStorage('musica_v14_extra_tab_val', etSel.value);
      applyExtraTab(etSel.value);
      toast('4-я вкладка: ' + etSel.options[etSel.selectedIndex].text);
    });
    var brSel = document.getElementById('sBitrateSelect');
    brSel.value = safeGetStorage('musica_v14_bitrate') || '128';
    brSel.addEventListener('change', function () {
      safeSetStorage('musica_v14_bitrate', brSel.value);
      toast('Битрейт: ' + brSel.value + ' кбит/с');
    });

    // Library actions
    document.getElementById('sAddMusicBtn').addEventListener('click', function () {
      closeSettings();
      openAddMusicSheet();
    });
    document.getElementById('sFindDupBtn').addEventListener('click', function () {
      var seen = {};
      var dups = 0;
      state.tracks.forEach(function (t) {
        var key = (t.title + '|' + t.artist).toLowerCase();
        if (seen[key]) dups++;
        else seen[key] = true;
      });
      toast(dups ? 'Найдено дубликатов: ' + dups : 'Дубликатов нет');
    });

    // Backup Export / Import
    document.getElementById('sExportBackupBtn').addEventListener('click', function () {
      var blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'musica_v14_backup.json';
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
      toast('Копия сохранена');
    });
    document.getElementById('sImportBackupBtn').addEventListener('click', function () {
      document.getElementById('sBackupFileInput').click();
    });
    document.getElementById('sBackupFileInput').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0];
      if (!f) return;
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var parsed = JSON.parse(String(reader.result));
          if (Array.isArray(parsed.tracks)) state.tracks = parsed.tracks;
          if (Array.isArray(parsed.playlists)) state.playlists = parsed.playlists;
          saveStore();
          renderAll();
          updateSettingsStats();
          toast('Копия загружена');
        } catch (err) {
          toast('Ошибка файла копии');
        }
      };
      reader.readAsText(f);
      e.target.value = '';
    });
  }

  var _segMotionRef = null;
  var _switchMotionRefs = [];
  var _segBtnsRef = null;
  function relayoutSettingsSeg() {
    if (_segMotionRef && _segBtnsRef) {
      var idx = Math.max(0, _segBtnsRef.findIndex(function (b) { return b.dataset.gp === (safeGetStorage('musica_v14_glass_preset') || 'headerFrost'); }));
      _segMotionRef.layout(_segBtnsRef);
      _segMotionRef.select(idx);
      try { if (engine && engine.invalidate) engine.invalidate(); } catch (e) {}
    }
  }

  function updateSettingsStats() {
    var sv = document.getElementById('sStorageVal');
    if (sv) sv.textContent = state.tracks.length + ' шт.';
    var ns = document.getElementById('sNetStatusVal');
    if (ns) ns.textContent = navigator.onLine ? 'Онлайн' : 'Офлайн';
    var pv = document.getElementById('sStatPlaysVal');
    if (pv) pv.textContent = String(parseInt(safeGetStorage('musica_v14_plays') || '0', 10));
    var av = document.getElementById('sStatArtistVal');
    if (av) {
      var counts = {};
      var best = '—', maxC = 0;
      state.tracks.forEach(function (t) {
        counts[t.artist] = (counts[t.artist] || 0) + 1;
        if (counts[t.artist] > maxC) { maxC = counts[t.artist]; best = t.artist; }
      });
      av.textContent = best;
    }
  }

  function openSettings() {
    updateSettingsStats();
    document.body.classList.add('settings-open');
    var _bgShell = document.querySelector('.app-shell');
    var _bgDock = document.querySelector('.tabbar-dock');
    if (_bgShell) _bgShell.setAttribute('data-lg-ignore', '');
    if (_bgDock) _bgDock.setAttribute('data-lg-ignore', '');
    settingsBackdrop.classList.add('open');
    settingsSheet.classList.add('open');
    initSettingsControls();
    var _sBody = document.getElementById('settingsBody');
    var _sBlur = document.getElementById('settingsBlurBar');
    if (_sBody && _sBlur) {
      if (!_sBody._blurWired) {
        _sBody._blurWired = true;
        _sBody.addEventListener('scroll', function () {
          var o = Math.max(0, Math.min(1, _sBody.scrollTop / 42));
          _sBlur.style.opacity = o.toFixed(3);
        }, { passive: true });
      }
      _sBlur.style.opacity = Math.max(0, Math.min(1, _sBody.scrollTop / 42)).toFixed(3);
    }
    relayoutSettingsSeg();
    if (engine && typeof engine.drive === 'function' && settingsSheet) {
      var _stopSet = engine.drive(settingsSheet);
      setTimeout(function () { if (_stopSet) _stopSet(); }, 650);
    }
    try { if (engine && engine.forceWalk) engine.forceWalk(); } catch (e) {}
    try { if (engine && engine.invalidate) engine.invalidate(); } catch (e) {}
    try { if (engine && engine.wake) engine.wake(); } catch (e) {}
    function _warmOpenSettingsControls() {
      try {
        relayoutSettingsSeg();
        if (_segMotionRef && typeof _segMotionRef.warm === 'function') _segMotionRef.warm();
        _switchMotionRefs.forEach(function (sw) {
          if (sw && typeof sw.layout === 'function') sw.layout();
          if (sw && typeof sw.warm === 'function') sw.warm();
        });
        if (engine && engine.forceWalk) engine.forceWalk();
        if (engine && engine.invalidate) engine.invalidate();
        if (engine && engine.wake) engine.wake();
        if (engine && typeof engine.draw === 'function') engine.draw();
      } catch (e) {}
    }
    requestAnimationFrame(_warmOpenSettingsControls);
    setTimeout(_warmOpenSettingsControls, 340);
  }
  function closeSettings() {
    document.body.classList.remove('settings-open');
    var _bgShellC = document.querySelector('.app-shell');
    var _bgDockC = document.querySelector('.tabbar-dock');
    if (_bgShellC) _bgShellC.removeAttribute('data-lg-ignore');
    if (_bgDockC) _bgDockC.removeAttribute('data-lg-ignore');
    settingsBackdrop.classList.remove('open');
    settingsSheet.classList.remove('open');
    setTimeout(function () {
      try { if (engine && engine.invalidate) engine.invalidate(); } catch (e) {}
    }, 280);
  }

  // Replace toast stub on gear button with real Settings sheet open
  var oldGear = document.getElementById('btnHomeSettings');
  var newGear = oldGear.cloneNode(true);
  oldGear.parentNode.replaceChild(newGear, oldGear);
  newGear.addEventListener('click', openSettings);

  document.getElementById('settingsCloseBtn').addEventListener('click', closeSettings);
  settingsBackdrop.addEventListener('click', closeSettings);
  document.getElementById('clearLocalTracksBtn').addEventListener('click', function () {
    state.tracks = [];
    state.playlists = [];
    currentTrackId = null;
    isPlaying = false;
    if (audioEl) { audioEl.pause(); audioEl.removeAttribute('src'); }
    Object.keys(blobUrls).forEach(function (k) { try { URL.revokeObjectURL(blobUrls[k]); } catch (_) {} });
    blobUrls = {};
    _audioMemAvailable.clear();
    idbClearStore('audio');
    idbClearStore('covers');
    saveStore();
    renderAll();
    closeSettings();
    toast('Локальные данные очищены');
  });

  var _savedAcc = safeGetStorage('musica_v14_accent'); if (_savedAcc) { document.documentElement.style.setProperty('--m-accent', _savedAcc); document.documentElement.style.setProperty('--accent', _savedAcc); }
  if (themeMode !== 'dark') applyThemeMode(themeMode);


  /* === Glass Material Presets (from LiquidGlass Lab) === */
  var _activeGlassPreset = safeGetStorage('musica_v14_glass_preset') || 'headerFrost';
  if (_activeGlassPreset !== 'headerFrost' && _activeGlassPreset !== 'regular') {
    _activeGlassPreset = 'headerFrost';
  }
  function applyGlassPreset(preset) {
    if (preset !== 'headerFrost' && preset !== 'regular') return;
    _activeGlassPreset = preset;
    try { safeSetStorage('musica_v14_glass_preset', preset); } catch (e) {}
    document.querySelectorAll('#segGlassSettings [data-gp]').forEach(function (b) {
      if (b.dataset.gp === preset) b.setAttribute('data-selected', '');
      else b.removeAttribute('data-selected');
    });
    var theme = currentTheme();
    var hasBlurNow = (window.scrollY || document.documentElement.scrollTop || 0) > 8;
    _headerHasBlurState = hasBlurNow;
    try {
      glassHandles.forEach(function (item) {
        if (item && item.handle && item.handle.update) {
          var mat = (item.isHeaderOrb && hasBlurNow) ? 'headerFrost' : preset;
          item.handle.update({ appearance: theme, material: mat, radius: item.radius });
        }
      });
      if (engine && engine.forceWalk) engine.forceWalk();
      if (engine && engine.invalidate) engine.invalidate();
      if (engine && engine.wake) engine.wake();
      if (engine && typeof engine.draw === 'function') engine.draw();
    } catch (e) {}
  }
  applyGlassPreset(_activeGlassPreset);

  /* === WebGL Pre-Warm on Load (fixes cold-start low FPS & first-tap lag) === */
  (function warmUpLiquidGlass() {
    var ticks = 0;
    function step() {
      ticks++;
      try {
        if (engine && engine.forceWalk) engine.forceWalk();
        if (engine && engine.invalidate) engine.invalidate();
        if (engine && engine.wake) engine.wake();
        if (engine && typeof engine.draw === 'function') engine.draw();
      } catch (e) {}
      if (ticks < 2) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
    setTimeout(step, 240);
  })();


  /* === Immediate scroll-lock when dragging floating glass controls (iOS WKWebView safe) === */
  var _lgDragLock = false;
  var _lgDragSel = '#morphLeftBack, #morphRightMain, #morphRightMore, #tabBar, #lgSearchCancel, .lg-orb, .lg-group, .lg-group-btn, .pl-modal-btn';
  document.addEventListener('touchstart', function (e) {
    if (e.target && typeof e.target.closest === 'function' && e.target.closest(_lgDragSel)) {
      _lgDragLock = true;
    }
  }, { passive: true, capture: true });
  document.addEventListener('touchmove', function (e) {
    if (_lgDragLock && e.cancelable) {
      e.preventDefault();
    }
  }, { passive: false, capture: true });
  ['touchend', 'touchcancel'].forEach(function (ev) {
    document.addEventListener(ev, function () { _lgDragLock = false; }, { passive: true, capture: true });
  });


  /* === Playlist Folder Long-Press Context Menu === */
  var plCtxOverlay = document.getElementById('plCtxOverlay');
  var plCtxMenu = document.getElementById('plCtxMenu');
  var plCtxTitle = document.getElementById('plCtxTitle');
  var _ctxPlId = null;
  var _plLpTimer = 0;
  var _plLpFired = false;

  function openPlCtxMenu(plId) {
    var pl = state.playlists.find(function (x) { return x.id === plId; });
    if (!pl || !plCtxOverlay || !plCtxMenu) return;
    _ctxPlId = plId;
    if (plCtxTitle) plCtxTitle.textContent = pl.name || 'Плейлист';
    ensureRealGlass(plCtxMenu, 24, false);
    plCtxOverlay.classList.add('open');
    plCtxOverlay.setAttribute('aria-hidden', 'false');
    wakeGlassFor(plCtxMenu);
  }
  function closePlCtxMenu() {
    if (!plCtxOverlay) return;
    plCtxOverlay.classList.remove('open');
    plCtxOverlay.setAttribute('aria-hidden', 'true');
  }
  if (plCtxOverlay) {
    plCtxOverlay.addEventListener('click', function (e) { if (e.target === plCtxOverlay) closePlCtxMenu(); });
  }
  var _pcOpen = document.getElementById('plCtxOpen');
  if (_pcOpen) _pcOpen.addEventListener('click', function () {
    var id = _ctxPlId; closePlCtxMenu();
    if (id && typeof window._renderOpenPlaylist === 'function') window._renderOpenPlaylist(id);
  });
  var _pcAdd = document.getElementById('plCtxAdd');
  if (_pcAdd) _pcAdd.addEventListener('click', function () {
    var id = _ctxPlId; closePlCtxMenu();
    if (id && typeof window._openPlPicker === 'function') window._openPlPicker(id);
  });
  var _pcRen = document.getElementById('plCtxRename');
  if (_pcRen) _pcRen.addEventListener('click', function () {
    var id = _ctxPlId; closePlCtxMenu();
    if (id && typeof window._openPlRename === 'function') window._openPlRename(id);
  });
  var _pcDel = document.getElementById('plCtxDelete');
  if (_pcDel) _pcDel.addEventListener('click', function () {
    var id = _ctxPlId; closePlCtxMenu();
    if (id && typeof window._openPlDelete === 'function') window._openPlDelete(id);
  });

  // Delegate long-press on any playlist folder or list row ([data-pl-id])
  var _plStartX = 0, _plStartY = 0;
  document.addEventListener('touchstart', function (e) {
    var btn = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-pl-id]') : null;
    if (!btn || !e.touches || e.touches.length !== 1) return;
    _plLpFired = false;
    _plStartX = e.touches[0].clientX;
    _plStartY = e.touches[0].clientY;
    var pid = btn.dataset.plId;
    clearTimeout(_plLpTimer);
    _plLpTimer = setTimeout(function () {
      _plLpFired = true;
      if (navigator.vibrate) try { navigator.vibrate(14); } catch (err) {}
      openPlCtxMenu(pid);
    }, 480);
  }, { passive: true });
  document.addEventListener('touchmove', function (e) {
    if (!_plLpTimer || !e.touches || !e.touches.length) return;
    if (Math.abs(e.touches[0].clientX - _plStartX) > 10 || Math.abs(e.touches[0].clientY - _plStartY) > 10) {
      clearTimeout(_plLpTimer);
      _plLpTimer = 0;
    }
  }, { passive: true });
  ['touchend', 'touchcancel'].forEach(function (ev) {
    document.addEventListener(ev, function () {
      clearTimeout(_plLpTimer);
      _plLpTimer = 0;
    }, { passive: true });
  });
  document.addEventListener('contextmenu', function (e) {
    var btn = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-pl-id]') : null;
    if (btn) {
      e.preventDefault();
      openPlCtxMenu(btn.dataset.plId);
    }
  });
  document.addEventListener('click', function (e) {
    if (_plLpFired) {
      var btn = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-pl-id]') : null;
      if (btn) {
        e.preventDefault();
        e.stopPropagation();
        _plLpFired = false;
      }
    }
  }, true);

  /* === Interactive iOS Edge Swipe Back (page tracks finger & springs back or pops!) === */
  var _esActive = false, _esDragging = false, _esStartX = 0, _esStartY = 0, _esStartT = 0, _esTarget = null, _esDx = 0;
  function _getSwipeTarget() {
    if (activeTab === 'library' && activeLibSection) return document.getElementById('libSub');
    if (activeTab === 'search' && activeSearchSub) return document.getElementById('searchSub');
    return null;
  }
  document.addEventListener('touchstart', function (e) {
    _esActive = false; _esDragging = false; _esTarget = null; _esDx = 0;
    if (!e.touches || e.touches.length !== 1) return;
    var tx = e.touches[0].clientX;
    var tgt = _getSwipeTarget();
    if (tgt && tx <= 40) {
      _esActive = true;
      _esStartX = tx;
      _esStartY = e.touches[0].clientY;
      _esStartT = Date.now();
      _esTarget = tgt;
    }
  }, { passive: true, capture: true });
  document.addEventListener('touchmove', function (e) {
    if (!_esActive || !_esTarget || !e.touches || !e.touches.length) return;
    var dx = e.touches[0].clientX - _esStartX;
    var dy = e.touches[0].clientY - _esStartY;
    if (!_esDragging) {
      if (Math.abs(dy) > 14 && Math.abs(dy) > Math.abs(dx)) {
        _esActive = false; _esTarget = null; return;
      }
      if (dx > 8) {
        _esDragging = true;
        _esTarget.style.transition = 'none';
        _esTarget.style.willChange = 'transform';
        _esTarget.style.boxShadow = '-16px 0 36px rgba(0, 0, 0, 0.35)';
      }
    }
    if (_esDragging) {
      if (e.cancelable) e.preventDefault();
      _esDx = Math.max(0, dx);
      _esTarget.style.transform = 'translate3d(' + _esDx.toFixed(1) + 'px, 0, 0)';
    }
  }, { passive: false, capture: true });
  ['touchend', 'touchcancel'].forEach(function (ev) {
    document.addEventListener(ev, function () {
      if (!_esActive || !_esTarget) { _esActive = false; _esDragging = false; return; }
      var tgt = _esTarget;
      var dx = _esDx;
      var dt = Math.max(1, Date.now() - _esStartT);
      var vx = dx / dt;
      var wasDrag = _esDragging;
      _esActive = false; _esDragging = false; _esTarget = null; _esDx = 0;
      if (!wasDrag) return;

      var w = window.innerWidth || 390;
      var shouldPop = (dx > Math.min(110, w * 0.28)) || (vx > 0.45 && dx > 36);
      tgt.style.transition = 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)';
      if (shouldPop) {
        tgt.style.transform = 'translate3d(' + w + 'px, 0, 0)';
        setTimeout(function () {
          if (navHeader) navHeader.classList.add('hdr-no-anim');
          var backBtn = document.getElementById('morphLeftBack');
          if (backBtn) backBtn.click();
          tgt.style.transition = 'none';
          tgt.style.transform = '';
          tgt.style.boxShadow = '';
          tgt.style.willChange = '';
          requestAnimationFrame(function () {
            requestAnimationFrame(function () {
              if (navHeader) navHeader.classList.remove('hdr-no-anim');
              tgt.style.transition = '';
            });
          });
        }, 210);
      } else {
        tgt.style.transform = 'translate3d(0, 0, 0)';
        setTimeout(function () {
          tgt.style.transition = '';
          tgt.style.transform = '';
          tgt.style.boxShadow = '';
          tgt.style.willChange = '';
        }, 230);
      }
    }, { passive: true, capture: true });
  });

  /* === Lab Track Context Menu (long-press / •••) === */
  var ctxOverlay = document.getElementById('ctxOverlay');
  var ctxTrackId = null;
  var _lpTimer = 0;

  function openTrackContextMenu(tid) {
    var tr = state.tracks.find(function (x) { return x.id === tid; });
    if (!tr || !ctxOverlay) return;
    ctxTrackId = tid;
    var art = document.getElementById('ctxArt');
    art.innerHTML = tr.cover
      ? '<img src="' + tr.cover + '" alt="">'
      : '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M19 3v11.5a3.5 3.5 0 11-2-3.16V6.8l-8 1.6v8.1a3.5 3.5 0 11-2-3.16V6.2c0-.72.5-1.35 1.2-1.5l9.5-1.9A1.2 1.2 0 0119 3z"/></svg>';
    document.getElementById('ctxTitle').textContent = tr.title || 'Без названия';
    document.getElementById('ctxSub').textContent = (tr.artist || 'Неизвестен') + (tr.album ? ' · ' + tr.album : '');
    document.getElementById('ctxFavLabel').textContent = tr.fav ? 'Убрать из избранного' : 'В избранное';
    ensureCtxGlass();
    ctxOverlay.classList.add('open');
    if (engine && typeof engine.drive === 'function') {
      var _stopCtx = engine.drive(document.getElementById('ctxStack'));
      setTimeout(function () { if (_stopCtx) _stopCtx(); }, 600);
    }
    try { if (engine && engine.forceWalk) engine.forceWalk(); } catch (e) {}
    try { if (engine && engine.invalidate) engine.invalidate(); } catch (e) {}
    try { if (engine && engine.wake) engine.wake(); } catch (e) {}
  }
  var _ctxGlassMounted = false;
  function ensureCtxGlass() {
    if (_ctxGlassMounted) return;
    _ctxGlassMounted = true;
    var mat = safeGetStorage('musica_v14_glass_preset') || 'headerFrost';
    var th = currentTheme();
    var orb = document.getElementById('ctxCloseBtn');
    var prev = ctxOverlay ? ctxOverlay.querySelector('.ctx-preview') : null;
    var menu = ctxOverlay ? ctxOverlay.querySelector('.ctx-menu') : null;
    if (orb) {
      var gOrb = api.glass(orb, { radius: 'capsule', material: mat, appearance: th, interactive: true });
      glassHandles.push({ handle: gOrb, radius: 'capsule' });
    }
    if (prev) {
      var gPrev = api.glass(prev, { radius: 24, material: mat, appearance: th, interactive: true });
      glassHandles.push({ handle: gPrev, radius: 24 });
    }
    if (menu) {
      var gMenu = api.glass(menu, { radius: 24, material: mat, appearance: th, interactive: true });
      glassHandles.push({ handle: gMenu, radius: 24 });
    }
  }
  function closeTrackContextMenu() {
    if (ctxOverlay) ctxOverlay.classList.remove('open');
    ctxTrackId = null;
  }
  if (ctxOverlay) {
    ctxOverlay.addEventListener('click', function (e) {
      if (e.target === ctxOverlay) closeTrackContextMenu();
    });
  }
  var ctxCloseBtn = document.getElementById('ctxCloseBtn');
  if (ctxCloseBtn) ctxCloseBtn.addEventListener('click', closeTrackContextMenu);

  document.getElementById('ctxPlayNext').addEventListener('click', function () {
    var tr = state.tracks.find(function (x) { return x.id === ctxTrackId; });
    closeTrackContextMenu();
    if (!tr) return;
    var curIdx = state.tracks.findIndex(function (x) { return x.id === currentTrackId; });
    var tIdx = state.tracks.findIndex(function (x) { return x.id === tr.id; });
    if (tIdx >= 0 && curIdx >= 0 && tIdx !== curIdx + 1) {
      state.tracks.splice(tIdx, 1);
      var newCur = state.tracks.findIndex(function (x) { return x.id === currentTrackId; });
      state.tracks.splice(newCur + 1, 0, tr);
      saveStore();
    }
    toast('Будет играть следующим');
  });
  document.getElementById('ctxFav').addEventListener('click', function () {
    var tr = state.tracks.find(function (x) { return x.id === ctxTrackId; });
    closeTrackContextMenu();
    if (!tr) return;
    tr.fav = !tr.fav;
    saveStore(); renderAll(); renderPlayerSheet();
    toast(tr.fav ? 'Добавлено в любимые' : 'Убрано из любимых');
  });
  document.getElementById('ctxEdit').addEventListener('click', function () {
    var id = ctxTrackId;
    closeTrackContextMenu();
    if (id && typeof openEditSheet === 'function') {
      openPlayer();
      setTimeout(function () { openEditSheet(id); }, 120);
    }
  });
  document.getElementById('ctxShare').addEventListener('click', function () {
    var tr = state.tracks.find(function (x) { return x.id === ctxTrackId; });
    closeTrackContextMenu();
    if (!tr) return;
    var text = (tr.artist ? tr.artist + ' — ' : '') + (tr.title || 'Трек');
    if (navigator.share) {
      navigator.share({ title: tr.title, text: text }).catch(function () {});
    } else if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast('Скопировано'); }).catch(function () { toast(text); });
    } else {
      toast(text);
    }
  });
  document.getElementById('ctxDelete').addEventListener('click', function () {
    var id = ctxTrackId;
    closeTrackContextMenu();
    if (!id) return;
    state.tracks = state.tracks.filter(function (x) { return x.id !== id; });
    try { if (blobUrls[id]) { URL.revokeObjectURL(blobUrls[id]); delete blobUrls[id]; } } catch (e) {}
    idbDelRecord('audio', id);
    idbDelRecord('covers', id);
    if (currentTrackId === id) {
      currentTrackId = state.tracks[0] ? state.tracks[0].id : null;
      if (!currentTrackId && audioEl) { audioEl.pause(); audioEl.removeAttribute('src'); isPlaying = false; }
    }
    saveStore(); renderAll(); renderMpState(); renderPlayerSheet();
    toast('Трек удалён');
  });

  // Delegated long-press (420ms) on any track row + tap on ••• button
  document.addEventListener('touchstart', function (e) {
    var row = e.target && e.target.closest ? e.target.closest('.track-row[data-tid], .home-n-row[data-play-id]') : null;
    if (!row || e.target.closest('button')) return;
    var tid = row.dataset.tid || row.dataset.playId;
    if (!tid) return;
    clearTimeout(_lpTimer);
    _lpTimer = setTimeout(function () {
      openTrackContextMenu(tid);
      if (navigator.vibrate) try { navigator.vibrate(14); } catch (_) {}
    }, 420);
  }, { passive: true });
  ['touchmove', 'touchend', 'touchcancel'].forEach(function (ev) {
    document.addEventListener(ev, function () { clearTimeout(_lpTimer); }, { passive: true });
  });
  document.addEventListener('click', function (e) {
    var moreBtn = e.target && e.target.closest ? e.target.closest('.home-n-more[data-fav-id], .track-more-btn[data-ctx-id], [data-ctx-id]') : null;
    if (!moreBtn) return;
    e.stopPropagation();
    e.preventDefault();
    var id = moreBtn.dataset.ctxId || moreBtn.dataset.favId;
    if (id) openTrackContextMenu(id);
  }, true);
  document.addEventListener('contextmenu', function (e) {
    var row = e.target && e.target.closest ? e.target.closest('.track-row[data-tid], .home-n-row[data-play-id]') : null;
    if (!row) return;
    e.preventDefault();
    openTrackContextMenu(row.dataset.tid || row.dataset.playId);
  });

  renderAll();
  hydrateFromIDB();

  // Eagerly pre-mount & pre-warm WebGL2 glass shaders so opening Settings / Search / Toast
  // never shows bare icons or delayed material pop-in.
  requestAnimationFrame(function () {
    setTimeout(function () {
      try { ensureToastGlass(); } catch (e) {}
      try { ensureSearchGlass(); } catch (e) {}
      try { if (typeof tabMotion !== 'undefined' && tabMotion && typeof tabMotion.warm === 'function') tabMotion.warm(); } catch (e) {}
      try { initSettingsControls(); } catch (e) {}
      try { relayoutSettingsSeg(); } catch (e) {}
      try { if (engine && engine.forceWalk) engine.forceWalk(); } catch (e) {}
      try { if (engine && engine.invalidate) engine.invalidate(); } catch (e) {}
      try { if (engine && engine.wake) engine.wake(); } catch (e) {}
      try { if (api && typeof api.glassDrawn === 'function') api.glassDrawn(); } catch (e) {}
    }, 120);
  });
})();
