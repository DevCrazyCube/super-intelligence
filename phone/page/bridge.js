/* SI on your phone: the page's line to the computer. The phone app serves SI's own page on the phone and relays /rpc
   over SSH to `si rpc` on the computer (app/remote.js). Here the desktop window's own preload.js runs against that line,
   so window.si is the same API the window gets, call for call; what only works at the computer answers with an error.
   Until SI on the computer answers, this shows where things stand: pairing, reaching the computer, SI not open. */
(() => {
  const me = document.currentScript, scripts = (me.dataset.load || '').split(' ').filter(Boolean);
  const token = new URLSearchParams(location.search).get('t') || '';
  const wait = new Map(), on = {};
  let ws = null, seq = 0, live = false, booted = false, info = null, was = null, link = null;
  // the app's side of pings: whether Android lets SI show them ({"$":"pings"}), for Settings; and of its own updates
  // ({"$":"update"}: its version, a newer one if there is, and how an update is going)
  let pings = {}, update = null;

  // bytes (a pasted image) travel as base64
  const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s) };
  const pack = v => v instanceof Uint8Array ? { $b: b64(v) } : v instanceof ArrayBuffer ? { $b: b64(new Uint8Array(v)) } : Array.isArray(v) ? v.map(pack) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, pack(x)])) : v;
  const revive = v => Array.isArray(v) ? v.map(revive) : v && typeof v === 'object' ? (typeof v.$b === 'string' && Object.keys(v).length === 1 ? Uint8Array.from(atob(v.$b), c => c.charCodeAt(0)) : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, revive(x)]))) : v;
  const put = o => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)) };
  const shell = (k, a) => put({ $: k, a: a || {} });

  // what preload.js asks of Electron, answered over the line
  const ipcRenderer = {
    invoke: (c, ...a) => new Promise(res => { if (!live) return res({ error: "The computer isn't reachable right now." }); const i = ++seq; wait.set(i, res); put({ i, c, a: pack(a) }) }),
    send: (c, ...a) => { if (live) put({ s: c, a: pack(a) }) },
    sendSync: c => c === 'si:info' ? info : null,
    on: (ev, cb) => { (on[ev] ||= []).push(cb) },
  };
  const electron = { ipcRenderer, contextBridge: { exposeInMainWorld: (k, v) => { window[k] = v } }, webUtils: { getPathForFile: () => null } };
  window.__siRequire = n => { if (n === 'electron') return electron; throw new Error('No module ' + n) };
  const emit = (ev, a) => (on[ev] || []).forEach(f => { try { f(null, ...a) } catch (e) { console.error(e) } });

  // the phone has no desktop, compositor or folder picker, and it doesn't answer the computer's control requests
  function phoneSI() {
    const si = window.si;
    for (const k of ['buddy', 'onBuddyBack', 'onSpot', 'spotThread', 'lookTheme', 'onCursor', 'pointerOut', 'onCtl']) delete si[k];
    si.look = async () => ({ compositor: null, blur: false });
    si.onLook = () => { };
    si.pickFolder = async () => { window.toast && window.toast('Choose a folder on the computer, or type its path.'); return {} };
    si.openPath = async () => ({ error: 'That opens on the computer. Text files open here in SI.' });
    si.pathFor = () => null;
    si.phone = {
      topic: async () => { const o = await ipcRenderer.invoke('phone:topic'); return o && !o.error ? { ...o, ...pings } : o },
      allow: () => shell('allow'),
      onPings: cb => { (on['si:pings'] ||= []).push((_e, o) => cb(o)) },
      // the app's own updates, which the app checks and installs itself (Android asks to confirm)
      update: {
        state: () => update, check: () => shell('update', { do: 'check' }), install: () => shell('update', { do: 'install' }), open: () => shell('update', { do: 'open' }),
        onState: cb => { (on['si:update'] ||= []).push((_e, o) => cb(o)) },
      },
    };
    si.shell = { open: url => shell('open', { url }), forget: () => shell('forget') };
  }

  // SI's own conversation is the computer's: its id comes from the window there, and a new one goes back to it
  const rawSet = Storage.prototype.setItem;
  async function prefs() {
    const r = await ipcRenderer.invoke('prefs');
    let p = {}; try { p = JSON.parse(localStorage.getItem('si.prefs') || '{}') } catch { }
    if (r && !r.error) { if (r.mainSid) p.mainSid = r.mainSid; else delete p.mainSid }
    rawSet.call(localStorage, 'si.prefs', JSON.stringify(p));
    let sid = p.mainSid || null;
    Storage.prototype.setItem = function (k, v) {
      rawSet.call(this, k, v);
      if (this === localStorage && k === 'si.prefs') { try { const n = JSON.parse(v).mainSid || null; if (n && n !== sid) { sid = n; ipcRenderer.invoke('prefs', n) } } catch { } }
    };
  }

  const add = src => new Promise(res => { const s = document.createElement('script'); if (src.startsWith('m:')) { s.type = 'module'; src = src.slice(2) } s.src = src; s.onload = s.onerror = res; document.body.append(s) });
  async function boot() {
    booted = true;
    await prefs();
    // preload.js as the desktop window runs it, wrapped by build.py in a function that takes require
    await add('preload.js'); window.__siPreload(window.__siRequire);
    phoneSI();
    // the classic scripts in order, each before the next; the modules (the mascot, the paint) after them
    for (const s of scripts) await add(s);
    gate(null);
    if (link) { const id = link; link = null; go(id) }
  }
  const go = id => { location.hash = id === 'main' ? 'home' : 'session-' + id };

  // the screen while SI isn't reachable, in SI's own look
  const G = document.createElement('div'); G.id = 'gate'; G.setAttribute('role', 'status');
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const mark = '<img class="gm" src="si.svg" alt="">', spin = '<div class="spin" aria-hidden="true"></div>';
  function gate(s, o = {}) {
    if (!G.isConnected) document.body.append(G);
    if (!s) { G.hidden = true; return }
    const host = esc(o.host || 'your computer');
    const btn = (k, l, pri) => `<button type="button" class="btn${pri ? ' pri' : ''}" data-g="${k}">${l}</button>`, lk = (k, l) => `<button type="button" class="lk" data-g="${k}">${l}</button>`;
    const V = {
      unpaired: [mark, 'SI on your phone', 'On your computer, open SI’s Settings, then Phone, and tap Pair. Scan the code it shows.', btn('scan', 'Scan the code', 1) + lk('paste', 'Paste a pairing link')],
      pairing: [spin, `Pairing with ${host}`, 'Adding this phone’s key to the computer.', ''],
      connecting: [spin, `Reaching ${host}`, '', ''],
      opening: [spin, 'Opening SI', '', ''],
      launching: [spin, `Opening SI on ${host}`, 'It can take a few seconds.', ''],
      down: [mark, `SI isn’t open on ${host}`, 'The computer is on and reachable, but the SI app isn’t running.', btn('launch', 'Open SI', 1) + lk('retry', 'Try again')],
      off: [mark, `Can’t reach ${host}`, esc(o.why) || 'It may be asleep or off, or not on Tailscale. Check that Tailscale is on, here and on the computer.', btn('retry', 'Try again', 1) + lk('forget', 'Pair again')],
      error: [mark, 'Something went wrong', esc(o.why), btn('retry', 'Try again', 1) + lk('forget', 'Pair again')],
    }[s] || [spin, '', '', ''];
    G.hidden = false;
    G.innerHTML = `<div class="gb">${V[0]}${V[1] ? `<h1>${V[1]}</h1>` : ''}${V[2] ? `<p>${V[2]}</p>` : ''}${V[3] ? `<div class="ga">${V[3]}</div>` : ''}</div>`;
  }
  G.addEventListener('click', e => { const b = e.target.closest('[data-g]'); if (b) shell(b.dataset.g) });

  function state(o) {
    const s = o.s;
    if (s === 'up') {
      // back after the line dropped: start over, so nothing on the page is older than what the computer has
      if (booted && was && was !== 'up') { location.reload(); return }
      if (!booted) gate('opening', o);
    } else if (booted && s === 'connecting') gate('connecting', o);
    else gate(s, o);
    was = s;
  }

  function connect() {
    ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/rpc?t=${encodeURIComponent(token)}`);
    ws.onmessage = e => {
      let m; try { m = JSON.parse(e.data) } catch { return }
      if (m.$ === 'state') return state(m.a || {});
      if (m.$ === 'link') { if (booted) go(m.a.id); else link = m.a.id; return }
      if (m.$ === 'pings') { pings = m.a || {}; emit('si:pings', [pings]); return }
      if (m.$ === 'update') { update = m.a && typeof m.a === 'object' ? m.a : null; emit('si:update', [update]); return }
      if (m.$) return;
      if ('i' in m) { const f = wait.get(m.i); if (f) { wait.delete(m.i); f(revive(m.r)) } return }
      if (m.e === 'hello') { info = m.a && m.a[0] || {}; live = true; if (!booted) boot(); return }
      if (m.e === 'down') { live = false; gate('down', { host: info && info.host, ...(m.a && m.a[0]) }); return }
      if (m.e) emit(m.e, revive(m.a || []));
    };
    ws.onclose = () => {
      live = false; for (const f of wait.values()) f({ error: 'The connection to the computer dropped.' }); wait.clear();
      if (booted) gate('connecting', { host: info && info.host });
      setTimeout(connect, 800);
    };
  }

  // Android's back: close what's open, then go back a page; on the home page the app goes to the background
  window.__siBack = () => {
    if (!booted) return false;
    const m = document.getElementById('modal');
    if (m && m.classList.contains('on') || document.body.classList.contains('nav') || document.querySelector('.ctx')) { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true }
    if ((location.hash.slice(1) || 'home') !== 'home') { history.back(); return true }
    return false;
  };

  gate('connecting');
  connect();
})();
