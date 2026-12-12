// The Browser tab: a real page inside SI. A session that has one gets a view of its own, which the window places over
// the tab's area (web:place) and hides whenever the tab isn't showing or a dialog or menu is over it.
//
// The page is someone else's code, and SI can type into every agent's terminal, so the page gets nothing of SI's:
// - a persistent partition of its own (persist:si-browser): its cookies and sign-ins are not the window's
// - a sandboxed renderer with context isolation, no Node, no webview tag and no preload, so window.si and SI's IPC
//   don't exist there
// - http and https only; file:// only for .html files inside the session's own folder (also for what such a page
//   loads); anything else is refused, except mailto:, which goes to the mail app
// - links that open a new window open in the same view
// - every permission request (camera, microphone, notifications, location, clipboard, MIDI, USB, HID, serial…) is
//   refused, and so is every download
// - no devtools, and the window's own shortcuts (reload, devtools) can't be reached from the page
//
// Google refuses to sign anyone in inside an app's browser, whatever it calls itself, so on its sign-in pages the
// tab says so and offers the site in the computer's own browser. SI doesn't try to pass for a browser it isn't.
'use strict';
const { WebContentsView, BrowserWindow, session, shell, nativeImage, net } = require('electron');
const fs = require('fs');
const path = require('path');
const { fileURLToPath } = require('url');

const PART = 'persist:si-browser';
const ID = /^[\w.-]{1,64}$/;
const KEEP = 6, IDLE = 10 * 60e3;
// what each view's page may use: nothing past the page itself
const WP = {
  partition: PART, sandbox: true, contextIsolation: true, nodeIntegration: false, nodeIntegrationInSubFrames: false,
  nodeIntegrationInWorker: false, webviewTag: false, devTools: false, spellcheck: false, safeDialogs: true,
  navigateOnDragDrop: false, webSecurity: true, allowRunningInsecureContent: false, experimentalFeatures: false,
  autoplayPolicy: 'document-user-activation-required',
};

// a real path inside a real folder: a link or symlink out of the folder doesn't count as in it
function inside(f, root) {
  try { const rf = fs.realpathSync(f), rr = fs.realpathSync(root); return rf === rr || rf.startsWith(rr.endsWith(path.sep) ? rr : rr + path.sep) } catch { return false }
}
// Google's sign-in, which turns away embedded browsers
function google(raw) { try { const u = new URL(String(raw)); return u.protocol === 'https:' && u.hostname === 'accounts.google.com' } catch { return false } }
// the address as the view may load it, or null
function allow(raw, root, top = true) {
  let u; try { u = new URL(String(raw)) } catch { return null }
  if (u.protocol === 'http:' || u.protocol === 'https:') return u.href;
  if (u.protocol === 'file:' && typeof root === 'string' && path.isAbsolute(root)) {
    let f; try { f = fileURLToPath(u) } catch { return null }
    if (top && !/\.html?$/i.test(f)) return null;
    return inside(f, root) ? u.href : null;
  }
  return u.href === 'about:blank' ? u.href : null;
}

module.exports = function browser({ win, test, zoom, log }) {
  const V = new Map();  // session id -> { id, wc, view | host, root, b, shown, used, frame }
  let ses = null;
  const tell = (id, st) => { const w = win(); if (w && !w.isDestroyed()) w.webContents.send('web:state', id, st) };
  const byWc = wc => { for (const x of V.values()) if (x.wc === wc) return x; return null };

  function part() {
    if (ses) return ses;
    ses = session.fromPartition(PART);
    ses.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
    ses.setPermissionCheckHandler(() => false);
    ses.setDevicePermissionHandler(() => false);
    ses.on('select-hid-device', (e, _d, cb) => { e.preventDefault(); cb() });
    ses.on('select-serial-port', (e, _l, _wc, cb) => { e.preventDefault(); cb('') });
    ses.on('select-usb-device', (e, _d, cb) => { e.preventDefault(); cb() });
    ses.on('will-download', (e, item, wc) => { e.preventDefault(); const x = byWc(wc); if (x) tell(x.id, { download: String(item.getFilename() || '').slice(0, 120) }) });
    ses.setSpellCheckerEnabled(false);
    // the test pictures never reach Google: a stand-in answers for its sign-in
    if (test) ses.protocol.handle('https', req => google(req.url)
      ? new Response('<!doctype html><title>Sign in - Google Accounts</title><body style="font:500 16px sans-serif;padding:40px"><h1>Sign in</h1><p>Use your Google Account</p>', { headers: { 'content-type': 'text/html' } })
      : net.fetch(req, { bypassCustomProtocolHandlers: true }));
    // a plain Chrome to the sites it visits, without SI's and Electron's names in the user agent
    ses.setUserAgent(ses.getUserAgent().replace(/\s(SI|si|Electron)\/\S+/g, ''));
    // a local page reaches only into its own session's folder
    ses.webRequest.onBeforeRequest({ urls: ['file://*/*'] }, (d, cb) => {
      const x = [...V.values()].find(v => v.wc && !v.wc.isDestroyed() && v.wc.id === d.webContentsId);
      cb({ cancel: !(x && allow(d.url, x.root, d.resourceType === 'mainFrame')) });
    });
    return ses;
  }

  function make(id) {
    part();
    let x;
    if (test) {
      // offscreen pictures: a view inside the offscreen window paints at the window's size, so here the page gets an
      // offscreen window of its own, the view's size, and main.js lays its frames over the window's (over())
      const host = new BrowserWindow({ show: false, frame: false, width: 400, height: 300, webPreferences: { ...WP, offscreen: true, zoomFactor: zoom() } });
      host.webContents.setFrameRate(+process.env.SI_FPS || 15);
      x = { id, wc: host.webContents, host, frame: null };
      host.webContents.on('paint', (_e, _d, img) => { x.frame = img });
    } else {
      const view = new WebContentsView({ webPreferences: WP });
      view.setBackgroundColor('#ffffff'); view.setVisible(false);
      win().contentView.addChildView(view);
      x = { id, wc: view.webContents, view };
    }
    Object.assign(x, { root: null, b: null, shown: false, used: Date.now() });
    const wc = x.wc, ok = u => allow(u, x.root);
    const blocked = u => { const s = String(u).split(':')[0].slice(0, 20); if (/^mailto$/i.test(s)) ext(String(u)); else tell(id, { blocked: s }) };
    wc.setWindowOpenHandler(({ url }) => { const u = ok(url); if (u) wc.loadURL(u).catch(() => { }); else blocked(url); return { action: 'deny' } });
    wc.on('will-navigate', (e, url) => { if (!ok(url)) { e.preventDefault(); blocked(url) } });
    wc.on('will-redirect', (e, url) => { if (!ok(url)) { e.preventDefault(); blocked(url) } });
    wc.on('will-frame-navigate', e => { if (!e.isMainFrame && !/^(about|data|blob):/i.test(e.url) && !allow(e.url, x.root, false)) e.preventDefault() });
    wc.on('will-attach-webview', e => e.preventDefault());
    wc.on('devtools-opened', () => wc.closeDevTools());
    // the window's menu shortcuts would reach SI itself: reload and history act on the page instead, devtools on nothing
    wc.on('before-input-event', (e, i) => {
      if (i.type !== 'keyDown') return;
      const k = String(i.key || '').toLowerCase(), c = i.control || i.meta;
      if ((c && k === 'r') || k === 'f5') { e.preventDefault(); wc.reload() }
      else if (i.alt && k === 'arrowleft') { e.preventDefault(); if (wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack() }
      else if (i.alt && k === 'arrowright') { e.preventDefault(); if (wc.navigationHistory.canGoForward()) wc.navigationHistory.goForward() }
      else if (k === 'f12' || (c && i.shift && /^[ijc]$/.test(k))) e.preventDefault();
    });
    // on Google's sign-in, the site that sent the page there: that's what opens in the computer's browser
    const st = nav => {
      if (wc.isDestroyed()) return;
      const url = wc.getURL(), g = google(url);
      if (!g && /^https?:/i.test(url)) x.site = url;
      tell(id, { url, title: wc.getTitle(), back: wc.navigationHistory.canGoBack(), fwd: wc.navigationHistory.canGoForward(), loading: wc.isLoading(), nav, google: g ? x.site || url : '' });
    };
    for (const ev of ['page-title-updated', 'did-start-loading', 'did-stop-loading']) wc.on(ev, () => st(false));
    // a navigation that committed: the page is there (a failed load doesn't commit)
    wc.on('did-navigate', () => st(true)); wc.on('did-navigate-in-page', (_e, _u, main) => st(!!main));
    wc.on('did-fail-load', (_e, code, desc, url, main) => { if (main && code !== -3) tell(id, { error: String(desc || 'It did not load.'), url }) });
    wc.on('render-process-gone', () => tell(id, { error: 'The page stopped.', url: x.url }));
    V.set(id, x);
    trim();
    return x;
  }
  function drop(x) {
    V.delete(x.id);
    try { if (x.view) { const w = win(); if (w && !w.isDestroyed()) w.contentView.removeChildView(x.view); x.wc.close() } else x.host.destroy() } catch { }
  }
  // a few views stay alive while hidden, so going back to one keeps its page; the oldest go first
  function trim() {
    const hidden = [...V.values()].filter(x => !x.shown).sort((a, b) => a.used - b.used);
    while (V.size > KEEP && hidden.length) drop(hidden.shift());
    for (const x of hidden) if (Date.now() - x.used > IDLE && V.has(x.id)) drop(x);
  }
  setInterval(trim, 60e3).unref();

  function ext(u) {
    if (test) { log && log('open', u); return { ok: true, test: true } }
    if (/^(https?|mailto):/i.test(u)) { shell.openExternal(u); return { ok: true } }
    return { error: 'Not a web page.' };
  }

  // the window's area for each view it shows, in its CSS pixels; every view not in the list is hidden
  function place(list) {
    const w = win(); if (!w || w.isDestroyed()) return;
    // the window's own zoom: test pictures draw it at SI_SCALE
    const z = test ? zoom() : w.webContents.getZoomFactor(), on = new Set();
    for (const r of Array.isArray(list) ? list.slice(0, 8) : []) {
      const x = r && ID.test(r.id || '') && V.get(r.id); if (!x) continue;
      const b = { x: Math.round(r.x * z), y: Math.round(r.y * z), width: Math.max(1, Math.round(r.w * z)), height: Math.max(1, Math.round(r.h * z)) };
      if (![b.x, b.y, b.width, b.height].every(Number.isFinite)) continue;
      x.b = b; x.radius = Math.round((+r.r || 0) * z); x.shown = true; x.used = Date.now(); on.add(x.id);
      if (x.view) { x.view.setBounds(b); if (x.view.setBorderRadius) x.view.setBorderRadius(x.radius); x.view.setVisible(true) }
      else { const [cw, ch] = x.host.getContentSize(); if (cw !== b.width || ch !== b.height) x.host.setContentSize(b.width, b.height) }
    }
    for (const x of V.values()) if (!on.has(x.id) && x.shown) { x.shown = false; x.used = Date.now(); if (x.view) x.view.setVisible(false) }
  }

  const api = {
    open(id, url, root, again) {
      if (!ID.test(id || '')) return { error: 'Bad session' };
      root = typeof root === 'string' && path.isAbsolute(root) ? path.normalize(root) : null;
      const x = V.get(id) || make(id); x.root = root;
      const u = allow(url, root);
      if (!u) return { error: /^file:/i.test(String(url)) ? 'Only HTML files in this session’s folder open here.' : 'Only web pages open here.' };
      x.url = u; if (!google(u)) x.site = u;
      if (again || x.wc.getURL() !== u) x.wc.loadURL(u).catch(() => { });
      return { ok: true, url: u };
    },
    nav(id, act) {
      const x = V.get(id); if (!x) return { error: 'No page' };
      const h = x.wc.navigationHistory;
      if (act === 'back' && h.canGoBack()) h.goBack(); else if (act === 'forward' && h.canGoForward()) h.goForward();
      else if (act === 'reload') x.wc.reload(); else if (act === 'stop') x.wc.stop();
      return { ok: true };
    },
    // a new version of the page that's open: load it again, even while the view is hidden
    reload(id, url) { const x = V.get(id); if (!x) return { ok: false }; if (!url || x.wc.getURL() === url || x.url === url) { x.wc.reload(); return { ok: true } } return { ok: false } },
    external(id, url) {
      const x = V.get(id), u = String(url || (x && x.wc.getURL()) || '');
      if (/^https?:/i.test(u)) { try { return ext(new URL(u).href) } catch { return { error: 'Not a web page.' } } }
      if (/^file:/i.test(u) && x && allow(u, x.root)) { const f = fileURLToPath(u); if (test) { log && log('open', f); return { ok: true, test: true } } shell.openPath(f); return { ok: true } }
      return { error: 'Not a web page.' };
    },
    close(id) { const x = V.get(id); if (x) drop(x); return { ok: true } },
    place,
    // the pages' frames laid over the window's, for the offscreen pictures, with the views' round corners
    over(img) {
      const vis = [...V.values()].filter(x => x.shown && x.frame && !x.frame.isEmpty() && x.b);
      if (!vis.length || !img) return img;
      const { width: W, height: H } = img.getSize(), out = Buffer.from(img.toBitmap());
      for (const x of vis) {
        const { width: fw, height: fh } = x.frame.getSize(), src = x.frame.toBitmap(), b = x.b, r = x.radius || 0;
        const h = Math.min(fh, b.height), w = Math.min(fw, b.width);
        for (let yy = 0; yy < h; yy++) {
          const ty = b.y + yy; if (ty < 0 || ty >= H) continue;
          // inside a rounded corner the row starts and ends further in
          const dy = yy < r ? r - yy - .5 : yy >= h - r ? yy - (h - r) + .5 : 0, cut = dy ? Math.ceil(r - Math.sqrt(Math.max(0, r * r - dy * dy))) : 0;
          const x0 = Math.max(cut, -b.x), x1 = Math.min(w - cut, W - b.x); if (x1 <= x0) continue;
          src.copy(out, (ty * W + b.x + x0) * 4, (yy * fw + x0) * 4, (yy * fw + x1) * 4);
        }
      }
      return nativeImage.createFromBitmap(out, { width: W, height: H });
    },
    shown: () => [...V.values()].some(x => x.shown),
  };
  return api;
};
module.exports.allow = allow;
module.exports.google = google;
