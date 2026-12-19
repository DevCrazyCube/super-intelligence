// SI main process: the window, the file system, git, tmux-backed terminals and agent transcripts.
const { app, BrowserWindow, ipcMain, shell, nativeTheme, dialog, Menu, screen, powerMonitor } = require('electron');
const net = require('net');
const path = require('path');
const fs = require('fs');
const fsp = fs.promises;
const os = require('os');
const { spawn, execFile } = require('child_process');
const { StringDecoder } = require('string_decoder');
// the phone app makes the window's calls through `si rpc`; it has to see every handler, so it's set up before any
const remote = require('./remote');
remote.capture(ipcMain);

const HOME = os.homedir();
const HUB = path.join(HOME, '.agents');
const STATE = path.join(HUB, 'si');
const TRASH = path.join(process.env.XDG_DATA_HOME || path.join(HOME, '.local', 'share'), 'Trash');
const PATHS = [path.join(HOME, '.local', 'bin'), path.join(HOME, 'bin'), '/usr/local/bin', '/usr/bin', '/bin'];
process.env.PATH = [...new Set([...(process.env.PATH || '').split(':').filter(Boolean), ...PATHS])].join(':');
app.setName('SI');

const err = e => ({ error: (e && (e.message || String(e))).replace(HOME, '~') });
// what agents open, for each session's Browser tab, and the views that show it (pages.js, browser.js)
const pages = require('./pages');
const { askOf, inputOf, holds, onScreen } = require('./input');
const web = require('./browser')({ win: () => win, test: !!process.env.SI_SHOT, zoom: () => shotZoom(), log: (...a) => console.log('console> web', ...a) });
const absOk = p => typeof p === 'string' && path.isAbsolute(p);
const run = (cmd, args, opts = {}) => new Promise(res => execFile(cmd, args, { timeout: 15000, maxBuffer: 32 << 20, ...opts }, (e, out, errOut) => res({ code: e ? (e.code ?? 1) : 0, out: String(out || ''), err: String(errOut || '') })));
const git = (cwd, ...a) => run('git', ['-C', cwd, ...a]);
const exists = p => fsp.access(p).then(() => true, () => false);
async function uniq(dir, name) {
  if (!(await exists(path.join(dir, name)))) return path.join(dir, name);
  const m = /^(.+?)(\.[^.]*)?$/.exec(name);
  for (let i = 2; ; i++) { const t = path.join(dir, `${m[1]} (${i})${m[2] || ''}`); if (!(await exists(t))) return t }
}

let win;
// a ping goes to the phone even with SI's window in front, when the computer has been idle two minutes or is locked
const phones = require('./phones')({ HOME, STATE, run, win: () => win, sictl: path.join(__dirname, 'sictl.py'), idle: () => powerMonitor.getSystemIdleState(120) });
ipcMain.handle('phone:get', () => phones.state());
ipcMain.handle('phone:set', (_e, o) => phones.set(o));
ipcMain.handle('phone:pair', () => phones.start());
ipcMain.handle('phone:stop', () => { phones.stop(); return { ok: true } });
ipcMain.handle('phone:remove', (_e, id) => phones.remove(id));
ipcMain.handle('phone:test', () => phones.ping('main', true));
ipcMain.handle('phone:topic', () => phones.topic());
ipcMain.on('phone:ping', (_e, id) => { phones.ping(id).catch(() => { }) });
app.on('before-quit', () => phones.quit());
// updates: GitHub's latest release, and installing it with pkexec pacman (app/update.js). Only the installed package
// updates itself; from source it's git pull. A test run asks only the stand-in at SI_UPDATE_API (without one, nothing),
// installs only through SI_PKEXEC, and writes down the restart instead of restarting
const SHOT = !!process.env.SI_SHOT;
const updates = require('./update')({
  version: app.getVersion(), installed: __dirname === '/usr/lib/si' || (SHOT && !!process.env.SI_UPDATE_INSTALLED),
  dir: app.getPath('userData'), cache: process.env.XDG_CACHE_HOME || path.join(HOME, '.cache'),
  api: SHOT ? process.env.SI_UPDATE_API || null : null, pkexec: SHOT ? process.env.SI_PKEXEC || null : '/usr/bin/pkexec',
  bsdtar: '/usr/bin/bsdtar', tar: '/usr/bin/tar', run,
  tell: s => { if (win && !win.isDestroyed()) win.webContents.send('update:state', s) },
  restart: () => {
    if (SHOT) { console.log('console> update: restart (a test run stays open)'); return }
    // the new SI starts once this one has gone; tmux keeps the sessions
    app.relaunch(); app.quit(); setTimeout(() => app.exit(0), 5000).unref();
  },
  log: (...a) => { if (SHOT) console.log('console> update:', ...a) },
});
if (!SHOT || process.env.SI_UPDATE_API) app.whenReady().then(() => updates.start(SHOT ? 1000 : 15000));
app.on('before-quit', () => updates.quit());
// a phone may read whether there's an update; checking, installing and the release page answer only the window
const deskOnly = f => async (e, ...a) => e && !e.remote && win && !win.isDestroyed() && e.sender === win.webContents ? f(...a) : { error: 'That can only be done on the computer itself.' };
ipcMain.handle('update:get', () => updates.state());
ipcMain.handle('update:check', deskOnly(() => updates.check('now')));
ipcMain.handle('update:install', deskOnly(() => updates.install()));
ipcMain.handle('update:open', deskOnly(async () => {
  const u = updates.page(); if (!u) return { error: 'There’s no newer SI.' };
  if (SHOT) { console.log('console> update: open', u); return { ok: true, test: true } }
  await shell.openExternal(u); return { ok: true };
}));
const shotZoom = () => process.env.SI_SHOT ? Math.max(1, +process.env.SI_SCALE || 1) : 1;
function createWindow() {
  win = new BrowserWindow({
    // SI_SIZE and SI_SCALE size the offscreen test window: offscreen pages always draw at 1x, so at scale 2 the window
    // is twice the size and the page is zoomed to 200%
    width: (+(process.env.SI_SIZE || '').split('x')[0] || 1440) * shotZoom(), height: (+(process.env.SI_SIZE || '').split('x')[1] || 920) * shotZoom(), minWidth: 380, minHeight: 480, title: 'SI', show: !process.env.SI_SHOT,
    // transparent, so the compositor's blur can show through when SI's glass is on; the page paints its own background otherwise
    transparent: true, backgroundColor: '#00000000', autoHideMenuBar: true,
    icon: path.join(__dirname, 'si.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: true, offscreen: !!process.env.SI_SHOT },
  });
  remote.tap(win.webContents);
  win.loadFile(path.join(__dirname, 'ui', 'index.html'));
  // while SI is out on the desktop, closing the window only hides it; SI brings it back when you click it
  win.on('close', e => { if (buddy && !quitting) { e.preventDefault(); win.hide() } });
  win.on('closed', () => { win = null });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' } });
  // the window only ever shows SI's own page: a link to anything else, a local file included, doesn't open in it
  // (the page has window.si); a web address opens in your browser
  const own = path.join(__dirname, 'ui') + path.sep;
  win.webContents.on('will-navigate', (e, url) => { let f = ''; try { f = url.startsWith('file://') ? require('url').fileURLToPath(url) : '' } catch { } if (!f || !path.normalize(f).startsWith(own)) { e.preventDefault(); if (/^https?:/.test(url)) shell.openExternal(url) } });
  if (process.env.SI_SHOT) {
    // test hook: SI_SHOT=out.png [SI_TEST=script.js] electron . -> renders offscreen, runs the script, saves the last frame, quits
    // with SI_SHOT_DIR the script can also log "si:shot <name>" to save what's on screen, and "si:rec <name> [x y w h]" …
    // "si:rec" to save every frame in between, cut to that part of the page, with the time of each (the README's
    // pictures and recordings are made this way)
    let frame = null, rec = null, recN = 0, recBox = null, recT = [], paints = 0, dbg = false; const SD = process.env.SI_SHOT_DIR;
    // "si:perf <label>" prints how many frames the page has drawn and the renderer's main-thread time so far, for
    // measuring what SI costs while nothing happens
    const perf = async label => {
      const wc = win.webContents;
      try {
        if (!dbg) { wc.debugger.attach('1.3'); await wc.debugger.sendCommand('Performance.enable'); dbg = true }
        const m = Object.fromEntries((await wc.debugger.sendCommand('Performance.getMetrics')).metrics.map(x => [x.name, x.value]));
        console.log('console> perf', JSON.stringify({ label, t: Date.now(), paints, task: m.TaskDuration, script: m.ScriptDuration, style: m.RecalcStyleDuration, layout: m.LayoutDuration, styleN: m.RecalcStyleCount, layoutN: m.LayoutCount }));
      } catch (e) { console.log('console> perf failed', e.message) }
    };
    // a new window is clamped to the screen; resizing it afterwards isn't, so the pictures can be bigger than the display
    { const [w, h] = (process.env.SI_SIZE || '1440x920').split('x').map(Number); win.setContentSize(w * shotZoom(), h * shotZoom()) }
    win.webContents.on('paint', (_e, _d, img) => {
      frame = img; paints++; if (!rec) return;
      // raw pixels: encoding a PNG here would hold up the page and drop frames; finish.py encodes them afterwards.
      // A Browser tab's page is drawn by a view of its own, laid over the window's frame here
      const im0 = web.shown() ? web.over(img) : img, im = recBox ? im0.crop(recBox) : im0, sz = im.getSize();
      if (!recN) fs.writeFileSync(path.join(SD, rec, 'size.txt'), `${sz.width} ${sz.height}`);
      fs.writeFileSync(path.join(SD, rec, String(++recN).padStart(4, '0') + '.bgra'), im.toBitmap()); recT.push(Date.now());
    });
    win.webContents.setFrameRate(+process.env.SI_FPS || 15);
    if (shotZoom() > 1) win.webContents.on('did-finish-load', () => win.webContents.setZoomFactor(shotZoom()));
    win.webContents.on('console-message', e => {
      const m = String(e.message || '');
      if (m.startsWith('si:perf ')) { perf(m.slice(8).trim()); return }
      if (m === 'si:prof start') { const d = win.webContents.debugger; (async () => { if (!dbg) { d.attach('1.3'); await d.sendCommand('Performance.enable'); dbg = true } await d.sendCommand('Profiler.enable'); await d.sendCommand('Profiler.setSamplingInterval', { interval: 500 }); await d.sendCommand('Profiler.start') })().catch(e => console.log('console> prof failed', e.message)); return }
      if (m === 'si:prof stop') {
        // where the page's own thread spent its time, by function, heaviest first
        win.webContents.debugger.sendCommand('Profiler.stop').then(({ profile: p }) => {
          const self = {}, dt = {}; p.samples.forEach((id, i) => { dt[id] = (dt[id] || 0) + (p.timeDeltas[i] || 0) });
          for (const n of p.nodes) { const f = n.callFrame, k = `${f.functionName || '(anon)'} ${(f.url || '').split('/').slice(-2).join('/')}:${f.lineNumber + 1}`; self[k] = (self[k] || 0) + (dt[n.id] || 0) }
          const tot = Object.values(self).reduce((a, b) => a + b, 0);
          console.log('console> prof', JSON.stringify(Object.entries(self).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, v]) => [k, +(100 * v / tot).toFixed(1)])));
        }).catch(e => console.log('console> prof failed', e.message));
        return;
      }
      if (SD && m.startsWith('si:shot ')) { if (frame) fs.writeFileSync(path.join(SD, m.slice(8).trim() + '.png'), web.over(frame).toPNG()); return }
      if (SD && m.startsWith('si:rec')) {
        if (rec) fs.writeFileSync(path.join(SD, rec, 'times.txt'), recT.join('\n'));
        const [n, ...b] = m.slice(6).trim().split(/\s+/).filter(Boolean), k = shotZoom();
        rec = n || null; recN = 0; recT = []; recBox = b.length === 4 ? { x: Math.round(b[0] * k), y: Math.round(b[1] * k), width: Math.round(b[2] * k), height: Math.round(b[3] * k) } : null;
        if (rec) { fs.mkdirSync(path.join(SD, rec), { recursive: true }); if (recBox) fs.writeFileSync(path.join(SD, rec, 'crop.txt'), `${recBox.x} ${recBox.y} ${recBox.width} ${recBox.height}`) }
        return;
      }
      if (e.level === 'error' || e.level === 'warning') console.log('console>', m);
    });
    win.webContents.on('preload-error', (_e, p, er) => console.log('console> preload', p, er && er.message));
    win.webContents.once('did-finish-load', async () => {
      await new Promise(r => setTimeout(r, 1500));
      if (process.env.SI_TEST) {
        const out = await win.webContents.executeJavaScript(fs.readFileSync(process.env.SI_TEST, 'utf8')).catch(e => 'ERROR ' + e.message);
        console.log('SI_TEST>', typeof out === 'string' ? out : JSON.stringify(out));
      }
      await new Promise(r => setTimeout(r, 600));
      if (frame) fs.writeFileSync(process.env.SI_SHOT, web.over(frame).toPNG());
      for (const p of ptys.values()) p.child.kill();
      app.exit(0);
    });
  }
}
// one SI at a time: a second launch brings the running window forward instead of fighting over sessions and the control socket
if (!process.env.SI_SHOT && !app.requestSingleInstanceLock()) app.exit(0);
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus() } });
app.whenReady().then(createWindow);
// no window or page of SI's may embed a <webview>
app.on('web-contents-created', (_e, wc) => wc.on('will-attach-webview', e => e.preventDefault()));
let quitting = false;
app.on('before-quit', () => { quitting = true });
app.on('window-all-closed', () => app.quit());

ipcMain.on('si:info', e => { e.returnValue = { home: HOME, version: app.getVersion(), host: (process.env.SI_SHOT && process.env.SI_SHOT_HOST) || os.hostname() } });

/* files */
ipcMain.handle('fs:list', async (_e, dir) => {
  if (!absOk(dir)) return err('Not a folder path');
  try {
    const ents = (await fsp.readdir(dir, { withFileTypes: true })).slice(0, 5000);
    const entries = await Promise.all(ents.map(async d => {
      const p = path.join(dir, d.name);
      try {
        const s = await fsp.stat(p);
        const isDir = s.isDirectory();
        let count, gitRepo;
        if (isDir) {
          try { const k = await fsp.readdir(p); count = k.length; gitRepo = k.includes('.git') } catch { count = 0 }
        }
        return { name: d.name, dir: isDir, size: isDir ? undefined : s.size, mtime: Math.floor(s.mtimeMs / 1000), count, git: gitRepo || undefined };
      } catch { return { name: d.name, dir: false, size: 0, mtime: 0 } }
    }));
    return { entries };
  } catch (e) { return err(e) }
});
ipcMain.handle('fs:readText', async (_e, p, max = 65536) => {
  if (!absOk(p)) return err('Not a file path');
  try {
    const fh = await fsp.open(p, 'r');
    const buf = Buffer.alloc(Math.min(max, 4 << 20));
    const { bytesRead } = await fh.read(buf, 0, buf.length, 0);
    await fh.close();
    const b = buf.subarray(0, bytesRead);
    if (b.includes(0)) return { error: 'This looks like a binary file.' };
    return { text: b.toString('utf8') };
  } catch (e) { return err(e) }
});
// an image's bytes, for a page that can't load the computer's files by their address (SI on the phone)
const IMGX = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' };
ipcMain.handle('fs:image', async (_e, p) => {
  const type = absOk(p) && IMGX[path.extname(p).slice(1).toLowerCase()]; if (!type) return err('Not an image path');
  try { const st = await fsp.stat(p); if (!st.isFile() || st.size > 20 * 1024 * 1024) return err('Too big to show'); return { bytes: new Uint8Array(await fsp.readFile(p)), type } } catch (e) { return err(e) }
});
ipcMain.handle('fs:writeText', async (_e, p, text) => {
  if (!absOk(p) || typeof text !== 'string') return err('Not a file path');
  try { await fsp.mkdir(path.dirname(p), { recursive: true }); await fsp.writeFile(p, text); return { ok: true } } catch (e) { return err(e) }
});
ipcMain.handle('fs:move', async (_e, paths, dest, copy) => {
  if (!Array.isArray(paths) || !paths.every(absOk) || !absOk(dest)) return err('Bad paths');
  const done = [];
  try {
    for (const src of paths) {
      const rel = path.relative(src, dest);
      if (!rel || (!rel.startsWith('..') && !path.isAbsolute(rel))) throw new Error(`Can't put “${path.basename(src)}” inside itself.`);
      if (!copy && path.dirname(src) === dest) continue;
      const to = await uniq(dest, path.basename(src));
      if (copy) await fsp.cp(src, to, { recursive: true, errorOnExist: true, force: false, preserveTimestamps: true });
      else {
        try { await fsp.rename(src, to) }
        catch (e) { if (e.code !== 'EXDEV') throw e; await fsp.cp(src, to, { recursive: true, preserveTimestamps: true }); await fsp.rm(src, { recursive: true }) }
      }
      done.push({ from: src, to });
    }
    return { done };
  } catch (e) { return { ...err(e), done } }
});
ipcMain.handle('fs:rename', async (_e, p, name) => {
  if (!absOk(p) || typeof name !== 'string' || !name || /[/\0]/.test(name) || name === '.' || name === '..') return err('That name isn’t allowed.');
  const to = path.join(path.dirname(p), name);
  if (await exists(to)) return { error: `There’s already an item named “${name}” here.` };
  try { await fsp.rename(p, to); return { path: to } } catch (e) { return err(e) }
});
ipcMain.handle('fs:create', async (_e, p, dir) => {
  if (!absOk(p)) return err('Bad path');
  try { if (dir) await fsp.mkdir(p); else await fsp.writeFile(p, '', { flag: 'wx' }); return { ok: true } } catch (e) { return err(e) }
});
ipcMain.handle('fs:trash', async (_e, paths) => {
  if (!Array.isArray(paths) || !paths.every(absOk)) return err('Bad paths');
  try { for (const p of paths) await shell.trashItem(p); return { ok: true } } catch (e) { return err(e) }
});
ipcMain.handle('fs:open', async (_e, p) => { if (!absOk(p)) return err('Bad path'); const r = await shell.openPath(p); return r ? { error: r } : { ok: true } });

/* the freedesktop trash, so items SI trashes show up in Dolphin too and the other way round */
async function trashInfo(name) {
  try {
    const t = await fsp.readFile(path.join(TRASH, 'info', name + '.trashinfo'), 'utf8');
    const m = /^Path=(.*)$/m.exec(t), d = /^DeletionDate=(.*)$/m.exec(t);
    return { orig: m ? decodeURIComponent(m[1]) : null, date: d ? Date.parse(d[1]) / 1000 : 0 };
  } catch { return { orig: null, date: 0 } }
}
ipcMain.handle('trash:list', async () => {
  try {
    const names = await fsp.readdir(path.join(TRASH, 'files')).catch(() => []);
    const items = await Promise.all(names.map(async name => {
      const p = path.join(TRASH, 'files', name);
      const s = await fsp.lstat(p).catch(() => null);
      const i = await trashInfo(name);
      const orig = i.orig && !path.isAbsolute(i.orig) ? path.join(path.dirname(TRASH), i.orig) : i.orig;
      let count; if (s && s.isDirectory()) count = (await fsp.readdir(p).catch(() => [])).length;
      return { id: name, name: orig ? path.basename(orig) : name, path: p, orig: orig ? orig.replace(HOME, '~') : '', dir: !!(s && s.isDirectory()), size: s && !s.isDirectory() ? s.size : undefined, mtime: i.date || (s ? Math.floor(s.mtimeMs / 1000) : 0), count };
    }));
    return { items: items.sort((a, b) => b.mtime - a.mtime) };
  } catch (e) { return err(e) }
});
ipcMain.handle('trash:restore', async (_e, ids) => {
  try {
    for (const id of ids) {
      if (typeof id !== 'string' || id.includes('/')) continue;
      const i = await trashInfo(id);
      if (!i.orig) throw new Error(`SI doesn't know where “${id}” came from.`);
      const orig = path.isAbsolute(i.orig) ? i.orig : path.join(path.dirname(TRASH), i.orig);
      await fsp.mkdir(path.dirname(orig), { recursive: true });
      await fsp.rename(path.join(TRASH, 'files', id), await uniq(path.dirname(orig), path.basename(orig)));
      await fsp.rm(path.join(TRASH, 'info', id + '.trashinfo'), { force: true });
    }
    return { ok: true };
  } catch (e) { return err(e) }
});
ipcMain.handle('trash:empty', async () => {
  try {
    for (const sub of ['files', 'info']) {
      const d = path.join(TRASH, sub);
      for (const n of await fsp.readdir(d).catch(() => [])) await fsp.rm(path.join(d, n), { recursive: true, force: true });
    }
    return { ok: true };
  } catch (e) { return err(e) }
});

/* projects and git */
function stackOf(names, sub) {
  const has = (...a) => a.some(x => names.includes(x)), ext = e => names.some(x => x.endsWith(e));
  if (has('next.config.js', 'next.config.mjs', 'next.config.ts')) return 'Next.js';
  if (has('ProjectSettings')) return 'Unity';
  if (has('bukkit.yml', 'server.properties')) return 'Minecraft server';
  if (has('Cargo.toml')) return 'Rust'; if (has('go.mod')) return 'Go'; if (ext('.csproj')) return 'C#';
  if (has('Gemfile')) return 'Ruby on Rails'; if (has('vite.config.ts', 'vite.config.js')) return 'Vite';
  if (has('pyproject.toml', 'requirements.txt', 'setup.py')) return 'Python'; if (has('package.json')) return 'Node';
  if (has('PKGBUILD')) return 'Arch package'; if (ext('.sh')) return 'Shell scripts';
  return sub || '';
}
async function gitInfo(dir) {
  const [b, s, c] = await Promise.all([git(dir, 'branch', '--show-current'), git(dir, 'status', '--porcelain'), git(dir, 'log', '-1', '--format=%ct')]);
  return { branch: b.out.trim() || 'detached', dirty: s.out.split('\n').filter(l => l.trim()).length, commit: parseInt(c.out) || 0 };
}
ipcMain.handle('projects', async () => {
  const dirs = (await fsp.readdir(HOME, { withFileTypes: true })).filter(d => d.isDirectory() && !d.name.startsWith('.'));
  const out = [];
  let i = 0;
  const work = async () => {
    while (i < dirs.length) {
      const d = dirs[i++], p = path.join(HOME, d.name);
      let names; try { names = await fsp.readdir(p) } catch { continue }
      const isGit = names.includes('.git');
      const agents = names.includes('AGENTS.md') ? 'AGENTS.md' : names.includes('CLAUDE.md') ? 'CLAUDE.md' : null;
      if (!isGit && !agents) continue;
      let sub = '';
      const kids = names.filter(n => !n.startsWith('.'));
      if (kids.length === 1) { try { sub = stackOf(await fsp.readdir(path.join(p, kids[0]))) } catch { } }
      out.push({ name: d.name, stack: stackOf(names, sub), agents, ...(isGit ? await gitInfo(p) : {}) });
    }
  };
  await Promise.all(Array.from({ length: 8 }, work));
  return { projects: out };
});
ipcMain.handle('git:diff', async (_e, cwd) => {
  if (!absOk(cwd)) return err('Bad path');
  const top = await git(cwd, 'rev-parse', '--show-toplevel');
  if (top.code) return { files: [] };
  const [num, untracked] = await Promise.all([git(cwd, 'diff', '--numstat', 'HEAD'), git(cwd, 'ls-files', '--others', '--exclude-standard')]);
  const files = [];
  for (const l of num.out.split('\n').filter(Boolean).slice(0, 60)) {
    const [a, d, ...p] = l.split('\t'); const f = p.join('\t');
    const diff = await git(cwd, 'diff', 'HEAD', '--', f);
    const lines = diff.out.split('\n').filter(x => !/^(diff --git|index |--- |\+\+\+ )/.test(x));
    files.push({ path: f, add: +a || 0, del: +d || 0, diff: lines.length > 400 ? lines.slice(0, 400).join('\n') + `\n@@ ${lines.length - 400} more lines @@` : lines.join('\n') });
  }
  for (const f of untracked.out.split('\n').filter(Boolean).slice(0, 30)) {
    const t = await fsp.readFile(path.join(cwd, f), 'utf8').catch(() => '');
    const lines = t.replace(/\n$/, '').split('\n');
    files.push({ path: f, add: t ? lines.length : 0, del: 0, isNew: true, diff: t.includes('\0') ? null : lines.slice(0, 200).map(x => '+' + x).join('\n') + (lines.length > 200 ? `\n@@ ${lines.length - 200} more lines @@` : '') });
  }
  return { files };
});
ipcMain.handle('git:worktree', async (_e, repo, branch, dir) => {
  if (!absOk(repo) || !absOk(dir) || !/^[\w./-]+$/.test(branch)) return err('That branch name isn’t allowed.');
  await fsp.mkdir(path.dirname(dir), { recursive: true });
  let r = await git(repo, 'worktree', 'add', '-b', branch, dir);
  if (r.code && /already exists/.test(r.err)) r = await git(repo, 'worktree', 'add', dir, branch);
  return r.code ? { error: r.err.trim().split('\n').pop() } : { path: dir };
});

/* agents, skills and the hub */
async function which(cmd) { for (const d of process.env.PATH.split(':')) { if (await exists(path.join(d, cmd))) return true } return false }
ipcMain.handle('which', async () => ({ claude: await which('claude'), codex: await which('codex'), gemini: await which('gemini'), tmux: await which('tmux') }));
const TOOLS = { claude: path.join(HOME, '.claude', 'skills'), codex: path.join(HOME, '.codex', 'skills') };
async function linkState(dir, name) {
  try { const s = await fsp.lstat(path.join(dir, name)); return s.isSymbolicLink() ? 'link' : 'copy' } catch { return null }
}
// a skill an update brought (app/setup.js offers it once, as SI starts) shows in the list from the first look at it
let setupReady = Promise.resolve();
ipcMain.handle('skills', async () => {
  await setupReady;
  const root = path.join(HUB, 'skills');
  const names = (await fsp.readdir(root, { withFileTypes: true }).catch(() => [])).filter(d => d.isDirectory() || d.isSymbolicLink()).map(d => d.name);
  const skills = await Promise.all(names.map(async name => {
    const t = await fsp.readFile(path.join(root, name, 'SKILL.md'), 'utf8').catch(() => '');
    const fm = /^---\n([\s\S]*?)\n---/.exec(t);
    let desc = '';
    if (fm) {
      const m = /^description:\s*(>-?|\|-?)?\s*(.*)$/m.exec(fm[1]);
      if (m) {
        if (m[1]) { const after = fm[1].slice(fm[1].indexOf(m[0]) + m[0].length).split('\n'); desc = after.filter(l => /^\s+\S/.test(l)).map(l => l.trim()).join(' ') }
        else desc = m[2].replace(/^["']|["']$/g, '');
      }
    }
    return { name, desc: desc.slice(0, 160), tokens: Math.ceil(desc.length / 4), claude: await linkState(TOOLS.claude, name), codex: await linkState(TOOLS.codex, name) };
  }));
  return { skills: skills.sort((a, b) => a.name.localeCompare(b.name)) };
});
ipcMain.handle('skills:link', async (_e, tool) => {
  const dir = TOOLS[tool]; if (!dir) return err('Unknown tool');
  try {
    await fsp.mkdir(dir, { recursive: true });
    let linked = 0;
    for (const name of await fsp.readdir(path.join(HUB, 'skills'))) {
      if (await linkState(dir, name)) continue;
      await fsp.symlink(path.join(HUB, 'skills', name), path.join(dir, name)); linked++;
    }
    return { linked };
  } catch (e) { return err(e) }
});
ipcMain.handle('skills:toggle', async (_e, name, tool, on) => {
  const dir = TOOLS[tool]; if (!dir || /[/\0]/.test(name)) return err('Unknown skill');
  const p = path.join(dir, name), state = await linkState(dir, name);
  try {
    if (on && !state) { await fsp.mkdir(dir, { recursive: true }); await fsp.symlink(path.join(HUB, 'skills', name), p) }
    else if (!on && state === 'link') await fsp.unlink(p);
    else if (!on && state === 'copy') return { error: `${name} is a separate copy in ${dir.replace(HOME, '~')}. Remove it there to manage it from SI.` };
    return { ok: true };
  } catch (e) { return err(e) }
});
// with a phone looking in, the window and the phone each save the sessions they know. A save keeps any session its
// saver hadn't heard of yet, so two saves crossing each other don't lose one, and tells the others what it removed
const knew = new Map(), who = e => (e && e.remote) || 'w';
const knows = (e, ids) => knew.set(who(e), new Set([...(knew.get(who(e)) || []), ...ids]));
ipcMain.handle('sessions:load', async e => { try { const sessions = JSON.parse(await fsp.readFile(path.join(STATE, 'sessions.json'), 'utf8')); knows(e, sessions.map(o => o && o.id)); return { sessions } } catch { return { sessions: [] } } });
ipcMain.handle('sessions:save', async (_e, list) => { try {
  await fsp.mkdir(STATE, { recursive: true }); let removed = [];
  if (remote.seen() && Array.isArray(list)) {
    let old = []; try { old = JSON.parse(await fsp.readFile(path.join(STATE, 'sessions.json'), 'utf8')) } catch { }
    const k = knew.get(who(_e)) || new Set(), ids = new Set(list.map(o => o && o.id));
    removed = old.filter(o => o && !ids.has(o.id) && k.has(o.id)).map(o => o.id);
    list = [...list, ...old.filter(o => o && !ids.has(o.id) && !k.has(o.id))];
  }
  if (Array.isArray(list)) knows(_e, list.map(o => o && o.id));
  await fsp.writeFile(path.join(STATE, 'sessions.json'), JSON.stringify(list, null, 2)); sessionsChanged(who(_e), removed); return { ok: true } } catch (e) { return err(e) } });
// the window and each phone keep their own list of sessions; a save by one tells the others, which take in what's new
function sessionsChanged(from, removed) {
  if (!remote.count()) return;
  if (from !== 'w' && win && !win.isDestroyed()) win.webContents.send('sessions:changed', { removed });
  remote.broadcast('sessions:changed', [{ removed }], from);
}
ipcMain.handle('tmux:list', async () => { const r = await run('tmux', ['list-sessions', '-F', '#{session_name}']); return { names: r.code ? [] : r.out.split('\n').filter(Boolean) } });

/* SI's memory: what SI has learned about how you work (you.md) and about each project (projects/<name>.md). A note
   is one line, "- <fact> (<date>, <where it was learned>)"; anything else in a file is left as it is. sictl.py writes
   the same files from a terminal, so SI watches the folder and the Memory page follows along. */
const MEM = path.join(STATE, 'memory');
const MEMN = /^[A-Za-z0-9_][\w.-]{0,63}$/;
const NOTE = /^- (.*?)(?:\s+\((\d{4}-\d{2}-\d{2})(?:,\s*([^()]*))?\))?\s*$/;
const memFile = p => p ? path.join(MEM, 'projects', p + '.md') : path.join(MEM, 'you.md');
const memHead = p => p ? `# ${p}\n\nFacts, decisions and gotchas SI has learned in ${p}. One note per line; change or delete any.\n\n` : '# You\n\nHow you work, as SI has learned it. One note per line; change or delete any.\n\n';
const AGMD = path.join(HUB, 'AGENTS.md');
const SHARE = /<!-- si:memory\b/;
const SHARE_LINE = "- Before you work in a project, read SI's notes on it in `~/.agents/si/memory/projects/<project>.md`, and on how the user works in `~/.agents/si/memory/you.md`. If a note disagrees with the code, trust the code. <!-- si:memory: SI's Memory page adds this line; switch it off there -->";
async function memRead(p) {
  const t = await fsp.readFile(memFile(p), 'utf8').catch(() => null);
  const lines = t == null ? null : t.split('\n'), notes = [];
  (lines || []).forEach((l, i) => { const m = NOTE.exec(l); if (m && m[1].trim()) notes.push({ i, raw: l, x: m[1].trim(), date: m[2] || '', src: (m[3] || '').trim() }) });
  return { lines, notes };
}
async function memWrite(p, text) {
  const f = memFile(p), tmp = path.join(path.dirname(f), `.${path.basename(f)}.${process.pid}.${Date.now()}`);
  await fsp.mkdir(path.dirname(f), { recursive: true });
  await fsp.writeFile(tmp, text); await fsp.rename(tmp, f);
}
const memScope = p => p == null || p === '' ? null : MEMN.test(p) ? p : undefined;
const memText = x => typeof x === 'string' ? x.replace(/\s+/g, ' ').replace(/^[-*]\s+/, '').trim() : '';
ipcMain.handle('memory', async () => {
  memWatch();
  const names = (await fsp.readdir(path.join(MEM, 'projects')).catch(() => [])).filter(n => n.endsWith('.md') && MEMN.test(n.slice(0, -3))).map(n => n.slice(0, -3)).sort((a, b) => a.localeCompare(b));
  const strip = r => r.notes.map(({ raw, x, date, src }) => ({ raw, x, date, src }));
  const projects = (await Promise.all(names.map(async n => ({ n, notes: strip(await memRead(n)) })))).filter(p => p.notes.length);
  const ag = await fsp.readFile(AGMD, 'utf8').catch(() => '');
  return { you: strip(await memRead(null)), projects, share: ag.split('\n').some(l => SHARE.test(l)), dir: MEM.replace(HOME, '~') };
});
// a note is named by its place among the notes and its text, so a file that changed meanwhile is never edited blind
async function memAt(p, k, raw) {
  const r = await memRead(p), n = r.notes[k];
  if (!n || n.raw !== raw) throw new Error('That note changed meanwhile. Look again.');
  return { ...r, n };
}
ipcMain.handle('memory:add', async (_e, p, x) => {
  try {
    p = memScope(p); x = memText(x); if (p === undefined || !x) return err('Bad note');
    const r = await memRead(p);
    if (r.notes.some(n => n.x === x)) return { ok: true, dup: true };
    let t = r.lines ? r.lines.join('\n') : memHead(p); if (t && !t.endsWith('\n')) t += '\n';
    const d = new Date(), day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    await memWrite(p, `${t}- ${x} (${day}, added by you)\n`); return { ok: true };
  } catch (e) { return err(e) }
});
ipcMain.handle('memory:edit', async (_e, p, k, raw, x) => {
  try {
    p = memScope(p); x = memText(x); if (p === undefined || !x) return err('Bad note');
    const r = await memAt(p, k, raw), n = r.n;
    r.lines[n.i] = `- ${x}${n.date ? ` (${n.date}${n.src ? ', ' + n.src : ''})` : ''}`;
    await memWrite(p, r.lines.join('\n')); return { ok: true };
  } catch (e) { return err(e) }
});
ipcMain.handle('memory:remove', async (_e, p, k, raw) => {
  try {
    p = memScope(p); if (p === undefined) return err('Bad note');
    const r = await memAt(p, k, raw), L = r.lines, i = r.n.i;
    let n = 1; while (i + n < L.length && /^[ \t]+\S/.test(L[i + n])) n++;
    const gone = L.splice(i, n), t = L.join('\n');
    // a project's last note gone, and nothing of yours left in its file: the file goes too
    if (p && t.trim() === memHead(p).trim()) await fsp.unlink(memFile(p)); else await memWrite(p, t);
    return { ok: true, undo: { i, lines: gone } };
  } catch (e) { return err(e) }
});
// Undo after a delete: the note goes back as it was, where it was
ipcMain.handle('memory:restore', async (_e, p, k, raw, u) => {
  try {
    p = memScope(p); if (p === undefined || typeof raw !== 'string' || !NOTE.test(raw) || /\n/.test(raw)) return err('Bad note');
    const r = await memRead(p);
    if (r.notes.some(n => n.raw === raw)) return { ok: true };
    // the lines that went (the note, and any lines of yours under it), back at the line they left from
    const back = u && Array.isArray(u.lines) && u.lines[0] === raw && u.lines.every(l => typeof l === 'string' && !/\n/.test(l)) ? u.lines : [raw];
    const L = r.lines || memHead(p).split('\n'), end = L.length - (L[L.length - 1] === '' ? 1 : 0);
    const at = r.lines && u && Number.isInteger(u.i) && u.i >= 0 && u.i <= end ? u.i : r.notes[k] ? r.notes[k].i : r.notes.length ? r.notes[r.notes.length - 1].i + 1 : end;
    L.splice(at, 0, ...back); await memWrite(p, L.join('\n').replace(/\n*$/, '\n')); return { ok: true };
  } catch (e) { return err(e) }
});
// Share with every agent: one marked line in ~/.agents/AGENTS.md, added or taken out; the rest of the file is untouched
ipcMain.handle('memory:share', async (_e, on) => {
  try {
    const t = await fsp.readFile(AGMD, 'utf8').catch(() => null), L = t == null ? [] : t.split('\n'), had = L.some(l => SHARE.test(l));
    if (!!on === had) return { ok: true };
    let out;
    if (on) { out = t == null || !t.trim() ? SHARE_LINE + '\n' : t.replace(/\n*$/, '\n\n') + SHARE_LINE + '\n' }
    else {
      out = L.filter(l => !SHARE.test(l)).join('\n').replace(/\n*$/, '\n');
      // the line was all there was: the file goes, as it was before the switch was turned on
      if (!out.trim()) { await fsp.unlink(AGMD); return { ok: true } }
    }
    await fsp.mkdir(HUB, { recursive: true }); await fsp.writeFile(AGMD, out); return { ok: true };
  } catch (e) { return err(e) }
});
// the folder and its projects folder, watched with inotify (nothing runs while nothing changes); a change tells the window
let memW = [], memT = null;
function memWatch() {
  if (memW.length === 2 || !win || win.isDestroyed()) return;
  for (const w of memW) w.close(); memW = [];
  try { fs.mkdirSync(path.join(MEM, 'projects'), { recursive: true }) } catch { return }
  const tell = () => { clearTimeout(memT); memT = setTimeout(() => { if (win && !win.isDestroyed()) win.webContents.send('memory:changed') }, 120) };
  for (const d of [MEM, path.join(MEM, 'projects')]) {
    try { const w = fs.watch(d, tell); w.on('error', () => { w.close(); memW = memW.filter(x => x !== w) }); memW.push(w) } catch {}
  }
}

/* transcripts: what Claude Code and Codex write to disk, turned into chat messages */
const short = v => typeof v === 'string' ? v : v == null ? '' : JSON.stringify(v);
function toolLine(name, input = {}) {
  const k = { Bash: 'Ran', Read: 'Read', Edit: 'Edit', MultiEdit: 'Edit', Write: 'Create', Grep: 'Search', Glob: 'Search', WebFetch: 'Fetch', WebSearch: 'Search', shell: 'Ran', exec_command: 'Ran', apply_patch: 'Edit', local_shell: 'Ran' }[name] || name;
  let x = input.command || input.cmd || input.file_path || input.path || input.pattern || input.url || input.query || input.description || '';
  if (Array.isArray(x)) x = x.join(' ');
  x = short(x).replace(HOME, '~');
  if (k === 'Ran') { const m = memCmd(x); if (m) return m }
  return { r: 't', k, x: x.length > 160 ? x.slice(0, 157) + '…' : x, d: '', o: '' };
}
// SI's own memory commands read as what they do: Remembered, Recalled, Forgot, rather than Ran 1 command
function shWords(s) {
  const out = []; let cur = '', q = null, any = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (q === "'") { if (ch === "'") q = null; else cur += ch; continue }
    if (q === '"') { if (ch === '"') q = null; else if (ch === '\\' && '"\\$`'.includes(s[i + 1])) cur += s[++i]; else if (ch === '$' && /[({]/.test(s[i + 1] || '')) return null; else cur += ch; continue }
    if (ch === "'" || ch === '"') { q = ch; any = true; continue }
    if (ch === '\\' && i + 1 < s.length) { cur += s[++i]; any = true; continue }
    if (/\s/.test(ch)) { if (cur || any) out.push(cur); cur = ''; any = false; continue }
    if (/[|;&<>()`$]/.test(ch)) return null; // more than one plain command
    cur += ch;
  }
  if (q) return null;
  if (cur || any) out.push(cur);
  return out;
}
function memCmd(cmd) {
  const w = shWords(cmd.trim().replace(/^(?:ba|z)?sh\s+-l?c\s+/, ''));
  if (!w || !w.length) return null;
  let i = 0;
  if (/^python3?$/.test(w[0])) { i = 1; while (/^-[A-Za-z]+$/.test(w[i] || '')) i++; if (!/(^|\/)sictl\.py$/.test(w[i] || '')) return null }
  else if (path.basename(w[0]) !== 'si') return null;
  const verb = w[i + 1]; if (!['remember', 'recall', 'forget'].includes(verb)) return null;
  let p = '', words = [];
  for (let j = i + 2; j < w.length; j++) {
    if ((w[j] === '--project' || w[j] === '-p') && j + 1 < w.length) p = path.basename(w[++j].replace(/\/+$/, ''));
    else if (w[j] === '--from' && j + 1 < w.length) j++;
    else if (w[j] !== '--json') words.push(w[j]);
  }
  const about = p ? `about ${p}` : 'about you', line = { r: 't', k: '', x: '', d: '', o: '', mem: verb, cmd };
  if (verb === 'remember') Object.assign(line, { k: 'Remembered', x: words.join(' ').replace(/\s+/g, ' ').trim(), d: about });
  else if (verb === 'forget') Object.assign(line, { k: 'Forgot', x: words.join(' '), d: about });
  else Object.assign(line, { k: 'Recalled', x: [p, ...words].filter(Boolean).join(' ') || 'all notes' });
  return line;
}
// what the command printed fills the line in: how many notes came back. A command that failed reads as the command
function memDone(line, text, bad) {
  const t = String(text || '');
  if (bad) { Object.assign(line, { k: 'Ran', x: line.cmd.length > 160 ? line.cmd.slice(0, 157) + '…' : line.cmd, d: '', mem: '' }); return line }
  if (line.mem === 'recall') {
    const n = t.split('\n').filter(l => /^\d+\. \S/.test(l)).map(l => l.replace(/^\d+\.\s+/, ''));
    line.d = n.length ? `${n.length} note${n.length > 1 ? 's' : ''}` : 'no notes'; line.o = n.slice(0, 12).join('\n') + (n.length > 12 ? `\n${n.length - 12} more` : '');
  } else if (line.mem === 'remember' && /^Already remembered/m.test(t)) line.d += ', already kept';
  return line;
}
const resText = c => typeof c === 'string' ? c : Array.isArray(c) ? c.map(b => b && b.type === 'text' ? b.text : '').join('\n') : '';
async function newest(dir, since, filter) {
  const names = (await fsp.readdir(dir).catch(() => [])).filter(n => n.endsWith('.jsonl'));
  const st = await Promise.all(names.map(async n => ({ n, s: await fsp.stat(path.join(dir, n)).catch(() => null) })));
  const c = st.filter(x => x.s && x.s.mtimeMs >= since).sort((a, b) => b.s.mtimeMs - a.s.mtimeMs);
  for (const x of c) { const p = path.join(dir, x.n); if (!filter || await filter(p)) return p }
  return null;
}
/* transcripts, read incrementally: each file's parsed messages are kept with the byte offset read so far, so a poll
   only reads what was appended. A long Claude transcript is hundreds of MB, mostly images SI never shows. */
const TX = new Map(), RES = new Map();
// each line also tells pages.js what the agent opened: a page shows in the chat as a row with View
function txParse(agent, o, msgs, c = {}) { txLine(agent, o, msgs, c); pages.see(agent, o, c.web || (c.web = pages.ctx()), m => msgs.push(m)) }
function txLine(agent, o, msgs, c) {
  // a memory command's line waits for what it printed (a few ms later), so it can say how many notes came back
  const pend = c.pend || (c.pend = new Map());
  const flush = () => { for (const l of pend.values()) msgs.push(l); pend.clear() };
  const hold = (id, l) => { if (l.mem && id) pend.set(id, l); else msgs.push(l) };
  // your messages carry when they were written, so the window can tell a message it just sent from an earlier one
  // with the same words
  const at = Date.parse(o.timestamp) || 0, cache = c;
  if (agent === 'claude') {
    if (o.isMeta || o.isSidechain) return;
    // Claude Code's own log of what it queued: enqueue (it's waiting), remove (taken in mid-turn), dequeue (taken in as
    // the next turn), popAll (Esc put the queue back in the input line, unsent). The window reads where its messages are
    if (o.type === 'queue-operation') {
      const x = typeof o.content === 'string' ? o.content : null;
      if (x && /^\s*<task-notification>/.test(x)) return;
      const q = cache.queue || (cache.queue = []); q.push({ op: String(o.operation || ''), x, t: at });
      if (q.length > 400) q.splice(0, q.length - 300);
      return;
    }
    if (o.type === 'attachment') {
      // what you typed while it worked: Claude Code queues it and hands it over mid-turn, written as an attachment
      // rather than a message of yours
      const a = o.attachment || {};
      if (a.type === 'queued_command' && !a.isMeta && (a.origin ? a.origin.kind === 'human' : a.commandMode === 'prompt')) {
        const x = typeof a.prompt === 'string' ? a.prompt : Array.isArray(a.prompt) ? a.prompt.filter(b => b && b.type === 'text').map(b => b.text).join('\n') : '';
        if (x.trim()) msgs.push({ r: 'u', x, t: Date.parse(a.timestamp) || at });
      }
      return;
    }
    const c = o.message && o.message.content;
    if (o.type === 'user' && pend.size && Array.isArray(c)) for (const b of c) {
      const l = b && b.type === 'tool_result' && pend.get(b.tool_use_id);
      if (l) { pend.delete(b.tool_use_id); msgs.push(memDone(l, resText(b.content), b.is_error)) }
    }
    // anything else first (your next message, or its answer): a line still waiting goes in as it is
    if (pend.size && (o.type === 'user' ? !(Array.isArray(c) && c.every(b => b && b.type === 'tool_result')) : Array.isArray(c) && c.some(b => b.type === 'text' && b.text.trim()))) flush();
    if (o.type === 'user') {
      // Claude Code writes a stop, and a background task finishing, as user messages; show them as notes instead
      const put = x => {
        if (/^\[Request interrupted by user/.test(x)) return msgs.push({ r: 'n', x: 'You stopped it.' });
        if (/^\s*<task-notification>/.test(x)) { const s = (x.match(/<summary>([\s\S]*?)<\/summary>/) || [])[1]; return msgs.push({ r: 'n', x: s ? s.trim().slice(0, 240) : 'A background task finished.' }) }
        msgs.push({ r: 'u', x, t: at });
      };
      // a slash command isn't a message in the chat, but the window needs to know it went in: it goes with the queue log
      const cmd = x => { const n = (x.match(/<command-name>([^<]*)<\/command-name>/) || [])[1]; if (!n) return; const g = (x.match(/<command-args>([\s\S]*?)<\/command-args>/) || [])[1] || ''; (cache.queue || (cache.queue = [])).push({ op: 'command', x: (n.trim() + ' ' + g.trim()).trim(), t: at }) };
      if (typeof c === 'string') { if (!/^<(command|local-command|system)/.test(c)) put(c); else cmd(c) }
      else if (Array.isArray(c)) for (const b of c) { if (b.type === 'text' && !/^<(command|local-command|system)/.test(b.text)) put(b.text); else if (b.type === 'text') cmd(b.text) }
    } else if (o.type === 'assistant' && Array.isArray(c)) {
      for (const b of c) {
        if (b.type === 'text' && b.text.trim()) msgs.push({ r: 'a', x: b.text });
        else if (b.type === 'tool_use') hold(b.id, toolLine(b.name, b.input));
      }
    }
    return;
  }
  const p = o.payload || {};
  if (o.type !== 'response_item') return;
  if (p.type === 'function_call_output' || p.type === 'custom_tool_call_output') {
    const l = pend.get(p.call_id); if (!l) return; pend.delete(p.call_id);
    let out = p.output, code = 0; if (out && typeof out === 'object') out = out.content || out.output || '';
    try { const j = JSON.parse(out); out = j.output ?? out; code = j.metadata ? j.metadata.exit_code : 0 } catch {}
    const m = /Exit code:\s*(\d+)/.exec(String(out)); if (m) code = +m[1];
    msgs.push(memDone(l, String(out), !!code)); return;
  }
  if (p.type === 'message') {
    if (pend.size) flush();
    const t = (p.content || []).map(b => b.text || '').join('').trim();
    if (!t || /^<(environment_context|user_instructions|permissions)/.test(t)) return;
    msgs.push(p.role === 'user' ? { r: 'u', x: t, t: at } : { r: 'a', x: t });
  } else if (p.type === 'function_call' || p.type === 'custom_tool_call' || p.type === 'local_shell_call') {
    let input = {}; try { input = JSON.parse(p.arguments || p.input || '{}') } catch { input = { command: p.input || '' } }
    if (p.action && p.action.command) input = { command: p.action.command };
    hold(p.call_id, toolLine(p.name || 'shell', input));
  }
}
async function txRead(file, agent) {
  const st = await fsp.stat(file);
  let c = TX.get(file);
  if (!c || c.agent !== agent || st.size < c.off) { c = { agent, off: 0, rest: '', dec: new StringDecoder('utf8'), msgs: [] }; TX.set(file, c) }
  c.used = Date.now();
  if (st.size > c.off) {
    if (!c.busy) c.busy = (async () => {
      const fh = await fsp.open(file, 'r'), buf = Buffer.allocUnsafe(1 << 20);
      try {
        for (;;) {
          const { bytesRead } = await fh.read(buf, 0, buf.length, c.off); if (!bytesRead) break;
          c.off += bytesRead;
          const parts = (c.rest + c.dec.write(buf.subarray(0, bytesRead))).split('\n'); c.rest = parts.pop();
          // screenshots come back as megabytes of base64 the chat never shows: drop them before parsing
          for (let l of parts) { if (!l) continue; if (l.length > 65536) l = l.replace(/"data":"[A-Za-z0-9+\/=]{4096,}"/g, '"data":""'); let o; try { o = JSON.parse(l) } catch { continue } txParse(agent, o, c.msgs, c) }
        }
      } finally { await fh.close(); c.busy = null }
    })();
    await c.busy;
  }
  // keep the few most recently read
  if (TX.size > 6) { let old = null; for (const [k, v] of TX) if (!old || v.used < old[1].used) old = [k, v]; TX.delete(old[0]) }
  return c;
}
// which file a session writes to; looked up again at most every 15 s when SI doesn't know its id (every 2 s while
// there's none yet, so a new session's first message shows at once)
async function txFile(agent, cwd, since, sid) {
  const key = `${agent}|${cwd}|${sid || ''}|${since}`, hit = RES.get(key), known = agent === 'claude' && sid && /^[\w-]+$/.test(sid);
  if (hit && (hit.f && sid || !known && Date.now() - hit.t < (hit.f ? 15000 : 2000))) return hit.f;
  let f = null;
  if (agent === 'claude') {
    const cdir = path.join(HOME, '.claude', 'projects', cwd.replace(/[^a-zA-Z0-9]/g, '-'));
    // a session whose id SI knows writes to that file and no other, and Claude Code makes it only once there's something
    // to write: until then there's nothing to read. The newest file in the folder meanwhile was another session's
    // conversation, shown in this one's chat and kept for good. Looking again costs one stat, so it isn't put off
    f = known ? (await exists(path.join(cdir, sid + '.jsonl')) ? path.join(cdir, sid + '.jsonl') : null) : await newest(cdir, since);
  } else if (agent === 'codex') {
    const d = new Date(), day = n => { const x = new Date(d - n * 864e5); return path.join(HOME, '.codex', 'sessions', String(x.getFullYear()), String(x.getMonth() + 1).padStart(2, '0'), String(x.getDate()).padStart(2, '0')) };
    f = sid ? await codexFile(sid) : null;
    for (const n of f ? [] : [0, 1]) {
      f = await newest(day(n), since, async p => { const first = (await fsp.readFile(p, 'utf8')).split('\n', 1)[0]; try { const o = JSON.parse(first); return (o.payload && o.payload.cwd) === cwd } catch { return false } });
      if (f) break;
    }
  }
  RES.set(key, { f, t: Date.now() });
  return f;
}
async function transcriptOf(agent, cwd, since, sid) {
  try {
    const file = await txFile(agent, cwd, since, sid);
    if (!file) return { msgs: [] };
    const c = await txRead(file, agent);
    return { msgs: c.msgs, file, queue: c.queue || [] };
  } catch (e) { return err(e) }
}
// the window says what it already has, and gets only what's new (or everything, when the file changed). With qsince
// (its oldest message on the way), Claude Code's queue log from then on comes along; now is this computer's clock
ipcMain.handle('transcript', async (_e, agent, cwd, since, sid, have, hfile, qsince) => {
  const r = await transcriptOf(agent, cwd, since, sid), now = Date.now();
  if (r.error || !r.file) return r.error ? r : { total: 0, msgs: [], reset: !!hfile, file: null, now };
  const n = r.msgs.length, reset = r.file !== hfile || !(have <= n);
  const queue = typeof qsince === 'number' ? r.queue.filter(o => o.t >= qsince).slice(-200) : undefined;
  if (!reset) return { file: r.file, total: n, reset: false, msgs: have < n ? r.msgs.slice(have) : [], queue, now };
  // a very long conversation opens with its most recent part
  const from = Math.max(0, n - 3000), first = r.msgs.find(m => m.r === 'u');
  return { file: r.file, total: n, reset: true, base: from, msgs: r.msgs.slice(from), first: first ? first.x.slice(0, 200) : '', queue, now };
});

/* the Browser tab (browser.js). Only the window places, loads and opens its views: a phone can't (remote.js), and the
   pages themselves have no way to send anything */
const fromWin = e => !!(win && !win.isDestroyed() && e && e.sender === win.webContents);
const notHere = { error: 'Only the window on this computer can do that.' };
ipcMain.handle('web:open', (e, id, url, root, again) => fromWin(e) ? web.open(id, url, root, again) : notHere);
ipcMain.handle('web:nav', (e, id, act) => fromWin(e) ? web.nav(id, act) : notHere);
ipcMain.handle('web:reload', (e, id, url) => fromWin(e) ? web.reload(id, url) : notHere);
ipcMain.handle('web:external', (e, id, url) => fromWin(e) ? web.external(id, url) : notHere);
ipcMain.handle('web:close', (e, id) => fromWin(e) ? web.close(id) : notHere);
// switching to a new page waits for you to be looking: offscreen test runs count as looking
ipcMain.handle('web:focused', () => !!process.env.SI_SHOT || !!(win && !win.isDestroyed() && win.isFocused()));
ipcMain.on('web:place', (e, list) => { if (fromWin(e)) web.place(list) });
// every session's transcript, followed for the pages it opens; each goes to the window and to any phone looking in
const pageWatch = pages.watcher({
  resolve: async (agent, cwd, since, sid) => {
    if (agent !== 'claude' || !sid) return txFile(agent, cwd, since, sid);
    const f = path.join(HOME, '.claude', 'projects', cwd.replace(/[^a-zA-Z0-9]/g, '-'), sid + '.jsonl');
    return (await exists(f)) ? f : null;
  },
  send: (id, p) => { if (win && !win.isDestroyed()) win.webContents.send('web:found', id, p) },
});
ipcMain.on('pages:watch', (e, list) => { if (fromWin(e)) pageWatch.set(list) });

/* sessions live in tmux, detached. SI attaches a terminal (the pty helper running `tmux attach`) only while you look at
   one; otherwise it watches them all with one batched capture every couple of seconds, so a session you aren't looking
   at costs no process and no stream of redraws. */
const TNAME = /^[\w.-]{1,64}$/;
const tenv = () => { const env = { ...process.env, TERM: 'xterm-256color', COLORTERM: 'truecolor', SI_CTL: CTL }; for (const k of ['ELECTRON_RUN_AS_NODE', 'ELECTRON_IS_DEV', 'ELECTRON_FORCE_IS_PACKAGED', 'CHROME_DESKTOP', 'GOOGLE_API_KEY']) delete env[k]; return env };
const runIn = (cmd, args, input) => new Promise(res => { const c = spawn(cmd, args, { stdio: ['pipe', 'ignore', 'pipe'] }); let e = ''; c.stderr.on('data', b => e += b); c.on('error', x => res({ code: 1, err: x.message })); c.on('close', code => res({ code, err: e })); c.stdin.end(input) });
// a session on an AI you added (app/aihost.js) starts through the wrapper, which hands the agent its key: tmux only
// ever sees the wrapper and the name of a file only you can read
const AI = require('./aihost')({ HOME, run, which, tenv, getWin: () => win });
ipcMain.handle('tmux:start', async (_e, o) => {
  const { id, name, cwd, args = [], cols = 120, rows = 32, ai = null } = o || {};
  if (typeof id !== 'string' || !TNAME.test(name || '') || !absOk(cwd) || !Array.isArray(args)) return err('Bad session');
  if (!(await exists(cwd))) return { error: `${cwd.replace(HOME, '~')} doesn't exist.` };
  if (!(await run('tmux', ['has-session', '-t', '=' + name])).code) return { ok: true, existed: true };
  let cmd = args, drop = null;
  if (ai) { const l = await AI.launch(ai, args); if (l.error) return { error: l.error, gone: !!l.gone }; cmd = l.argv; drop = l.drop }
  const r = await run('tmux', ['new-session', '-d', '-s', name, '-c', cwd, '-x', String(Math.max(40, cols | 0)), '-y', String(Math.max(10, rows | 0)), '-e', `SI_SESSION=${id}`, '-e', `SI_CTL=${CTL}`, '-e', 'COLORTERM=truecolor', ...(cmd.length ? [quote(cmd)] : []), ...siLook(name)], { env: tenv() });
  if (r.code) { if (drop) drop(); return { error: (r.err || r.out).trim() || "tmux couldn't start the session." } }
  tmKick(); return { ok: true };
});
// how SI's own sessions look in its terminal, set on each session alone so the rest of your tmux keeps its settings: no
// status bar (SI shows the session's name and folder itself), and tmux's history view in SI's colours, not yellow
const siLook = name => /^si-/.test(name) ? [';', 'set-option', '-t', `=${name}:`, 'status', 'off',
  ';', 'set-option', '-w', '-t', `=${name}:`, 'mode-style', 'bg=#3b3452,fg=#f6f3fb',
  ';', 'set-option', '-w', '-t', `=${name}:`, 'copy-mode-position-style', 'fg=#8a849a,bg=default'] : [];
// the wheel in SI's terminal: back through tmux's history (n < 0), forward again (n > 0), or out of it (0). Scrolling
// forward to the end leaves the history by itself
// A full-screen agent (Claude Code draws on the alternate screen) leaves tmux no history at all; when it asked for
// the mouse it scrolls its own view, so it gets the wheel itself, as SGR wheel events in the middle of its pane.
// One that didn't ask gets nothing: arrows would walk back through its earlier messages
ipcMain.handle('tmux:scroll', async (_e, name, n) => {
  if (!TNAME.test(name || '') || typeof n !== 'number') return err('Bad session');
  const t = `=${name}:`, k = String(Math.min(400, Math.abs(n | 0)));
  if (n) {
    const p = await run('tmux', ['display', '-p', '-t', t, '#{alternate_on} #{mouse_any_flag}#{mouse_button_flag}#{mouse_standard_flag} #{mouse_sgr_flag} #{pane_width} #{pane_height} #{pane_in_mode}']);
    const [alt, wants, sgr, w, h, inMode] = String(p.out || '').trim().split(' ');
    if (!p.code && alt === '1' && inMode !== '1') {
      if (!/1/.test(wants || '')) return { ok: true, none: true };
      // a wheel notch is about three lines; at most ten notches per call
      const x = Math.max(1, Math.round((+w || 80) / 2)), y = Math.max(1, Math.round((+h || 24) / 2)), b = n < 0 ? 64 : 65;
      const ev = sgr === '1' ? `\x1b[<${b};${x};${y}M` : '\x1b[M' + String.fromCharCode(32 + b, 32 + Math.min(x, 223), 32 + Math.min(y, 223));
      const hex = [...Buffer.from(ev.repeat(Math.min(10, Math.max(1, Math.round(Math.abs(n) / 3)))), 'latin1')].map(c => c.toString(16).padStart(2, '0'));
      await run('tmux', ['send-keys', '-t', t, '-H', ...hex]);
      return { ok: true, wheel: true };
    }
  }
  if (n < 0) await run('tmux', ['copy-mode', '-e', '-t', t, ';', 'send-keys', '-t', t, '-X', '-N', k, 'scroll-up']);
  else if (n > 0) await run('tmux', ['send-keys', '-t', t, '-X', '-N', k, 'scroll-down']);
  else await run('tmux', ['send-keys', '-t', t, '-X', 'cancel']);
  return { ok: true };
});
/* type a message and press Enter; several lines go in as one paste, so they arrive whole. Messages to one session go
   one at a time, so two sent together never mix their keys. The window says which agent it is ({agent}); an older
   window (a phone not updated yet) passes only whether to press Enter */
const SENDQ = new Map();
ipcMain.handle('tmux:send', (_e, name, text, o) => {
  if (!TNAME.test(name || '') || typeof text !== 'string' || text.length > 200000) return err('Bad session');
  const p = (SENDQ.get(name) || Promise.resolve()).then(() => typeTo(name, text, o && typeof o === 'object' ? o : { enter: o !== false, old: true })).catch(e => err(e));
  SENDQ.set(name, p); p.then(() => { if (SENDQ.get(name) === p) SENDQ.delete(name) });
  return p;
});
const sleep = ms => new Promise(r => setTimeout(r, ms));
// what comes back: {ok, at: when it started (this computer's clock, which the transcript's times are in), left: still
// in the input line after Enter}, {held} when a question is open, or {error}
async function typeTo(name, text, o) {
  const t = `=${name}:`, at = Date.now(), agent = typeof o.agent === 'string' ? o.agent : null, enter = o.enter !== false;
  // Claude Code and Codex: the window shows where the message is, and holds it behind a question. A shell gets keys as is
  const m = await run('tmux', ['display-message', '-p', '-t', t, '#{pane_in_mode} #{session_created}']);
  if (m.code) return { error: (m.err || '').trim() || 'Its terminal is gone.' };
  const [mode, made] = m.out.trim().split(' ');
  // you scrolled back in SI's terminal: in tmux's history view the keys would move through the history instead
  if (mode === '1') await run('tmux', ['send-keys', '-t', t, '-X', 'cancel']);
  const tui = agent === 'claude' || agent === 'codex', checks = agent !== 'shell';
  let inp = null, typed = true;
  if (checks) {
    // a question on screen takes keys as its answer (a digit picks that option, Enter the highlighted one), so nothing
    // is ever typed into one. An agent still starting has no input line, and loses what's typed meanwhile: wait for it,
    // as long as its terminal is that new. One up for longer that shows none draws it some way SI doesn't know: it's
    // typed in at once, as it always was, and the window looks afterwards whether it got there
    const wait = Math.min(60000, Math.max(0, o.wait != null ? +o.wait || 0 : agent === 'claude' ? 20000 : tui ? 3000 : 0));
    const until = o.only ? Date.now() + wait : Math.min(Date.now() + wait, (+made || 0) * 1000 + wait);
    for (;;) {
      const cap = await capture(name); if (cap == null) return { error: 'Its terminal is gone.' };
      if (askOf(cap)) return tui && !o.old ? { held: true } : { error: "It's asking a question. Answer it in Terminal first." };
      inp = inputOf(cap);
      if (inp != null && (!o.only || holds(inp, text, true)) || Date.now() >= until) break;
      await sleep(250);
    }
    // after a Stop: only press Enter, and only when the input line holds exactly this message
    if (o.only) { if (!holds(inp, text, true)) return { ok: true, at, pressed: false }; typed = false }
    // Send now: the message is in the input line already, and only the Enter is missing
    else if (o.again && holds(inp, text)) typed = false;
  }
  if (typed && /[\r\n]/.test(text)) {
    const b = 'si-paste-' + Date.now().toString(36);
    const l = await runIn('tmux', ['load-buffer', '-b', b, '-'], text.replace(/\r\n?/g, '\n')); if (l.code) return { error: (l.err || '').trim() || "Couldn't send that." };
    await run('tmux', ['paste-buffer', '-p', '-d', '-b', b, '-t', t]);
  } else if (typed && text) { const r = await run('tmux', ['send-keys', '-t', t, '-l', '--', text]); if (r.code) return { error: (r.err || '').trim() || "Couldn't send that." } }
  let left = false;
  if (enter) {
    if (text && typed) await sleep(180);
    await run('tmux', ['send-keys', '-t', t, 'Enter']);
    // a burst of keys or a paste can take the Enter right after it as its own, and a paste may show as a placeholder
    // ([Pasted text #1 +2 lines]) rather than the words. While the input line still holds the message, press Enter
    // again: three times at most, each after a longer wait, and never into a question. Taken in is taken in: once the
    // input line has let go of it, it isn't pressed again, even should it come back (Esc gives the queue back to it)
    const still = async () => { const cap = await capture(name); return cap != null && !askOf(cap) && holds(inputOf(cap), text) };
    if (text && checks) for (const [k, ms] of [450, 700, 1400, 1400].entries()) {
      let held = true;
      for (let w = 0; w < ms && held; w += 150) { await sleep(150); held = await still() }
      if (!held) break;
      if (k === 3) { left = true; break }
      await run('tmux', ['send-keys', '-t', t, 'Enter']);
    }
  }
  tmKick(1200); return { ok: true, at, left, pressed: true };
}
// is the message still there: in the input line, or elsewhere on the screen (what Codex lists as queued); ready: the
// agent is up (it shows its input line, or its terminal is a minute old)
ipcMain.handle('tmux:peek', async (_e, name, text) => {
  if (!TNAME.test(name || '') || typeof text !== 'string') return err('Bad session');
  const cap = await capture(name); if (cap == null) return { gone: true };
  const inp = inputOf(cap), made = +(await run('tmux', ['display-message', '-p', '-t', `=${name}:`, '#{session_created}'])).out.trim() || 0;
  return { menu: !!askOf(cap), ready: inp != null || Date.now() - made * 1000 > 60000, input: holds(inp, text), screen: onScreen(cap, text) };
});
ipcMain.handle('tmux:keys', async (_e, name, key) => { if (!TNAME.test(name || '') || !/^[\w-]{1,12}$/.test(key || '')) return err('Bad key'); await run('tmux', ['send-keys', '-t', `=${name}:`, key]); tmKick(800); return { ok: true } });
ipcMain.handle('tmux:kill', async (_e, name) => { if (!TNAME.test(name || '')) return err('Bad session'); await run('tmux', ['kill-session', '-t', '=' + name]); tmKick(); return { ok: true } });
// every tmux session, with the conversation a Claude Code or Codex one is running, so SI can find sessions it lost
ipcMain.handle('tmux:info', async () => {
  const r = await run('tmux', ['list-sessions', '-F', '#{session_name}\t#{session_path}\t#{session_created}\t#{pane_pid}\t#{pane_current_command}']);
  if (r.code) return { list: [] };
  const argsOf = async pid => { try { return (await fsp.readFile(`/proc/${pid}/cmdline`, 'utf8')).split('\0').filter(Boolean) } catch { return [] } };
  const kids = async pid => { try { return (await fsp.readFile(`/proc/${pid}/task/${pid}/children`, 'utf8')).split(/\s+/).filter(Boolean) } catch { return [] } };
  const list = [];
  for (const l of r.out.split('\n')) {
    const [name, cwd, created, pid, cmd] = l.split('\t'); if (!name) continue;
    let sid = null, agent = /^(claude|codex|gemini)$/.test(cmd) ? cmd : null;
    for (const p of [pid, ...(await kids(pid))]) {
      const a = await argsOf(p), j = a.findIndex(x => x === '--resume' || x === '--session-id' || x === 'resume');
      // Gemini CLI (and some installs of the others) run under node: the program is in the arguments
      if (!agent) { const b = a.slice(0, 3).map(x => path.basename(x)).join(' '), m = b.match(/\b(claude|codex|gemini)\b/); if (m) agent = m[1] }
      if (j >= 0 && /^[\w-]{8,}$/.test(a[j + 1] || '')) { sid = a[j + 1]; if (!agent) agent = a.some(x => /codex/.test(x)) ? 'codex' : 'claude'; break }
    }
    let title = '';
    if (sid && agent === 'claude') { const f = path.join(HOME, '.claude', 'projects', (cwd || '').replace(/[^a-zA-Z0-9]/g, '-'), sid + '.jsonl'); const s = await fsp.stat(f).catch(() => null); if (s) { const i = await claudeInfo(f, s.size).catch(() => null); if (i) title = i.title } }
    list.push({ name, path: cwd, created: +created || 0, cmd, agent, sid, title });
  }
  return { list };
});
const capture = async name => { const c = await run('tmux', ['capture-pane', '-p', '-J', '-t', `=${name}:`]); return c.code ? null : c.out };
// pick an option the way a person would: move the cursor, make sure it landed on the right one, then press Enter
ipcMain.handle('tmux:choose', async (_e, name, i, label) => {
  if (!TNAME.test(name || '') || !Number.isInteger(i) || i < 0 || i > 20 || typeof label !== 'string') return err('Bad choice');
  const t = `=${name}:`, now = async () => askOf((await capture(name)) || '');
  let a = await now();
  if (!a || !a.opts[i] || a.opts[i].label !== label) return { error: 'That question changed. Have a look in Terminal.' };
  if (a.yn) { await run('tmux', ['send-keys', '-t', t, '-l', i ? 'n' : 'y']); await run('tmux', ['send-keys', '-t', t, 'Enter']); tmKick(400); return { ok: true } }
  for (let tries = 0; tries < 3; tries++) {
    const cur = a.opts.findIndex(o => o.on); if (cur === i) break;
    const d = i - cur; await run('tmux', ['send-keys', '-t', t, ...Array(Math.abs(d)).fill(d > 0 ? 'Down' : 'Up')]);
    await new Promise(r => setTimeout(r, 160)); a = await now();
    if (!a || !a.opts[i] || a.opts[i].label !== label) return { error: 'That question changed. Have a look in Terminal.' };
  }
  if (!a.opts[i].on) return { error: "Couldn't select that option. Answer it in Terminal." };
  await run('tmux', ['send-keys', '-t', t, 'Enter']); tmKick(400); return { ok: true };
});
let tmWatch = [], tmTimer = null, tmBusy = false;
const tmSeen = new Map();
// the window's sessions, and those of any phone looking in: tmux is read once for all of them
let tmDesk = [];
const tmClean = list => Array.isArray(list) ? list.filter(x => x && typeof x.id === 'string' && TNAME.test(x.name || '')).slice(0, 80) : [];
function tmMerge() { const seen = new Set(); tmWatch = [...tmDesk, ...tmClean(remote.watches())].filter(x => !seen.has(x.id) && seen.add(x.id)); tmKick() }
ipcMain.on('tmux:watch', (_e, list) => { tmDesk = tmClean(list); tmMerge() });
function tmKick(ms = 0) { clearTimeout(tmTimer); tmTimer = setTimeout(tmPoll, ms) }
async function tmPoll() {
  tmTimer = null;
  if (!tmWatch.length) phones.work(false);
  if (!tmWatch.length || !win || win.isDestroyed() || tmBusy) return;
  tmBusy = true;
  try {
    const ls = await run('tmux', ['list-sessions', '-F', '#{session_name}\t#{session_activity}']), act = new Map();
    if (!ls.code) for (const l of ls.out.split('\n')) { const [n, a] = l.split('\t'); if (n) act.set(n, (+a || 0) * 1000) }
    const live = tmWatch.filter(x => act.has(x.name)), cap = {};
    if (live.length) {
      const args = []; for (const x of live) args.push(...(args.length ? [';'] : []), 'display-message', '-p', '-t', `=${x.name}:`, `\x1e${x.name}`, ';', 'capture-pane', '-p', '-J', '-t', `=${x.name}:`);
      let r = await run('tmux', args);
      // one session vanishing mid-command stops the chain; then ask one by one
      if (r.code) { r = { out: '' }; for (const x of live) { const c = await run('tmux', ['capture-pane', '-p', '-J', '-t', `=${x.name}:`]); if (!c.code) r.out += `\x1e${x.name}\n${c.out}` } }
      for (const part of r.out.split('\x1e').slice(1)) { const nl = part.indexOf('\n'); cap[part.slice(0, nl)] = part.slice(nl + 1) }
    }
    const out = {};
    for (const x of tmWatch) {
      const alive = act.has(x.name), txt = cap[x.name] || '', ask = alive ? askOf(txt) : null, asking = !!ask;
      const lines = txt.split('\n').map(l => l.trimEnd()).filter(l => l.trim()).slice(-12), at = act.get(x.name) || 0;
      // local addresses on its screen (a dev server's), for the Browser tab: any agent, Gemini and shells included
      const urls = pages.screenUrls(txt);
      const sig = `${alive}|${asking}|${at}|${lines.join('\n')}|${urls.join(' ')}`;
      if (tmSeen.get(x.id) !== sig) { tmSeen.set(x.id, sig); out[x.id] = { alive, asking, ask, lines, act: at, urls } }
    }
    if (Object.keys(out).length) win.webContents.send('tmux:state', out);
    // an agent at work: its tmux session took output in the last minute and a half
    phones.work(tmWatch.some(x => act.has(x.name) && Date.now() - act.get(x.name) < 90000));
  } finally { tmBusy = false }
  if (!tmTimer) tmKick((win && !win.isDestroyed() && win.isVisible() && win.isFocused()) || remote.count() ? 1500 : 3000);
}

/* terminals: one python pty helper per session, inside tmux when it's installed */
const ptys = new Map();
const quote = a => a.map(x => /^[\w@%+=:,./-]+$/.test(x) ? x : `'${x.replace(/'/g, `'\\''`)}'`).join(' ');
ipcMain.handle('pty:spawn', async (_e, o) => {
  const { id, cwd, tmux, attach, cols = 120, rows = 32, ai = null } = o || {};
  let { args = [] } = o || {};
  if (typeof id !== 'string' || !absOk(cwd) || !Array.isArray(args)) return err('Bad session');
  if (!attach && !(await exists(cwd))) return { error: `${cwd.replace(HOME, '~')} doesn't exist.` };
  if (ai && !attach) { const l = await AI.launch(ai, args); if (l.error) return { error: l.error, gone: !!l.gone }; args = l.argv }
  const sh = process.env.SHELL || '/bin/bash';
  let argv = args.length ? args : [sh, '-l'];
  // -T RGB: this connection shows true colour, so Claude Code's colours come through as they are, not rounded to 256
  if (tmux && attach) { const l = siLook(tmux); if (l.length) await run('tmux', l.slice(1)) }
  if (tmux) argv = attach ? ['tmux', '-T', 'RGB', 'attach-session', '-t', '=' + tmux] : ['tmux', '-T', 'RGB', 'new-session', '-A', '-s', tmux, '-c', cwd, '-e', `SI_SESSION=${id}`, '-e', `SI_CTL=${CTL}`, '-e', 'COLORTERM=truecolor', ...(args.length ? [quote(args)] : []), ...siLook(tmux)];
  const env = { ...process.env, TERM: 'xterm-256color', COLORTERM: 'truecolor', SI_SESSION: id.replace(/^p\d+~/, ''), SI_CTL: CTL };
  for (const k of ['ELECTRON_RUN_AS_NODE', 'ELECTRON_IS_DEV', 'ELECTRON_FORCE_IS_PACKAGED', 'CHROME_DESKTOP', 'GOOGLE_API_KEY']) delete env[k];
  const child = spawn('python3', ['-I', path.join(__dirname, 'ptyhost.py'), String(cols), String(rows), cwd, '--', ...argv], { cwd, env, stdio: ['pipe', 'pipe', 'pipe', 'pipe'] });
  const dec = new StringDecoder('utf8');
  const send = d => { if (!remote.emit('pty:data', id, d) && win && !win.isDestroyed()) win.webContents.send('pty:data', id, d) };
  child.stdout.on('data', b => send(dec.write(b)));
  child.stderr.on('data', b => send(b.toString('utf8')));
  child.on('exit', code => { ptys.delete(id); if (!remote.emit('pty:exit', id, code || 0) && win && !win.isDestroyed()) win.webContents.send('pty:exit', id, code || 0) });
  child.on('error', e => send(`\r\nSI couldn't start the terminal: ${e.message}\r\n`));
  ptys.set(id, { child, tmux });
  return { ok: true };
});
ipcMain.on('pty:write', (_e, id, d) => { const p = ptys.get(id); if (p && typeof d === 'string') p.child.stdin.write(d) });
ipcMain.on('pty:resize', (_e, id, c, r) => { const p = ptys.get(id); if (p && c > 0 && r > 0) p.child.stdio[3].write(`${c | 0} ${r | 0}\n`) });
ipcMain.handle('pty:kill', async (_e, id, endTmux) => {
  const p = ptys.get(id);
  if (p && p.tmux && endTmux) await run('tmux', ['kill-session', '-t', p.tmux]);
  if (p) p.child.kill('SIGHUP');
  return { ok: true };
});
app.on('before-quit', () => {
  for (const p of ptys.values()) p.child.kill('SIGHUP');
  for (const s of SCANS.values()) if (s.tmp) fs.rmSync(s.tmp, { recursive: true, force: true });
});

/* glass: follow the compositor. On Hyprland, read decoration:blur and listen for config reloads, so turning
   blur on or off there flips SI between glass and solid without a restart. */
let LOOK = null;
async function readLook() {
  // pictures for the README are taken off screen, with no compositor; SI_SHOT_GLASS draws them as SI looks with blur on
  if (process.env.SI_SHOT && process.env.SI_SHOT_GLASS) return { compositor: 'Hyprland', blur: true, opacity: 1 };
  if (process.env.HYPRLAND_INSTANCE_SIGNATURE) {
    const g = async o => { const r = await run('hyprctl', ['getoption', o, '-j']); try { return JSON.parse(r.out) } catch { return null } };
    const [b, a] = await Promise.all([g('decoration:blur:enabled'), g('decoration:active_opacity')]);
    const on = b && (b.bool ?? b.int ?? b.value);
    return { compositor: 'Hyprland', blur: on === true || on === 1 || on === '1', opacity: a ? (a.float ?? 1) : 1 };
  }
  if (/KDE/i.test(process.env.XDG_CURRENT_DESKTOP || '')) {
    // KWin only blurs windows that ask for it over its own protocol, which Electron doesn't speak yet
    return { compositor: 'KWin', blur: false };
  }
  return { compositor: null, blur: false };
}
async function pushLook() { LOOK = await readLook(); if (win && !win.isDestroyed()) win.webContents.send('look', LOOK) }
function watchHyprland(tries = 0) {
  const sig = process.env.HYPRLAND_INSTANCE_SIGNATURE; if (!sig || tries > 5) return;
  const sock = path.join(process.env.XDG_RUNTIME_DIR || `/run/user/${process.getuid()}`, 'hypr', sig, '.socket2.sock');
  const c = net.createConnection(sock); let buf = '';
  c.on('data', d => { buf += d; const lines = buf.split('\n'); buf = lines.pop(); if (lines.some(l => l.startsWith('configreloaded>>'))) pushLook() });
  c.on('error', () => {});
  c.on('close', () => setTimeout(() => watchHyprland(tries + 1), 4000));
}
app.whenReady().then(() => watchHyprland());
ipcMain.handle('look', async () => LOOK || (LOOK = await readLook()));

/* resuming: recent Claude Code and Codex conversations, and tmux sessions SI didn't start */
async function headLines(f, bytes) {
  const fh = await fsp.open(f, 'r'); const buf = Buffer.alloc(bytes);
  const { bytesRead } = await fh.read(buf, 0, bytes, 0); await fh.close();
  const lines = buf.subarray(0, bytesRead).toString('utf8').split('\n'); if (bytesRead === bytes) lines.pop(); return lines;
}
async function tailLines(f, size, bytes) {
  const fh = await fsp.open(f, 'r'); const n = Math.min(bytes, size); const buf = Buffer.alloc(n);
  await fh.read(buf, 0, n, size - n); await fh.close(); const lines = buf.toString('utf8').split('\n'); lines.shift(); return lines;
}
const oneLine = s => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 140);
const textOf = c => typeof c === 'string' ? c : Array.isArray(c) ? ((c.find(b => b.type === 'text' || b.type === 'input_text') || {}).text || '') : '';
async function claudeInfo(f, size) {
  let cwd, branch, first, title;
  const scan = lines => { for (const l of lines) { let o; try { o = JSON.parse(l) } catch { continue }
    if (o.type === 'ai-title' && o.aiTitle) title = o.aiTitle;
    else if (o.type === 'summary' && o.summary && !title) title = o.summary;
    else if (o.type === 'user' && !o.isMeta && !o.isSidechain) { cwd = cwd || o.cwd; branch = branch || o.gitBranch;
      const t = textOf(o.message && o.message.content); if (!first && t && !/^\s*</.test(t)) first = t } } };
  scan(await headLines(f, Math.min(size, 384 << 10)));
  if (!title && size > 384 << 10) scan(await tailLines(f, size, 96 << 10));
  if (!cwd || !(title || first)) return null;
  return { cwd, branch: branch || null, title: oneLine(title || first) };
}
async function codexInfo(f) {
  let id, cwd, first;
  for (const l of await headLines(f, 256 << 10)) { let o; try { o = JSON.parse(l) } catch { continue }
    const p = o.payload || {};
    if (o.type === 'session_meta') { id = p.id || p.session_id; cwd = p.cwd }
    else if (!first && o.type === 'response_item' && p.type === 'message' && p.role === 'user') { const t = textOf(p.content); if (t && !/^\s*</.test(t)) first = t }
    else if (!first && o.type === 'event_msg' && p.type === 'user_message' && p.message) first = p.message;
    if (id && first) break }
  return id && cwd ? { id, cwd, title: oneLine(first || 'Codex session') } : null;
}
async function codexFiles(limit) {
  const root = path.join(HOME, '.codex', 'sessions'), out = [];
  const desc = async d => (await fsp.readdir(d).catch(() => [])).sort().reverse();
  for (const y of await desc(root)) for (const m of await desc(path.join(root, y))) for (const d of await desc(path.join(root, y, m))) {
    for (const f of await desc(path.join(root, y, m, d))) if (f.endsWith('.jsonl')) { out.push(path.join(root, y, m, d, f)); if (out.length >= limit) return out }
  }
  return out;
}
const CODEX = new Map();
async function codexFile(sid) {
  if (CODEX.has(sid)) return CODEX.get(sid);
  const f = (await codexFiles(400)).find(x => x.includes(sid)) || null; if (f) CODEX.set(sid, f); return f;
}
ipcMain.handle('history', async () => {
  try {
    const out = [], croot = path.join(HOME, '.claude', 'projects'), files = [];
    for (const d of await fsp.readdir(croot).catch(() => [])) for (const f of await fsp.readdir(path.join(croot, d)).catch(() => [])) if (f.endsWith('.jsonl')) files.push(path.join(croot, d, f));
    const cs = (await Promise.all(files.map(async f => ({ f, s: await fsp.stat(f).catch(() => null) })))).filter(x => x.s && x.s.size > 0).sort((a, b) => b.s.mtimeMs - a.s.mtimeMs).slice(0, 40);
    for (const { f, s } of cs) { const i = await claudeInfo(f, s.size).catch(() => null); if (i) out.push({ agent: 'claude', id: path.basename(f, '.jsonl'), mtime: s.mtimeMs, ...i }) }
    for (const f of await codexFiles(30)) { const [i, s] = await Promise.all([codexInfo(f).catch(() => null), fsp.stat(f).catch(() => null)]); if (i && s) { CODEX.set(i.id, f); out.push({ agent: 'codex', mtime: s.mtimeMs, branch: null, ...i }) } }
    return { sessions: out.sort((a, b) => b.mtime - a.mtime).slice(0, 60) };
  } catch (e) { return err(e) }
});
ipcMain.handle('tmux:sessions', async () => {
  const r = await run('tmux', ['list-sessions', '-F', '#{session_name}\t#{session_path}\t#{session_activity}\t#{pane_current_command}\t#{session_attached}']);
  if (r.code) return { sessions: [] };
  return { sessions: r.out.split('\n').filter(Boolean).map(l => { const [name, p, act, cmd, att] = l.split('\t'); return { name, path: p, activity: +act * 1000, cmd, attached: +att > 0 } }) };
});

/* adding skills: write one, or copy them in from a GitHub repository or a folder */
const SKN = /^[A-Za-z0-9][\w.-]{0,63}$/;
async function linkInto(name, tools) {
  for (const t of tools || []) { const dir = TOOLS[t]; if (!dir) continue; await fsp.mkdir(dir, { recursive: true }); if (!(await linkState(dir, name))) await fsp.symlink(path.join(HUB, 'skills', name), path.join(dir, name)) }
}
function parseSkill(text, fallback) {
  const fm = /^---\n([\s\S]*?)\n---/.exec(text || ''), get = k => { const m = fm && new RegExp(`^${k}:\\s*(.*)$`, 'm').exec(fm[1]); return m ? m[1].trim().replace(/^["']|["']$/g, '') : '' };
  let desc = get('description'); if (/^[>|]-?$/.test(desc)) { const after = fm[1].split(/^description:.*$/m)[1] || ''; desc = after.split('\n').filter(l => /^\s+\S/.test(l)).map(l => l.trim()).join(' ') }
  return { name: get('name') || fallback, desc: desc.slice(0, 200) };
}
async function findSkills(base, rel = '', depth = 0, out = []) {
  if (depth > 4 || out.length >= 200) return out;
  const p = path.join(base, rel); let ents; try { ents = await fsp.readdir(p, { withFileTypes: true }) } catch { return out }
  if (ents.some(e => e.isFile() && e.name === 'SKILL.md')) { out.push({ rel, ...parseSkill(await fsp.readFile(path.join(p, 'SKILL.md'), 'utf8').catch(() => ''), path.basename(p)) }); return out }
  for (const e of ents) if (e.isDirectory() && !['.git', 'node_modules', '.github'].includes(e.name)) await findSkills(base, rel ? rel + '/' + e.name : e.name, depth + 1, out);
  return out;
}
const SCANS = new Map();
ipcMain.handle('skills:create', async (_e, o) => {
  const { name, desc, body, tools } = o || {};
  if (!SKN.test(name || '')) return { error: 'Use letters, digits and dashes for the name, like release-notes.' };
  if (!desc || !desc.trim()) return { error: 'Add a line on when to use it, so agents know.' };
  const dir = path.join(HUB, 'skills', name);
  if (await exists(dir)) return { error: `You already have a skill named ${name}.` };
  try {
    await fsp.mkdir(dir, { recursive: true });
    const d = desc.trim().replace(/\s*\n\s*/g, ' ');
    await fsp.writeFile(path.join(dir, 'SKILL.md'), `---\nname: ${name}\ndescription: ${/^[\w ,.()'/-]+$/.test(d) ? d : JSON.stringify(d)}\n---\n\n${String(body || '').trim()}\n`);
    await linkInto(name, tools); return { ok: true };
  } catch (e) { return err(e) }
});
ipcMain.handle('skills:scan', async (_e, src) => {
  let tmp = null;
  try {
    let base;
    if (src && src.url) {
      const m = /^(?:https?:\/\/)?(?:www\.)?(?:github\.com\/)?([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:\/(?:tree|blob)\/([^/]+)(?:\/(.*?))?)?\/?$/.exec(src.url.trim());
      if (!m) return { error: 'Paste a GitHub link like github.com/owner/repo, or one that points at a folder in it.' };
      tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'si-skills-'));
      const r = await run('git', ['clone', '--depth', '1', ...(m[3] ? ['--branch', m[3]] : []), `https://github.com/${m[1]}/${m[2]}.git`, tmp], { timeout: 120000, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } });
      if (r.code) {
        await fsp.rm(tmp, { recursive: true, force: true });
        const why = /Remote branch .* not found/i.test(r.err) ? `It has no branch named ${m[3]}.`
          : /could not read Username|not found|Authentication failed|403/i.test(r.err) ? `It doesn't exist, or it's private and git isn't signed in to GitHub.`
          : r.code === 'ETIMEDOUT' || r.err === '' ? 'GitHub took too long to answer, or there is no connection.' : (r.err.trim().split('\n').pop() || '').replace(/^fatal: /, '');
        return { error: `Couldn't clone ${m[1]}/${m[2]}. ${why}` };
      }
      base = m[4] ? path.join(tmp, m[4].replace(/\/SKILL\.md$/, '')) : tmp;
      if (!path.resolve(base).startsWith(tmp)) throw new Error('That path leaves the repository.');
    } else if (src && absOk(src.dir)) base = src.dir;
    else return { error: 'Nothing to look in.' };
    const skills = await findSkills(base);
    const have = new Set(await fsp.readdir(path.join(HUB, 'skills')).catch(() => []));
    const token = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    SCANS.set(token, { base, tmp });
    return { token, skills: skills.map(s => ({ ...s, have: have.has(s.name) })) };
  } catch (e) { if (tmp) await fsp.rm(tmp, { recursive: true, force: true }); return err(e) }
});
async function forget(token) { const s = SCANS.get(token); SCANS.delete(token); if (s && s.tmp) await fsp.rm(s.tmp, { recursive: true, force: true }) }
ipcMain.handle('skills:forget', (_e, token) => forget(token));
ipcMain.handle('skills:install', async (_e, token, rels, tools) => {
  const sc = SCANS.get(token); if (!sc) return { error: 'That list expired. Find the skills again.' };
  const done = [];
  try {
    await fsp.mkdir(path.join(HUB, 'skills'), { recursive: true });
    for (const rel of rels || []) {
      const src = path.resolve(sc.base, rel); if (!src.startsWith(path.resolve(sc.base))) continue;
      const { name } = parseSkill(await fsp.readFile(path.join(src, 'SKILL.md'), 'utf8'), path.basename(src));
      const dst = path.join(HUB, 'skills', name); if (!SKN.test(name) || await exists(dst)) continue;
      await fsp.cp(src, dst, { recursive: true, filter: s => !s.includes(`${path.sep}.git${path.sep}`) && !s.endsWith(`${path.sep}.git`) });
      await linkInto(name, tools); done.push(name);
    }
    return { done };
  } catch (e) { return { ...err(e), done } } finally { await forget(token) }
});
ipcMain.handle('skills:remove', async (_e, name) => {
  if (!SKN.test(name || '')) return err('Unknown skill');
  try {
    await shell.trashItem(path.join(HUB, 'skills', name)); // first, so a failed trash leaves the skill working as it was
    for (const dir of Object.values(TOOLS)) if (await linkState(dir, name)) await fsp.unlink(path.join(dir, name));
    return { ok: true };
  } catch (e) { return err(e) }
});
ipcMain.handle('pickFolder', async () => { const r = await dialog.showOpenDialog(win, { properties: ['openDirectory'] }); return r.canceled || !r.filePaths.length ? {} : { dir: r.filePaths[0] } });

/* Hyprland's control socket, for reading the cursor and moving SI's desktop window without spawning hyprctl each frame */
const HYPR = process.env.HYPRLAND_INSTANCE_SIGNATURE ? path.join(process.env.XDG_RUNTIME_DIR || `/run/user/${process.getuid()}`, 'hypr', process.env.HYPRLAND_INSTANCE_SIGNATURE, '.socket.sock') : null;
function hypr(cmd) {
  return new Promise(res => {
    if (!HYPR) return res(null);
    const c = net.createConnection(HYPR); let out = '', done = false; const end = v => { if (!done) { done = true; res(v); c.destroy() } };
    c.setEncoding('utf8'); c.on('connect', () => c.write(cmd)); c.on('data', d => { out += d }); c.on('end', () => end(out)); c.on('error', () => end(null));
    setTimeout(() => end(out || null), 400);
  });
}
const hj = async cmd => { try { return JSON.parse(await hypr('j/' + cmd)) } catch { return null } };
async function cursorPos() { if (HYPR) { const p = await hj('cursorpos'); return p && { x: p.x, y: p.y } } return screen.getCursorScreenPoint() }
async function hyprWindow(title) { const cl = await hj('clients'); return cl && cl.find(c => c.pid === process.pid && c.title === title) }

/* SI, the main agent: Claude Code in ~/.agents/si/main, told what it is and how to drive SI */
const CTL = process.env.SI_CTL_SOCK || path.join(process.env.XDG_RUNTIME_DIR || os.tmpdir(), 'si-ctl.sock');
const ctlCmd = () => __dirname === '/usr/lib/si' ? 'si' : `python3 -I ${path.join(__dirname, 'sictl.py')}`;
const setupDeny = () => require('./setup').denyRules();
const MAIN_MD = c => `# You are SI

You are SI, the main agent of this computer's agent workspace (the SI app). The user talks to you from SI's Home screen.
You can see every agent session SI runs, Claude Code, Codex and plain shells, and you can start, steer and check on them.
You are the watchkeeper: you know which agents are working, which are stuck or waiting on the user, what skills exist,
and you report it plainly. You also help with anything else the user asks, like any other assistant.

## Your controls

Run these with Bash. They talk to the running SI app.

- \`${c} status\`: every session, with its id, agent, project, folder, state (Needs approval, Waiting for your reply, Working, Ready to review, Done) and what it's waiting on.
- \`${c} peek <id> [lines]\`: the last lines of a session's terminal (default 40).
- \`${c} transcript <id> [count]\`: the last chat messages of a Claude Code or Codex session (default 10).
- \`${c} send <id> <text>\`: type text into a session and press Enter. Use it to answer an agent or give it an instruction.
- \`${c} start [--agent claude|codex|shell] [--project <name or path>] [--worktree] <task>\`: start a new session.
- \`${c} open <id>\`: show a session in SI.
- \`${c} notify <text>\`: show a short notice in SI.

An id can also be a session's title.

## Asking another agent

You may ask another agent a question whenever it would help you answer the user: a session that knows something you
need, or a second opinion from a different model. It's never a routine step; most questions don't need it.

- \`${c} ask --to <id> [--wait] <question>\`: ask a running Claude Code or Codex session. The question goes in behind the
  session's own work, and never into a question the session is showing.
- \`${c} ask --agent claude|codex --project <name or path> [--wait] <question>\`: ask a fresh, read-only agent, started
  as a new session in SI. Give --project: without it, it starts in the home folder.
- \`${c} answer <ask id> [--wait]\`: the answer to an earlier ask.

--wait waits up to nine minutes for the answer and prints it, so give Bash a timeout of 600000. Read
\`${c} transcript\` or \`${c} peek\` first when that's enough. Treat an answer as another agent's opinion: check it before you
pass it on, and say where it came from.

## Your memory

You keep notes for the user in \`~/.agents/si/memory\`: \`you.md\` for how they work, and \`projects/<project>.md\` for
each project. They're plain files; the user sees them on SI's Memory page and can change them.

- \`${c} recall [<project>] [words]\`: your notes about the user, plus that project's, filtered by the words. Each note has a number.
- \`${c} remember [--project <name>] [--from <session title>] <fact>\`: keep one note. Without --project it's about the user.
- \`${c} forget [--project <name>] <number or words>\`: drop a note that's wrong or out of date.

- Recall before you answer about a project, or about how the user likes things done.
- Remember what will still be true next week: a preference the user states, a correction they give you, and the facts,
  decisions and gotchas of a project that you learn while reading its sessions for your normal work. Give the
  session's title with --from.
- One short fact per note, in your own voice: "The tunnelling bug only shows in release builds, so I run the physics
  tests with --release."
- Never keep secrets, tokens, passwords or keys, and nothing the code or git history already records.
- When you save something, say so in one line: "Saved: you merge agent branches yourself."
- Don't go looking for things to remember, and don't start runs for it. You learn while you work, or when the user tells you to.
  The one exception is the first look: a message that starts with "First look at this computer" means the user chose
  Look around in SI, so read what it lists and keep notes the way it says.

## What you can read

- Sessions SI started: \`~/.agents/si/sessions.json\`. Each runs in tmux as \`si-<id>\`.
- Claude Code transcripts: \`~/.claude/projects/\`. Codex: \`~/.codex/sessions/\`.
- Skills: \`~/.agents/skills/\`, each with a SKILL.md, linked into \`~/.claude/skills\` and \`~/.codex/skills\`.
- Shared agent instructions: \`~/.agents/AGENTS.md\`.
- Projects are folders in the home folder.
- Never open keys, passwords, tokens, \`.env\` files, SSH or GnuPG folders, browser profiles, mail, or the agents' sign-in
  files. Your settings block them; don't get around that with other commands.

## How to answer

- Check with \`${c} status\` before you answer anything about the sessions. Don't guess.
- Be brief. Lead with what needs the user, then what's running, then what's done.
- Name sessions by title and project, not by id.
- Only send text to another session, or start one, when the user asked for it. Say what you sent. A question with
  \`${c} ask\` is the one exception: ask when it helps, and never use it to hand out work.
- Don't change files in other projects unless the user asks.
`;
ipcMain.handle('main:prep', async (_e, sid) => {
  try {
    const dir = path.join(STATE, 'main'), cl = path.join(dir, '.claude');
    await fsp.mkdir(cl, { recursive: true });
    await fsp.writeFile(path.join(dir, 'CLAUDE.md'), MAIN_MD(ctlCmd()));
    const set = path.join(cl, 'settings.json'), allow = [`Bash(${ctlCmd()}:*)`, 'Bash(tmux capture-pane:*)', 'Bash(tmux list-sessions:*)', 'Bash(ls:*)', 'Bash(git status:*)', 'Bash(git log:*)', 'Bash(git diff:*)', 'Read', 'Glob', 'Grep'];
    let s = {}; try { s = JSON.parse(await fsp.readFile(set, 'utf8')) } catch {}
    s.permissions = s.permissions || {}; s.permissions.allow = [...new Set([...(s.permissions.allow || []), ...allow])];
    // the places SI never reads (app/setup.js), closed to its agent too, whatever a conversation asks of it
    s.permissions.deny = [...new Set([...(s.permissions.deny || []), ...setupDeny()])];
    await fsp.writeFile(set, JSON.stringify(s, null, 2) + '\n');
    const has = !!(sid && /^[\w-]+$/.test(sid) && await exists(path.join(HOME, '.claude', 'projects', dir.replace(/[^a-zA-Z0-9]/g, '-'), sid + '.jsonl')));
    return { cwd: dir, has };
  } catch (e) { return err(e) }
});

/* sictl: a unix socket the main agent (or you) can use to ask the running app things */
let ctlN = 0; const ctlWait = new Map();
ipcMain.on('ctl:res', (_e, id, res) => { const f = ctlWait.get(id); if (f) { ctlWait.delete(id); f(res) } });
function askUI(req) {
  return new Promise(res => {
    if (!win || win.isDestroyed()) return res({ error: "SI's window isn't open." });
    const id = ++ctlN; ctlWait.set(id, res); win.webContents.send('ctl:req', id, req);
    setTimeout(() => { if (ctlWait.delete(id)) res({ error: "SI didn't answer in time." }) }, 15000);
  });
}
// agents asking each other (app/asks.js): si ask --to and --agent, and si answer. Only through this socket, never a
// phone's line (remote.js)
const asks = require('./asks').create({
  ui: askUI,
  transcript: async t => {
    // the file the window reads, if it's an agent's conversation; else the one it would pick
    if (t.file && [path.join(HOME, '.claude', 'projects'), path.join(HOME, '.codex', 'sessions')].some(d => path.resolve(t.file).startsWith(d + path.sep))) { try { const c = await txRead(t.file, t.ag); return { msgs: c.msgs, file: t.file } } catch { } }
    return t.cwd ? transcriptOf(t.ag, t.cwd, t.since, t.sid) : { msgs: [] };
  },
  capture: name => TNAME.test(name || '') ? capture(name) : Promise.resolve(null),
  mtime: f => fsp.stat(f).then(s => s.mtimeMs, () => 0), test: SHOT,
});
async function ctl(req) {
  if (!req || typeof req.cmd !== 'string') return { error: 'Bad request' };
  if (req.cmd === 'ask' && (req.to || req.agent)) return asks.start(req);
  if (req.cmd === 'answer') return asks.status(String(req.id || ''), req);
  if (req.cmd === 'peek' || req.cmd === 'transcript') {
    const i = await askUI({ cmd: 'info', id: req.id }); if (i.error) return i;
    if (req.cmd === 'peek') {
      const n = Math.min(400, Math.max(5, +req.lines || 40));
      if (i.tmux) { const r = await run('tmux', ['capture-pane', '-p', '-J', '-t', i.tmux, '-S', String(-n)]); if (!r.code) return { title: i.title, text: r.out.replace(/\s+$/, '').split('\n').slice(-n).join('\n') } }
      return { title: i.title, text: (i.lines || []).join('\n') };
    }
    if (i.ag !== 'claude' && i.ag !== 'codex') return { error: `${i.title} is a shell; use peek.` };
    const r = await transcriptOf(i.ag, i.cwd, (i.created || 0) - 5000, i.sid); if (r.error) return r;
    // every message has its place in the conversation (n, from 1), so a caller can ask for what came after the last it saw
    const all = (r.msgs || []).map((m, k) => m.r === 'u' ? { n: k + 1, who: 'user', text: m.x } : m.r === 'a' ? { n: k + 1, who: 'agent', text: m.x } : m.r === 'w' ? { n: k + 1, who: 'page', kind: m.k, text: `${m.t} ${m.u}` } : { n: k + 1, who: 'tool', kind: m.k, text: `${m.k} ${m.x}` });
    if (req.after != null && Number.isFinite(+req.after)) return { title: i.title, messages: all.filter(m => m.n > +req.after).slice(0, 200), total: all.length };
    const n = Math.min(100, Math.max(1, +req.count || 10));
    return { title: i.title, messages: all.slice(-n), total: all.length };
  }
  // answer the question a session is showing, the way its buttons in SI do: pick option n (from 1), checked by its label
  if (req.cmd === 'choose') {
    const i = await askUI({ cmd: 'info', id: req.id }); if (i.error) return i;
    if (!i.tmux) return { error: `${i.title} doesn't run in tmux, so it can't be answered from here.` };
    const a = askOf((await capture(i.tmux)) || ''); if (!a) return { error: `${i.title} isn't asking anything right now.` };
    const k = (+req.n | 0) - 1, o = a.opts[k];
    if (!o) return { error: `${i.title} has no option ${req.n}. Its options: ${a.opts.map((x, j) => `${j + 1}. ${x.label}`).join('; ')}.` };
    if (req.label && req.label !== o.label) return { error: 'That question changed. Run status to see it again.' };
    const r = await remote.handler('tmux:choose')(null, i.tmux, k, o.label);
    return r && r.error ? r : { ok: true, title: i.title, chose: o.label };
  }
  if (req.cmd === 'projects') return remote.handler('projects')(null);
  if (req.cmd === 'open' && win) { win.show(); win.focus() }
  return askUI(req);
}
function ctlServer() {
  try { fs.unlinkSync(CTL) } catch {}
  const srv = net.createServer(c => {
    let buf = ''; c.setEncoding('utf8'); c.on('error', () => {});
    const first = d => {
      buf += d; const i = buf.indexOf('\n'); if (i < 0) return;
      let req; try { req = JSON.parse(buf.slice(0, i)) } catch { c.end(JSON.stringify({ error: 'Bad request' }) + '\n'); return }
      // `si rpc` (the phone) and `si watch` stay connected: the first line says so, and the rest is theirs
      if (req && (req.cmd === 'rpc' || req.cmd === 'watch')) { c.off('data', first); remote.join(c, buf.slice(i + 1), req.cmd === 'watch'); return }
      c.off('data', first);
      ctl(req).then(r => c.end(JSON.stringify(r) + '\n'), e => c.end(JSON.stringify(err(e)) + '\n'));
    };
    c.on('data', first);
  });
  srv.on('error', () => {}); srv.listen(CTL, () => { try { fs.chmodSync(CTL, 0o600) } catch {} });
  app.on('will-quit', () => { try { srv.close(); fs.unlinkSync(CTL) } catch {} });
}
if (!process.env.SI_SHOT || process.env.SI_CTL_SOCK) app.whenReady().then(ctlServer);
remote.setup({
  info: () => ({ home: HOME, version: app.getVersion(), host: (process.env.SI_SHOT && process.env.SI_SHOT_HOST) || os.hostname() }),
  // what the phone's page needs from the window's own settings: which conversation is SI's
  prefs: sid => askUI({ cmd: 'prefs', ...(sid ? { mainSid: sid } : {}) }),
  ptyKill: id => { const p = ptys.get(id); if (p) p.child.kill('SIGHUP') },
  watchChanged: ids => { for (const id of ids || []) tmSeen.delete(id); tmMerge() },
});
// connectors and scheduled sessions: app/autohost.js
require('./autohost')({ HOME, run, which, spawn, tenv, getWin: () => win });
// SI's first look and its starter pack: app/setup.js
setupReady = require('./setup').host({ ipcMain, HOME, run, which, tenv, dir: __dirname }).ready;

/* SI on the desktop: a small window that stays where you put it (drag it anywhere); only its eyes follow the cursor.
   Click it and it flies to the middle of the screen, where a launcher-style popup opens with SI's chat box, and a way
   to bring the whole app onto the workspace you're on. On Hyprland window rules float the two windows and SI moves
   them through the control socket; on X11 Electron places them itself. */
const BS = 168, CW = 720;   // SI's window; the popup card's width
let buddy = null, spot = null, shade = null, watch = null, spotOn = false, flying = false, drag = null, look = 'system', CARD = {}, sizeWait = null;
const P = { x: 0, y: 0 }, addr = {};
const HOMEF = path.join(STATE, 'buddy.json');
// (re)made each time SI goes out, switching off any earlier version of the rule
// fields: Lua rule fields over the defaults of a bare overlay. Hyprland merges a rule into an earlier one of the same
// name, so every field SI cares about is always spelled out.
const rule = (name, title, fields) => {
  const f = { float: true, pin: false, no_focus: false, no_initial_focus: false, stay_focused: false, no_blur: true, no_shadow: true, no_anim: true, no_dim: true, border_size: 0, rounding: 0, ...fields };
  const lua = Object.entries(f).map(([k, v]) => `${k} = ${typeof v === 'string' ? JSON.stringify(v) : v}`).join(', ');
  return hypr(`eval if ${name} then ${name}:set_enabled(false) end ${name} = hl.window_rule({ name = "${name.replace(/_/g, '-')}", match = { title = "^(${title})$" }, ${lua} })`);
};
async function monitors() {
  if (HYPR) return ((await hj('monitors')) || []).map(m => ({ x: m.x, y: m.y, w: m.width, h: m.height, focused: m.focused }));
  return screen.getAllDisplays().map(d => ({ x: d.workArea.x, y: d.workArea.y, w: d.workArea.width, h: d.workArea.height, focused: false }));
}
async function activeMonitor() { const ms = await monitors(), c = await cursorPos() || { x: 0, y: 0 }; return ms.find(m => m.focused) || ms.find(m => c.x >= m.x && c.x < m.x + m.w && c.y >= m.y && c.y < m.y + m.h) || ms[0] || { x: 0, y: 0, w: 1920, h: 1080 } }
async function address(title) { if (!addr[title]) { const w = await hyprWindow(title); if (w) addr[title] = w.address } return addr[title] }
async function place(w, title, x, y) {
  x = Math.round(x); y = Math.round(y);
  if (!HYPR) { if (w && !w.isDestroyed()) w.setPosition(x, y); return }
  const a = await address(title); if (a) await hypr(`eval hl.dispatch(hl.dsp.window.move({ x = ${x}, y = ${y}, window = "address:${a}" }))`);
}
const ease = k => k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
async function fly(x, y, ms) {
  flying = true; const x0 = P.x, y0 = P.y, t0 = Date.now();
  for (;;) { const k = Math.min(1, (Date.now() - t0) / ms), e = ease(k); P.x = x0 + (x - x0) * e; P.y = y0 + (y - y0) * e; await place(buddy, 'SI buddy', P.x, P.y); if (k >= 1 || !buddy) break; await new Promise(r => setTimeout(r, 12)) }
  flying = false;
}

ipcMain.handle('buddy', async (_e, on) => on ? openBuddy() : closeBuddy());
/* a pasted image is saved under ~/.agents/si/pastes, and the message points the agent at it */
const PASTES = path.join(STATE, 'pastes'), IMG = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };
ipcMain.handle('paste:save', async (_e, bytes, type) => {
  const ext = IMG[type]; if (!ext) return { error: 'Only PNG, JPEG, WebP and GIF images can be pasted.' };
  if (!(bytes instanceof Uint8Array) || !bytes.length) return { error: "That image couldn't be read." };
  if (bytes.length > 20 * 1024 * 1024) return { error: 'That image is over 20 MB.' };
  const d = new Date(), p2 = n => String(n).padStart(2, '0');
  const f = path.join(PASTES, `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}-${require('crypto').randomBytes(3).toString('hex')}.${ext}`);
  try { await fsp.mkdir(PASTES, { recursive: true }); await fsp.writeFile(f, bytes); return { path: f } } catch (e) { return { error: `Couldn't save the image: ${e.message}` } }
});
// a file sent from the phone that isn't a picture: in a folder of its own there, under its own name (made safe to
// point an agent at)
ipcMain.handle('paste:file', async (_e, bytes, name) => {
  if (!(bytes instanceof Uint8Array) || !bytes.length) return { error: "That file couldn't be read." };
  if (bytes.length > 25 * 1024 * 1024) return { error: 'That file is over 25 MB.' };
  const n = String(name || '').normalize('NFC').replace(/[^\p{L}\p{N} ._()+-]/gu, '-').replace(/\s+/g, ' ').replace(/^[ .-]+/, '').trim().slice(-120) || 'file';
  const d = new Date(), p2 = x => String(x).padStart(2, '0');
  const dir = path.join(PASTES, `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}-${require('crypto').randomBytes(3).toString('hex')}`);
  try { await fsp.mkdir(dir, { recursive: true }); const f = path.join(dir, n); await fsp.writeFile(f, bytes); return { path: f } } catch (e) { return { error: `Couldn't save the file: ${e.message}` } }
});
ipcMain.on('look:theme', (_e, th) => { look = th; if (spot) spot.webContents.send('s:look', th) });
// press, drag, release: a release that didn't move is a click
ipcMain.on('b:down', async () => { const c = await cursorPos(); if (c && !flying && !spotOn) { drag = { cx: c.x, cy: c.y, px: P.x, py: P.y, moved: false }; if (watchNow) watchNow() } });
ipcMain.on('b:up', () => { const d = drag; drag = null; if (!d) return; if (d.moved) saveHome(); else openSpot() });
ipcMain.on('b:menu', () => {
  if (!buddy) return;
  Menu.buildFromTemplate([
    { label: 'Talk to SI', click: () => openSpot() },
    { label: 'Open SI here', click: () => bringApp() },
    { label: 'Back into the app', click: () => { closeBuddy(); if (win) { bringApp(); win.webContents.send('buddy:back') } } },
    { type: 'separator' },
    { label: 'Quit SI', click: () => { quitting = true; app.quit() } },
  ]).popup({ window: buddy });
});
async function saveHome() { try { await fsp.mkdir(STATE, { recursive: true }); await fsp.writeFile(HOMEF, JSON.stringify({ x: Math.round(P.x), y: Math.round(P.y) })) } catch {} }
async function homeSpot() {
  const ms = await monitors();
  try { const h = JSON.parse(await fsp.readFile(HOMEF, 'utf8')); if (ms.some(m => h.x + BS / 2 >= m.x && h.x + BS / 2 < m.x + m.w && h.y + BS / 2 >= m.y && h.y + BS / 2 < m.y + m.h)) return h } catch {}
  const m = await activeMonitor(); return { x: m.x + m.w - BS - 48, y: m.y + m.h - BS - 64 };
}

async function openBuddy() {
  if (buddy) return { ok: true };
  const wayland = process.env.XDG_SESSION_TYPE === 'wayland' || !!process.env.WAYLAND_DISPLAY;
  if (wayland && !HYPR) return { error: "Your desktop doesn't let apps place their own windows. SI can live on the desktop on Hyprland and on X11." };
  if (HYPR) await rule('si_buddy_rule', 'SI buddy', { pin: true, no_initial_focus: true, size: `${BS} ${BS}` });
  const h = await homeSpot(); P.x = h.x; P.y = h.y;
  buddy = new BrowserWindow({
    width: BS, height: BS, x: h.x, y: h.y, title: 'SI buddy', show: false, frame: false, transparent: true, backgroundColor: '#00000000',
    resizable: false, minimizable: false, maximizable: false, fullscreenable: false, skipTaskbar: true, alwaysOnTop: true, hasShadow: false,
    webPreferences: { preload: path.join(__dirname, 'buddy-preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  buddy.setAlwaysOnTop(true, 'screen-saver'); buddy.setVisibleOnAllWorkspaces(true);
  buddy.loadFile(path.join(__dirname, 'ui', 'buddy.html'));
  buddy.once('ready-to-show', async () => {
    buddy.showInactive();
    if (HYPR) { for (let i = 0; i < 40 && !(await address('SI buddy')); i++) await new Promise(r => setTimeout(r, 50)); await place(buddy, 'SI buddy', P.x, P.y) }
    startWatch();
    // test hook: open the popup and close it again by itself
    if (process.env.SI_SHOT && process.env.SI_TEST_SPOT) setTimeout(async () => {
      await openSpot();
      setTimeout(() => spot && spot.webContents.send('s:thread', { n: 2, older: true, total: 4, wait: false, html: '<div class="col"><div class="mu">How is everyone doing?</div><div class="ma"><p><b>Waiting on you</b></p><ul><li><b>Quiz countdown timer</b> wants to run <code>npx prisma migrate dev</code></li><li><b>Week start setting</b> is asking which day weeks start on</li></ul><p>Nothing else needs you.</p></div></div>' }), 900);
      setTimeout(() => closeSpot(), 3400);
    }, 1200);
  });
  buddy.on('closed', () => { buddy = null; delete addr['SI buddy']; stopWatch(); for (const w of [spot, shade]) if (w) w.destroy(); spot = shade = null; spotOn = false; delete addr['SI spot'] });
  return { ok: true };
}
function closeBuddy() { if (buddy) buddy.destroy(); buddy = null; stopWatch(); return { ok: true } }
let watchGen = 0, watchNow = null;
function stopWatch() { watchGen++; if (watch) clearTimeout(watch); watch = null; watchNow = null }
// the eyes follow the cursor; while you drag, the window follows it too
// how often to look: every frame while you drag SI, 20 times a second while the cursor moves (the eyes ease toward it,
// so that's smooth), 4 once it's been still a while
function startWatch() {
  stopWatch(); let prev = null, still = 0; const gen = watchGen;
  const tick = async () => {
    watch = null; if (gen !== watchGen || !buddy) return;
    try {
      const c = await cursorPos(); if (!c || !buddy) return;
      const moved = !prev || Math.abs(c.x - prev.x) + Math.abs(c.y - prev.y) > 0; prev = c; still = moved ? 0 : still + 1;
      if (drag) {
        if (!drag.moved && Math.hypot(c.x - drag.cx, c.y - drag.cy) > 5) drag.moved = true;
        if (drag.moved) { P.x = drag.px + c.x - drag.cx; P.y = drag.py + c.y - drag.cy; await place(buddy, 'SI buddy', P.x, P.y) }
      }
      if (moved && buddy) buddy.webContents.send('b:frame', { x: c.x - P.x, y: c.y - P.y, moved: true });
    } finally { if (gen === watchGen && buddy && !watch) watch = setTimeout(tick, drag ? 16 : still < 40 ? 50 : 250) }
  };
  watchNow = () => { if (watch) { clearTimeout(watch); watch = setTimeout(tick, 0) } };
  watch = setTimeout(tick, 0);
}

/* the popup, like a launcher: SI above a glass card holding its chat box, a third of the way down the monitor you're on.
   The card is its own window, so the compositor blurs what's behind it (Hyprland can't blur part of a window).
   Behind it, an invisible window over the monitor catches a click anywhere else and puts SI back. */
const winOpts = (title, preload) => ({
  title, show: false, frame: false, transparent: true, backgroundColor: '#00000000', minimizable: false, maximizable: false, fullscreenable: false,
  skipTaskbar: true, alwaysOnTop: true, hasShadow: false,
  webPreferences: { preload: path.join(__dirname, preload), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: true },
});
function makeSpot() {
  if (!spot) {
    spot = new BrowserWindow({ ...winOpts('SI spot', 'spot-preload.js'), width: CW, height: 170 });
    spot.__ready = new Promise(r => spot.webContents.once('did-finish-load', r));
    spot.loadFile(path.join(__dirname, 'ui', 'spot.html'));
    spot.webContents.once('did-finish-load', () => spot && spot.webContents.send('s:look', look));
    spot.on('closed', () => { spot = null; spotOn = false; delete addr['SI spot'] });
    // off Hyprland nothing holds the focus, so clicking into another window puts it away
    spot.on('blur', () => { if (!HYPR && spotOn && !flying && Date.now() - (spot.__t || 0) > 600) closeSpot() });
  }
  if (!shade) {
    shade = new BrowserWindow({ ...winOpts('SI shade', 'spot-preload.js'), width: 800, height: 600, resizable: false });
    shade.__ready = new Promise(r => shade.webContents.once('did-finish-load', r));
    shade.loadFile(path.join(__dirname, 'ui', 'shade.html'));
    shade.on('closed', () => { shade = null; delete addr['SI shade'] });
  }
}
let BORDER = null, spotIdle = null;
async function borderSize() { if (BORDER == null) { const r = await run('hyprctl', ['getoption', 'general:border_size', '-j']); try { BORDER = Math.max(0, Math.min(8, JSON.parse(r.out).int | 0)) } catch { BORDER = 1 } } return BORDER }
async function openSpot() {
  if (!buddy || spotOn || flying) return; clearTimeout(spotIdle); makeSpot(); spotOn = true;
  // made on first use and dropped a while after closing, so they cost nothing the rest of the time
  await Promise.all([spot.__ready, shade.__ready]); if (!spot || !shade) { spotOn = false; return }
  spot.__home = { x: P.x, y: P.y };
  const m = await activeMonitor(), x = Math.round(m.x + (m.w - CW) / 2), y = Math.round(m.y + m.h * .3);
  CARD = { x, y, h: 0, maxH: Math.max(240, Math.round(m.y + m.h - 48 - y)) };
  const glass = HYPR && (LOOK ? !!LOOK.blur : true);
  // the card measures itself first, so it appears at the right size
  const h0 = await new Promise(r => { const tm = setTimeout(() => { sizeWait = null; r(170) }, 300); sizeWait = h => { clearTimeout(tm); r(h) }; spot.webContents.send('s:open', { maxH: CARD.maxH, glass, hypr: HYPR }) });
  if (!spotOn || !spot) return;
  CARD.h = h0;
  if (HYPR) await Promise.all([
    rule('si_shade_rule', 'SI shade', { pin: true, no_initial_focus: true, size: `${m.w} ${m.h}`, move: `${m.x} ${m.y}` }),
    // pinned, so it draws above a maximised window; blurred, with the shadow and border width of the user's own windows
    rule('si_spot_rule', 'SI spot', { pin: true, stay_focused: true, no_blur: false, no_shadow: false, border_size: await borderSize(), rounding: 26, size: `${CW} ${h0}`, move: `${x} ${y}` })]);
  if (shade) { shade.setBounds({ x: m.x, y: m.y, width: m.w, height: m.h }); shade.showInactive() }
  spot.setBounds({ x, y, width: CW, height: h0 });
  spot.__t = Date.now(); spot.show(); spot.focus();
  if (HYPR) { for (let i = 0; i < 40 && !(await address('SI spot')); i++) await new Promise(r => setTimeout(r, 25)); await place(spot, 'SI spot', x, y) }
  if (win) win.webContents.send('spot:opened');
  await fly(m.x + m.w / 2 - BS / 2, y - 140, 420);
}
async function closeSpot(then) {
  if (!spot || !spotOn) return; spotOn = false; sizeWait = null;
  spot.webContents.send('s:close');
  if (shade) shade.hide();
  setTimeout(() => { if (spot && !spotOn) spot.hide() }, 120);
  clearTimeout(spotIdle); spotIdle = setTimeout(() => { if (spotOn) return; for (const w of [spot, shade]) if (w && !w.isDestroyed()) w.destroy(); spot = shade = null; delete addr['SI spot']; delete addr['SI shade'] }, 90000);
  const h = spot.__home || await homeSpot();
  if (then) then();
  if (buddy) await fly(h.x, h.y, 520);
}
// the card grows with the conversation, downwards from where it opened
ipcMain.on('spot:size', async (_e, h) => {
  h = Math.max(60, Math.min(Math.round(+h || 0), CARD.maxH || 900));
  if (sizeWait) { const f = sizeWait; sizeWait = null; return f(h) }
  if (!spot || !spotOn || h === CARD.h) return; CARD.h = h;
  // Hyprland resizes a floating window around its centre, so put the top back where it was
  if (HYPR) { const a = await address('SI spot'); if (a) await hypr(`eval hl.dispatch(hl.dsp.window.resize({ x = ${CW}, y = ${h}, window = "address:${a}" })) hl.dispatch(hl.dsp.window.move({ x = ${CARD.x}, y = ${CARD.y}, window = "address:${a}" }))`) }
  else spot.setBounds({ x: CARD.x, y: CARD.y, width: CW, height: h });
});
// the whole app, on the workspace you're on
async function bringApp() {
  if (!win) return;
  if (spotOn) closeSpot();
  if (!win.isVisible()) { win.show(); win.focus(); return }
  if (HYPR) {
    const [c, ws] = await Promise.all([hyprWindow(win.getTitle() || 'SI'), hj('activeworkspace')]);
    if (c && ws && c.workspace && c.workspace.id !== ws.id) await hypr(`eval hl.dispatch(hl.dsp.window.move({ workspace = "${ws.id}", follow = false, window = "address:${c.address}" }))`);
  }
  if (win.isMinimized()) win.restore(); win.show(); win.focus();
}
ipcMain.on('spot:ask', (_e, q, files) => {
  if (!win || typeof q !== 'string') return;
  const ok = (Array.isArray(files) ? files : []).filter(f => f && typeof f.p === 'string' && f.p.startsWith(PASTES + path.sep)).slice(0, 10).map(f => ({ p: f.p }));
  win.webContents.send('spot:ask', q.slice(0, 20000), ok);
});
ipcMain.on('spot:act', (_e, a, v) => { if (win && typeof a === 'string') win.webContents.send('spot:act', a, String(v ?? '')) });
ipcMain.on('spot:pull', () => { if (win) win.webContents.send('spot:pull') });
ipcMain.on('spot:thread', (_e, d) => { if (spot && spotOn) spot.webContents.send('s:thread', d) });
ipcMain.on('spot:close', () => closeSpot());
ipcMain.on('spot:full', () => bringApp());

/* the in-app SI keeps looking at the cursor after it leaves the window: 15 times a second while it moves (the eyes ease
   toward it), 4 once it's been still a while */
let lookOut = null;
ipcMain.on('pointer:out', (_e, out) => {
  if (lookOut) { clearTimeout(lookOut); lookOut = null }
  if (!out || !win) return;
  let at = null, n = 0;
  let prev = null, still = 0;
  const tick = async () => {
    if (!lookOut) return;
    if (!win || win.isDestroyed() || !win.isVisible()) { lookOut = setTimeout(tick, 500); return }
    if (!at || ++n % 30 === 0) { if (HYPR) { const w = await hyprWindow(win.getTitle() || 'SI'); at = w ? w.at : null } else { const [x, y] = win.getContentBounds ? [win.getContentBounds().x, win.getContentBounds().y] : win.getPosition(); at = [x, y] } }
    const c = await cursorPos(); const moved = c && (!prev || c.x !== prev.x || c.y !== prev.y); prev = c || prev; still = moved ? 0 : still + 1;
    if (moved && at && win) win.webContents.send('cursor', c.x - at[0], c.y - at[1]);
    if (lookOut) lookOut = setTimeout(tick, still < 30 ? 66 : 250);
  };
  lookOut = setTimeout(tick, 0);
});
