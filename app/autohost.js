// The main process's side of connectors and automations: it builds both from app/connectors.js and app/automations.js
// with the real system plugged in, and answers the page's requests for them.
//
// Test runs (SI_SHOT) never touch the real system: systemd only through SI_SYSTEMCTL and SI_UNIT_DIR, notifications only
// into SI_NOTIFY_LOG. Without those, a test run refuses to schedule and shows no notification.
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const { ipcMain, shell, Notification } = require('electron');
const Conn = require('./connectors');
const Auto = require('./automations');

module.exports = function host({ HOME, run, which, spawn, tenv, getWin }) {
  const test = !!process.env.SI_SHOT;
  const send = (ch, ...a) => { const w = getWin(); if (w && !w.isDestroyed()) w.webContents.send(ch, ...a) };
  const installed = __dirname === '/usr/lib/si';
  const py = process.env.SI_PYTHON || '/usr/bin/python3';
  const siArgv = installed ? ['/usr/bin/si'] : [py, '-I', path.join(__dirname, 'sictl.py')];

  // the agents' commands run from your home folder, so a project's own settings never come into it
  const conn = Conn.create({ home: HOME, exec: (c, a, o) => run(c, a, { ...o, cwd: HOME, env: tenv() }), which, spawn: (c, a, o) => spawn(c, a, { ...o, cwd: HOME, env: tenv() }) });

  const sysctl = process.env.SI_SYSTEMCTL || (test ? null : 'systemctl');
  const scheduler = Auto.systemd({
    unitDir: process.env.SI_UNIT_DIR || path.join(process.env.XDG_CONFIG_HOME || path.join(HOME, '.config'), 'systemd', 'user'),
    systemctl: args => sysctl ? run(sysctl, ['--user', ...args]) : Promise.resolve({ code: 1, err: 'a test run schedules only through SI_SYSTEMCTL' }),
    execStart: siArgv,
  });
  const keep = new Set();
  function notifier(title, body, key) {
    if (process.env.SI_NOTIFY_LOG) { fs.appendFileSync(process.env.SI_NOTIFY_LOG, JSON.stringify({ title, body, key, t: Date.now() }) + '\n'); send('auto:notified', { title, body, key }); return }
    if (test || !Notification.isSupported()) return;
    const n = new Notification({ title, body, icon: path.join(__dirname, 'si.png') });
    keep.add(n); n.on('close', () => keep.delete(n));
    n.on('click', () => { keep.delete(n); const w = getWin(); if (w && !w.isDestroyed()) { if (w.isMinimized()) w.restore(); w.show(); w.focus(); w.webContents.send('auto:open', key) } });
    n.show();
  }
  // Run now: the same si run the timer calls, in the background, so a run is a run however it started
  function startRun(name) {
    const [cmd, ...pre] = siArgv;
    try { const c = spawn(cmd, [...pre, 'run', name, '--now'], { detached: true, stdio: 'ignore', env: tenv() }); c.on('error', () => {}); c.unref(); return { ok: true } } catch (e) { return { error: e.message } }
  }
  const auto = Auto.create({ home: HOME, scheduler, notifier, startRun });

  ipcMain.handle('conn:list', () => conn.list());
  ipcMain.handle('conn:add', (_e, spec, agents) => conn.add(spec, agents));
  ipcMain.handle('conn:set', (_e, n, ag, on) => conn.set(n, ag, !!on));
  ipcMain.handle('conn:remove', (_e, n) => conn.remove(n));
  ipcMain.handle('conn:signin', (_e, n, ag) => conn.signIn(n, ag, ev => send('conn:signin', ev)));
  ipcMain.handle('conn:cancel', (_e, n, ag) => conn.cancel(n, ag));
  ipcMain.handle('conn:gemini', (_e, n) => conn.geminiSigned(n));
  // only web pages, in your browser: a sign-in page an agent printed, or your Claude account's connectors
  ipcMain.handle('conn:open', (_e, url) => { try { const u = new URL(url); if (u.protocol !== 'https:') return { error: 'Not a web page.' } } catch { return { error: 'Not a web page.' } } if (test) return { ok: true, test: true }; shell.openExternal(url); return { ok: true } });

  ipcMain.handle('auto:list', () => auto.list());
  ipcMain.handle('auto:save', (_e, o) => auto.save(o || {}));
  ipcMain.handle('auto:on', (_e, n, on) => auto.setOn(n, on));
  ipcMain.handle('auto:delete', (_e, n) => auto.del(n));
  ipcMain.handle('auto:run', (_e, n) => auto.runNow(n));
  ipcMain.handle('auto:done', (_e, n, slot) => auto.done(n, slot));

  // a run's log changes as si run writes to it, with SI open or not: tell the page
  let watcher = null, tick = null;
  const watch = async () => {
    try { await fsp.mkdir(auto.DIR, { recursive: true }); watcher = fs.watch(auto.DIR, () => { clearTimeout(tick); tick = setTimeout(() => send('auto:changed'), 250) }); watcher.on('error', () => {}) } catch {}
  };
  watch();
  return { conn, auto, close: () => watcher && watcher.close() };
};
