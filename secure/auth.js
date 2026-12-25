/* OPD MO Guide — sign-in layer for the secure build.
   Chapters live in Firestore and are readable only by approved doctors (see firestore.rules).
   Needs window.OPD_FIREBASE (secure/config.js) and the Firebase compat SDK loaded first. */
(function () {
  'use strict';
  var cfg = window.OPD_FIREBASE;
  if (!cfg || !window.firebase) return;

  firebase.initializeApp(cfg);
  var auth = firebase.auth();
  var db = firebase.firestore();
  if (window.OPD_EMULATOR) { auth.useEmulator('http://127.0.0.1:9099'); db.useEmulator('127.0.0.1', 8080); } // local testing only
  try { db.enablePersistence({ synchronizeTabs: true }).catch(function () {}); } catch (e) { /* no device cache */ }
  // The device cache only saves mobile data. The app never opens from it: every launch must first be confirmed by the server.

  var view = document.getElementById('view');
  var tabs = document.querySelector('.tabs');
  // Set inside the Android app (android/ in the repository). There the phone itself blocks screenshots.
  var inApp = /MedhelpApp\//.test(navigator.userAgent);
  var user = null, admin = false, profile = null, signupName = '';

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function bar(title, sub) {
    document.getElementById('barTitle').innerHTML = (title === 'MEDHELP' ? '<span class="brand"><b>MED</b><i>HELP</i><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/></svg></span>' : esc(title)) + (sub ? '<span class="sub">' + esc(sub) + '</span>' : '');
    document.getElementById('backBtn').hidden = true;
  }
  function gate(on) { document.body.classList.toggle('gated', on); if (tabs) tabs.hidden = on; }
  function friendly(err) {
    var c = (err && err.code) || '';
    if (isNet(err)) return 'No internet connection. Connect and try again.';
    var map = {
      'auth/invalid-credential': 'Email or password is wrong.',
      'auth/wrong-password': 'Email or password is wrong.',
      'auth/user-not-found': 'No account with that email. Tap "Create account".',
      'auth/email-already-in-use': 'An account with that email already exists. Sign in instead.',
      'auth/weak-password': 'Use a password of at least 8 characters.',
      'auth/invalid-email': 'That email address does not look right.',
      'auth/network-request-failed': 'No internet connection. Connect and try again.',
      'auth/popup-closed-by-user': 'Google sign-in was closed before finishing.',
      'app/google-failed': 'Google sign-in did not work on this phone. Use your email instead. If you have no password yet, type your email and tap "Forgot password?" to set one.',
      'auth/too-many-requests': 'Too many tries. Wait a few minutes and try again.'
    };
    return map[c] || (err && err.message) || 'Something went wrong.';
  }

  /* ---------- Online only ---------- */
  function isNet(e) { var c = (e && e.code) || ''; return c === 'no-net' || c === 'unavailable' || c === 'auth/network-request-failed' || c === 'deadline-exceeded'; }
  function isDenied(e) { return !!e && e.code === 'permission-denied'; }
  // Firestore can wait for ever on a dead connection, so every check has a time limit.
  function online(p, ms) {
    return new Promise(function (ok, no) {
      var t = setTimeout(function () { no({ code: 'no-net' }); }, ms || 15000);
      p.then(function (v) { clearTimeout(t); ok(v); }, function (e) { clearTimeout(t); no(e); });
    });
  }
  function fromServer(ref, ms) { return online(ref.get({ source: 'server' }), ms); }
  function netScreen() {
    gate(true); bar('MEDHELP', 'No internet connection');
    view.innerHTML = '<div class="auth-card"><h2>Internet needed</h2><p class="auth-lead">MEDHELP works only with an internet connection. Turn on Wi-Fi or mobile data, then try again.</p>' +
      '<button class="btn btn-main" id="retryBtn" type="button">Try again</button></div>';
    document.getElementById('retryBtn').onclick = function () { location.reload(); };
  }
  // Covers the open chapter: 'net' = connection lost, 'pause' = the app is not in front (see Screen protection).
  function cover(kind, on) {
    var id = 'cover-' + kind, el = document.getElementById(id);
    if (!on) { if (el) el.remove(); return; }
    if (el) return;
    el = document.createElement('div'); el.id = id; el.className = 'cover';
    el.innerHTML = kind === 'net' ? '<div class="auth-card"><h2>Internet needed</h2><p class="auth-lead">The connection was lost. This page comes back by itself when you are online again.</p><button class="btn btn-main" type="button">Try again</button></div>'
      : '<div class="auth-card"><h2>MEDHELP is hidden</h2><p class="auth-lead">Tap here to continue reading.</p></div>';
    var b = el.querySelector('button'); if (b) b.onclick = function () { heartbeat(); };
    document.body.appendChild(el);
  }
  // While the app is open: confirms access, the registered device and the connection, and picks up newly uploaded chapters.
  var beating = false, stale = false, seenVersion = '';
  function heartbeat() {
    if (!started || beating || !user) return;
    beating = true;
    fromServer(db.collection('book').doc('meta'), 10000).then(function (m) {
      beating = false; cover('net', false);
      var v = m.exists ? String(m.data().version || '') : '';
      if (v && seenVersion && v !== seenVersion) { stale = true; if (!/^#[a-z0-9]+(-s|$)/.test(location.hash) || /^#(chapters|drugs|calc|search|saved|admin)/.test(location.hash)) refresh(); }
    }, function (e) {
      beating = false;
      if (isDenied(e)) location.reload(); else cover('net', true);
    });
  }
  // New chapter text is not swapped in under someone who is reading; it loads when they move to another page.
  function refresh() { if (stale && window.OPDApp) { stale = false; window.OPDApp.reload(); } }
  function watchConnection() {
    setInterval(function () { if (!document.hidden) heartbeat(); }, 180000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) heartbeat(); });
    window.addEventListener('online', heartbeat);
    window.addEventListener('offline', function () { setTimeout(function () { if (!navigator.onLine) cover('net', true); }, 5000); });
    window.addEventListener('hashchange', refresh);
  }

  /* ---------- Screen protection ----------
     A web page cannot switch off the phone's screenshot button. This hides the text when the app is not in front
     (snipping tools, app switcher, screen-share pickers), blocks copy and print, and keeps the doctor's email on every page. */
  function protectScreen() {
    if (admin) return;
    function away() { cover('pause', true); }
    function back() { if (!document.hidden && document.hasFocus()) cover('pause', false); }
    if (!inApp) {
      window.addEventListener('blur', away);
      window.addEventListener('focus', function () { cover('pause', false); });
      document.addEventListener('visibilitychange', function () { if (document.hidden) away(); else back(); });
      document.addEventListener('pointerdown', function () { setTimeout(back, 0); });
    }
    function key(e) {
      var snip = e.key === 'PrintScreen' || (e.metaKey && e.shiftKey);
      var print = (e.ctrlKey || e.metaKey) && /^[ps]$/i.test(e.key || '');
      if (!snip && !print) return;
      if (print) { e.preventDefault(); return; }
      away(); setTimeout(back, 2500);
      try { navigator.clipboard.writeText('MEDHELP').catch(function () {}); } catch (x) { /* clipboard not available */ }
    }
    window.addEventListener('keydown', key); window.addEventListener('keyup', key);
    ['copy', 'cut', 'contextmenu', 'dragstart'].forEach(function (t) {
      document.addEventListener(t, function (e) { if (!(e.target.closest && e.target.closest('input, textarea'))) e.preventDefault(); });
    });
  }

  /* ---------- One device per account ----------
     The first device a doctor opens is registered in devices/{uid}. The rules then serve chapters only to that sign-in.
     The key is random, stays on the device, and can be written but never read back by the doctor. */
  function deviceKey() {
    var k = null; try { k = localStorage.getItem('opd.device'); } catch (e) { /* no storage */ }
    if (k) return k;
    var a = new Uint8Array(24); crypto.getRandomValues(a);
    k = Array.prototype.map.call(a, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
    try { localStorage.setItem('opd.device', k); } catch (e) { /* no storage */ }
    return k;
  }
  function deviceLabel() {
    var u = navigator.userAgent;
    var os = /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) ? 'iPad' : inApp ? 'Android app' : /Android/.test(u) ? 'Android phone' : /Windows/.test(u) ? 'Windows' : /Mac/.test(u) ? 'Mac' : 'Other device';
    var br = /Edg\//.test(u) ? 'Edge' : /SamsungBrowser/.test(u) ? 'Samsung browser' : /Firefox|FxiOS/.test(u) ? 'Firefox' : /Chrome|CriOS/.test(u) ? 'Chrome' : /Safari/.test(u) ? 'Safari' : 'browser';
    return os + ', ' + br;
  }
  function claimDevice() {
    // Before the new rules are pasted into Firebase this document cannot be read; the app then works without the limit.
    return fromServer(db.collection('policy').doc('deviceLock')).then(function () { return true; }, function (e) { if (isDenied(e)) return false; throw e; }).then(function (enforced) {
      if (!enforced) return true;
      return user.getIdTokenResult().then(function (t) {
        return online(db.collection('devices').doc(user.uid).set({ key: deviceKey(), authTime: Number(t.claims.auth_time), label: deviceLabel(), at: firebase.firestore.FieldValue.serverTimestamp() }));
      }).then(function () { return true; }, function (e) { if (isDenied(e)) return false; throw e; });
    });
  }
  function deviceScreen(asked) {
    gate(true); bar('MEDHELP', 'One device per account');
    view.innerHTML = '<div class="auth-card"><h2>This account is registered on another device</h2>' +
      '<p class="auth-lead">Each subscription works on one device. Open MEDHELP on the device you used first, or ask the editor to move your account to this one.</p>' +
      '<p class="auth-who">Signed in as <b>' + esc(user.email) + '</b></p>' +
      '<p class="auth-msg" id="mvMsg" role="status">' + (asked ? 'Request sent. After the editor approves the move, tap "Try again".' : '') + '</p>' +
      '<div class="auth-links">' + (asked ? '' : '<button class="btn btn-main" id="mvBtn" type="button">Ask to move to this device</button>') +
      '<button class="btn" id="retryBtn" type="button">Try again</button><button class="btn" id="outBtn" type="button">Sign out</button></div></div>';
    document.getElementById('retryBtn').onclick = function () { location.reload(); };
    document.getElementById('outBtn').onclick = function () { leave(); };
    var mv = document.getElementById('mvBtn');
    if (mv) mv.onclick = function () {
      mv.disabled = true;
      online(db.collection('users').doc(user.uid).update({ moveAskedAt: firebase.firestore.FieldValue.serverTimestamp() }))
        .then(function () { deviceScreen(true); }, function (e) { mv.disabled = false; var m = document.getElementById('mvMsg'); m.className = 'auth-msg err'; m.textContent = friendly(e); });
    };
  }
  // Signs out and removes the chapters saved on this device.
  function leave() {
    started = false;
    try { localStorage.removeItem('opd.contentVersion'); } catch (e) { /* no storage */ }
    return auth.signOut().then(function () { return db.terminate(); }).then(function () { return db.clearPersistence(); })
      .catch(function () {}).then(function () { location.replace(location.pathname); });
  }

  // Google does not allow its sign-in page inside an app's web view. The Android app shows the phone's account sheet and sends back a token.
  function appGoogleSignIn() {
    var ch = window.MedhelpApp;
    if (!ch) return Promise.reject({ code: 'app/google-failed' });
    return new Promise(function (ok, no) {
      ch.onmessage = function (ev) {
        var r = {}; try { r = JSON.parse(ev.data); } catch (e) { /* handled below */ }
        if (r.idToken) ok(r.idToken); else no({ code: r.error === 'cancelled' ? 'auth/popup-closed-by-user' : 'app/google-failed' });
      };
      ch.postMessage('google-sign-in');
    }).then(function (t) { return auth.signInWithCredential(firebase.auth.GoogleAuthProvider.credential(t)); });
  }

  /* ---------- Screens ---------- */
  function signInScreen(done) {
    gate(true); bar('MEDHELP', 'Sign in to continue');
    var mode = 'in';
    function draw(msg, isErr) {
      view.innerHTML =
        '<div class="auth-card">' +
        '<h2>' + (mode === 'in' ? 'Sign in' : 'Create account') + '</h2>' +
        '<p class="auth-lead">This guide is for medical officers approved by the editor. After you sign up, your access is checked before chapters open.</p>' +
        '<button class="btn btn-google" id="gBtn" type="button"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.7z"/><path fill="#34A853" d="M12 24c3.2 0 6-1.1 7.9-2.9l-3.9-3c-1.1.7-2.4 1.2-4 1.2-3.1 0-5.7-2.1-6.6-4.9h-4v3.1A12 12 0 0 0 12 24z"/><path fill="#FBBC05" d="M5.4 14.4a7.2 7.2 0 0 1 0-4.7V6.6h-4a12 12 0 0 0 0 10.8l4-3z"/><path fill="#EA4335" d="M12 4.8c1.7 0 3.3.6 4.5 1.8l3.4-3.4A12 12 0 0 0 1.4 6.6l4 3.1C6.3 6.9 8.9 4.8 12 4.8z"/></svg>Continue with Google</button>' +
        '<div class="auth-or"><span>or with email</span></div>' +
        '<form id="eForm" novalidate>' +
        (mode === 'up' ? '<label>Full name<input id="fName" autocomplete="name" required></label>' : '') +
        '<label>Email<input id="fEmail" type="email" autocomplete="email" required></label>' +
        '<label>Password<input id="fPass" type="password" autocomplete="' + (mode === 'in' ? 'current-password' : 'new-password') + '" minlength="8" required></label>' +
        '<button class="btn btn-main" type="submit">' + (mode === 'in' ? 'Sign in' : 'Create account') + '</button>' +
        '</form>' +
        (msg ? '<p class="auth-msg' + (isErr ? ' err' : '') + '" role="status">' + esc(msg) + '</p>' : '') +
        '<div class="auth-links">' +
        (mode === 'in' ? '<button type="button" class="link" id="swap">Create account</button><button type="button" class="link" id="reset">Forgot password?</button>'
                       : '<button type="button" class="link" id="swap">I already have an account</button>') +
        '</div></div>';
      document.getElementById('gBtn').onclick = function () {
        if (inApp) return appGoogleSignIn().catch(function (e) { draw(friendly(e), true); });
        var p = new firebase.auth.GoogleAuthProvider();
        p.setCustomParameters({ prompt: 'select_account' });
        auth.signInWithPopup(p).catch(function (e) {
          if (e && (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment')) return auth.signInWithRedirect(p);
          draw(friendly(e), true);
        });
      };
      document.getElementById('swap').onclick = function () { mode = mode === 'in' ? 'up' : 'in'; draw(); };
      var r = document.getElementById('reset');
      if (r) r.onclick = function () {
        var em = document.getElementById('fEmail').value.trim();
        if (!em) return draw('Type your email above, then tap "Forgot password?" again.', true);
        auth.sendPasswordResetEmail(em).then(function () { draw('A password reset link was sent to ' + em + '.'); }, function (e) { draw(friendly(e), true); });
      };
      document.getElementById('eForm').onsubmit = function (ev) {
        ev.preventDefault();
        var em = document.getElementById('fEmail').value.trim(), pw = document.getElementById('fPass').value;
        if (mode === 'in') return auth.signInWithEmailAndPassword(em, pw).catch(function (e) { draw(friendly(e), true); });
        var nm = document.getElementById('fName').value.trim();
        if (!nm) return draw('Please type your full name so the editor can recognise you.', true);
        if (pw.length < 8) return draw('Use a password of at least 8 characters.', true);
        signupName = nm;
        auth.createUserWithEmailAndPassword(em, pw).then(function (c) { return c.user.updateProfile({ displayName: nm }); })
          .then(function () { done && done(); }).catch(function (e) { draw(friendly(e), true); });
      };
    }
    draw();
  }

  function pendingScreen(status) {
    gate(true); bar('MEDHELP', 'Waiting for approval');
    var blocked = status === 'blocked';
    view.innerHTML = '<div class="auth-card"><h2>' + (blocked ? 'Access not approved' : 'Thanks for signing up') + '</h2>' +
      '<p class="auth-lead">' + (blocked ? 'Your account does not have access to this guide. Contact the editor if you think this is a mistake.'
        : 'Your account is waiting for the editor to approve it. This page opens the guide by itself as soon as you are approved.') + '</p>' +
      '<p class="auth-who">Signed in as <b>' + esc(user.email) + '</b></p>' +
      '<button class="btn" id="outBtn" type="button">Sign out</button></div>';
    document.getElementById('outBtn').onclick = function () { leave(); };
  }

  /* ---------- Data ---------- */
  function ensureProfile() {
    var ref = db.collection('users').doc(user.uid);
    return fromServer(ref).then(function (snap) {
      if (snap.exists) return snap.data();
      var p = { email: user.email || '', name: user.displayName || signupName || '', status: 'pending', requestedAt: firebase.firestore.FieldValue.serverTimestamp() };
      return online(ref.set(p)).then(function () { return p; });
    });
  }
  function checkAdmin() {
    var ref = db.collection('admins').doc(user.uid);
    return fromServer(ref).then(function (s) {
      if (s.exists) return true;
      if (!user.emailVerified) return false;
      // First sign-in by the editor's email creates the admin record (allowed only for that email by the rules).
      return online(ref.set({ email: user.email })).then(function () { return true; }, function (e) { if (isNet(e)) throw e; return false; });
    }, function (e) { if (isNet(e)) throw e; return false; });
  }
  // One read per launch when nothing changed: book/meta carries a content version; chapters come from the
  // device cache when the version matches, and from the server only after a new upload (or if the cache is incomplete).
  var lastBook = null;   // chapter list from the last content load, for the Admin review-date list
  function fetchContent() {
    var empty = { book: { bookTitle: 'MEDHELP', bookSubtitle: 'Adult OPD guide for medical officers', sectionLabels: {}, groups: [], chapters: [] }, md: {} };
    return fromServer(db.collection('book').doc('meta')).then(function (meta) {
      if (!meta.exists) return empty;
      var data = meta.data(), book = JSON.parse(data.json), ver = String(data.version || ''), key = 'opd.contentVersion';
      lastBook = book; seenVersion = ver;
      var ids = book.chapters.map(function (c) { return c.id; });
      function pack(qs) { var md = {}; qs.forEach(function (d) { md[d.id] = d.data().md; }); return { book: book, md: md }; }
      function server() { return online(db.collection('chapters').get({ source: 'server' }), 90000).then(function (qs) { try { if (ver) localStorage.setItem(key, ver); } catch (e) { /* no storage */ } return pack(qs); }); }
      var cached = null; try { cached = localStorage.getItem(key); } catch (e) { /* no storage */ }
      if (!ver || cached !== ver) return server();
      return db.collection('chapters').get({ source: 'cache' }).then(function (qs) {
        var r = pack(qs);
        return ids.every(function (id) { return typeof r.md[id] === 'string'; }) ? r : server();
      }, server);
    });
  }
  // The upload date of the content the doctor was reading, so a report can be matched to the text it is about.
  function contentStamp() {
    var v = null; try { v = localStorage.getItem('opd.contentVersion'); } catch (e) { /* no storage */ }
    var d = v && /^\d{12,}$/.test(v) ? new Date(+v) : null;
    return d ? ' · content uploaded ' + d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
  }
  function report(x) {
    if (!user) return Promise.reject(new Error('not signed in'));
    return db.collection('reports').add({ uid: user.uid, email: user.email || '', name: user.displayName || '', ch: String(x.ch), chTitle: String(x.chTitle || ''), sec: String(x.sec),
      secTitle: String(x.secTitle || ''), version: String(x.version || '') + contentStamp(), text: String(x.text).slice(0, 1500), createdAt: firebase.firestore.FieldValue.serverTimestamp() });
  }

  function watermark(text) {
    var old = document.getElementById('wm'); if (old) old.remove();
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><text x="10" y="110" transform="rotate(-24 160 90)" font-family="sans-serif" font-size="14" fill="#808080" fill-opacity="0.13">' +
      esc(text) + '</text></svg>';
    var d = document.createElement('div'); d.id = 'wm';
    d.style.backgroundImage = 'url("data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg) + '")';
    document.body.appendChild(d);
  }

  function addChrome() {
    var about = document.getElementById('aboutText');
    if (about && !document.getElementById('acctRow')) {
      var row = document.createElement('div'); row.className = 'set-row'; row.id = 'acctRow';
      row.innerHTML = '<span class="acct">' + esc(user.email) + '</span><button class="btn btn-small" id="soBtn" type="button">Sign out</button>';
      about.parentNode.insertBefore(row, about);
      document.getElementById('soBtn').onclick = function () { leave(); };
    }
    var tin = document.querySelector('.tabs-in');
    if (admin && tin && !tin.querySelector('[data-tab="admin"]')) {
      var a = document.createElement('a'); a.className = 'tab'; a.href = '#admin'; a.dataset.tab = 'admin';
      a.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6z"/><path d="M9 12l2 2 4-4"/></svg>Admin';
      tin.appendChild(a);
    }
  }

  /* ---------- Public API used by app.js ---------- */
  var started = false;
  function load() {
    return new Promise(function (resolve, reject) {
      var unsubProfile = null, opening = false;
      auth.getRedirectResult().catch(function () {});
      auth.onAuthStateChanged(function (u) {
        if (unsubProfile) { unsubProfile(); unsubProfile = null; }
        if (!u) {
          user = null; admin = false;
          var wm = document.getElementById('wm'); if (wm) wm.remove();
          var acct = document.getElementById('acctRow'); if (acct) acct.remove();
          var at = document.querySelector('.tab[data-tab="admin"]'); if (at) at.remove();
          if (started) { location.replace(location.pathname); return; }
          return signInScreen();
        }
        user = u; opening = false; gate(true);
        view.innerHTML = '<p class="loading">Checking your access…</p>';
        checkAdmin().then(function (isA) {
          admin = isA;
          return ensureProfile();
        }).then(function (p) {
          profile = p;
          // Live updates: the waiting screen opens by itself once the editor approves.
          unsubProfile = db.collection('users').doc(user.uid).onSnapshot(function (s) {
            profile = s.data() || profile;
            var ok = admin || (profile && profile.status === 'approved');
            if (!ok) { opening = false; gate(true); return pendingScreen(profile && profile.status); }
            if (opening) return;
            opening = true;
            view.innerHTML = '<p class="loading">Loading chapters…</p>';
            (admin ? Promise.resolve(true) : claimDevice()).then(function (mine) {
              if (!mine) return deviceScreen(false);
              return fetchContent().then(function (res) {
                gate(false); watermark(user.email); addChrome();
                if (!started) { started = true; watchConnection(); protectScreen(); resolve(res); }
                else { pendingContent = res; window.OPDApp && window.OPDApp.reload(); }
              });
            }).catch(function (e) {
              if (isNet(e)) return netScreen();
              view.innerHTML = '<p class="empty">Chapters could not be loaded. ' + esc(friendly(e)) + '</p>';
            });
          }, function (e) { if (isNet(e)) return netScreen(); view.innerHTML = '<p class="empty">' + esc(friendly(e)) + '</p>'; });
        }).catch(function (e) {
          if (isNet(e)) return netScreen();
          view.innerHTML = '<div class="auth-card"><p class="auth-msg err">' + esc(friendly(e)) + '</p><button class="btn" id="outBtn" type="button">Sign out</button></div>';
          document.getElementById('outBtn').onclick = function () { leave(); };
        });
      });
    });
  }
  var pendingContent = null;
  var loadOnce = load;
  window.OPDAuth = {
    load: function () {
      if (pendingContent) { var r = pendingContent; pendingContent = null; return Promise.resolve(r); }
      if (started) return fetchContent();
      return loadOnce();
    },
    isAdmin: function () { return admin; },
    report: report,
    renderAdmin: renderAdmin
  };

  /* ---------- Admin screen ---------- */
  function renderAdmin(el) {
    el.innerHTML = '<div class="admin"><p class="loading">Loading doctors…</p></div>';
    var devs = {};
    db.collection('devices').get().then(function (qs) { qs.forEach(function (d) { devs[d.id] = d.data(); }); }, function () { devs = null; }).then(function () { return db.collection('users').get(); }).then(function (qs) {
      var rows = []; qs.forEach(function (d) { var x = d.data(); x.uid = d.id; if (d.id !== user.uid) rows.push(x); });
      var order = { pending: 0, approved: 1, blocked: 2 };
      rows.sort(function (a, b) { return (order[a.status] - order[b.status]) || String(a.email).localeCompare(b.email); });
      var n = { pending: 0, approved: 0, blocked: 0 }; rows.forEach(function (r) { n[r.status] = (n[r.status] || 0) + 1; });
      var h = '<div class="admin">' +
        '<div class="eyebrow">Doctors · ' + n.pending + ' waiting, ' + n.approved + ' approved, ' + n.blocked + ' blocked</div><div class="ch-list">';
      if (!rows.length) h += '<p class="empty">Nobody has signed up yet.</p>';
      function devLine(r) {
        var d = devs && devs[r.uid]; if (!d) return '';
        return '<br><span class="ch-sub">' + (d.open ? 'Next device they open will be registered' : 'Device: ' + esc(d.label)) + (r.moveAskedAt && !d.open ? ' · <b>asks to move to a new device</b>' : '') + '</span>';
      }
      if (!devs) h += '<p class="empty">The one-device limit is off. Paste the new Firestore rules to switch it on.</p>';
      rows.forEach(function (r) {
        h += '<div class="u-row"><div class="u-meta"><b>' + esc(r.name || '(no name)') + '</b><br><span class="ch-sub">' + esc(r.email) + '</span><br>' +
          '<span class="pill ' + (r.status === 'approved' ? 'approved' : 'draft') + '">' + esc(r.status) + '</span>' + devLine(r) + '</div><div class="u-act">' +
          (devs && devs[r.uid] && !devs[r.uid].open ? '<button class="btn btn-small' + (r.moveAskedAt ? ' btn-main' : '') + '" data-move="' + esc(r.uid) + '">Allow new device</button>' : '') +
          (r.status !== 'approved' ? '<button class="btn btn-small btn-main" data-uid="' + esc(r.uid) + '" data-set="approved">Approve</button>' : '') +
          (r.status !== 'blocked' ? '<button class="btn btn-small" data-uid="' + esc(r.uid) + '" data-set="blocked">' + (r.status === 'approved' ? 'Remove access' : 'Decline') + '</button>' : '') +
          '</div></div>';
      });
      h += '</div><div class="eyebrow">Chapters</div><div class="admin-box"><p>To add or update chapters, choose the content file you were sent (<b>content-bundle.json</b>). It replaces the chapters every doctor sees.</p>' +
        '<label class="btn btn-main file-btn">Choose content file<input type="file" id="bundle" accept=".json,application/json" hidden></label><p class="auth-msg" id="upMsg" role="status"></p></div></div>';
      h += '<div class="admin"><div class="eyebrow">Problem reports from doctors</div><div id="repList"><p class="loading">Loading reports…</p></div></div>';
      h += reviewList();
      el.innerHTML = h;
      loadReports(document.getElementById('repList'));
      el.querySelectorAll('[data-uid]').forEach(function (b) {
        b.onclick = function () {
          b.disabled = true;
          db.collection('users').doc(b.dataset.uid).update({ status: b.dataset.set, reviewedAt: firebase.firestore.FieldValue.serverTimestamp() })
            .then(function () { renderAdmin(el); }, function (e) { b.disabled = false; alert(friendly(e)); });
        };
      });
      el.querySelectorAll('[data-move]').forEach(function (b) {
        b.onclick = function () {
          b.disabled = true;
          // The old device stops working at once and cannot register itself again.
          db.collection('devices').doc(b.dataset.move).update({ open: true, authTime: 0 })
            .then(function () { return db.collection('users').doc(b.dataset.move).update({ moveAskedAt: firebase.firestore.FieldValue.delete() }); })
            .then(function () { renderAdmin(el); }, function (e) { b.disabled = false; alert(friendly(e)); });
        };
      });
      document.getElementById('bundle').onchange = function (ev) { upload(ev.target.files[0]); };
    }, function (e) { el.innerHTML = '<p class="empty">' + esc(friendly(e)) + '</p>'; });
  }

  // Chapters whose sources were last checked more than 12 months ago, oldest first. Shown only here, never to doctors.
  function reviewList() {
    var chs = (lastBook && lastBook.chapters) || [], cut = new Date(); cut.setFullYear(cut.getFullYear() - 1);
    var due = chs.filter(function (c) { return c.checked && new Date(c.checked + 'T00:00:00') < cut; })
      .sort(function (a, b) { return a.checked < b.checked ? -1 : 1; });
    var oldest = chs.filter(function (c) { return c.checked; }).sort(function (a, b) { return a.checked < b.checked ? -1 : 1; })[0];
    var body = due.length
      ? '<div class="ch-list">' + due.map(function (c) { return '<div class="u-row"><div class="u-meta"><b><a href="#' + esc(c.id) + '">' + esc(c.title) + '</a></b><br><span class="ch-sub">Sources checked ' + esc(c.checked) + '</span></div></div>'; }).join('') + '</div>'
      : '<p class="empty">No chapter is more than 12 months past its source check.' + (oldest ? ' Oldest check: ' + esc(oldest.title) + ', ' + esc(oldest.checked) + '.' : '') + '</p>';
    return '<div class="admin"><div class="eyebrow">Chapters due for source review</div>' + body + '</div>';
  }
  function loadReports(box) {
    db.collection('reports').orderBy('createdAt', 'desc').limit(100).get().then(function (qs) {
      if (qs.empty) { box.innerHTML = '<p class="empty">No reports yet.</p>'; return; }
      var h = '<div class="ch-list">', docs = [], nClosed = 0;
      qs.forEach(function (d) { docs.push(d); if (d.data().closedAt) nClosed++; });
      docs.sort(function (a, b) { return (a.data().closedAt ? 1 : 0) - (b.data().closedAt ? 1 : 0); });
      if (nClosed === docs.length) h = '<p class="empty">No open reports.</p>' + h;
      docs.forEach(function (d) {
        var r = d.data(), when = r.createdAt && r.createdAt.toDate ? r.createdAt.toDate().toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
        h += '<div class="u-row"><div class="u-meta"><b><a href="#' + esc(r.ch) + '-s' + esc(r.sec) + '">' + esc(r.chTitle || r.ch) + ' · ' + esc(r.sec) + ' ' + esc(r.secTitle) + '</a></b><br>' +
          '<span>' + esc(r.text) + '</span><br><span class="ch-sub">' + esc(r.name || '') + ' ' + esc(r.email || '') + ' · ' + esc(when) + (r.version ? ' · ' + esc(r.version) : '') + '</span>' +
          (r.closedAt ? '<br><span class="pill approved">closed</span> <span class="ch-sub">' + esc(r.closedAt.toDate ? r.closedAt.toDate().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '') + '</span>' : '') + '</div>' +
          (r.closedAt ? '' : '<div class="u-act"><button class="btn btn-small" data-rep="' + esc(d.id) + '">Mark as fixed</button></div>') + '</div>';
      });
      box.innerHTML = h + '</div>';
      box.querySelectorAll('[data-rep]').forEach(function (b) {
        b.onclick = function () { b.disabled = true; db.collection('reports').doc(b.dataset.rep).update({ closedAt: firebase.firestore.FieldValue.serverTimestamp() }).then(function () { loadReports(box); }, function (e) { b.disabled = false; alert(friendly(e)); }); };
      });
    }, function (e) { box.innerHTML = '<p class="empty">Reports need the updated Firestore rules. ' + esc(friendly(e)) + '</p>'; });
  }

  function upload(file) {
    var msg = document.getElementById('upMsg');
    if (!file) return;
    msg.className = 'auth-msg'; msg.textContent = 'Reading ' + file.name + '…';
    file.text().then(function (t) {
      var b = JSON.parse(t);
      if (!b.book || !b.chapters || !Array.isArray(b.book.chapters)) throw new Error('This is not an OPD guide content file.');
      var ids = b.book.chapters.map(function (c) { return c.id; });
      var missing = ids.filter(function (id) { return typeof b.chapters[id] !== 'string'; });
      if (missing.length) throw new Error('The file is missing chapters: ' + missing.join(', '));
      msg.textContent = 'Uploading ' + ids.length + ' chapters…';
      return db.collection('chapters').get().then(function (old) {
        var batch = db.batch();
        batch.set(db.collection('book').doc('meta'), { json: JSON.stringify(b.book), version: String(Date.now()), updatedAt: firebase.firestore.FieldValue.serverTimestamp() });
        ids.forEach(function (id) { batch.set(db.collection('chapters').doc(id), { md: b.chapters[id], updatedAt: firebase.firestore.FieldValue.serverTimestamp() }); });
        old.forEach(function (d) { if (ids.indexOf(d.id) < 0) batch.delete(d.ref); });
        return batch.commit();
      }).then(function () {
        msg.textContent = 'Done. ' + ids.length + ' chapters are live for approved doctors.';
        return window.OPDApp && window.OPDApp.reload().then(function () { location.hash = 'admin'; });
      });
    }).catch(function (e) { msg.className = 'auth-msg err'; msg.textContent = friendly(e); });
  }
})();
