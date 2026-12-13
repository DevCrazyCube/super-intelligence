// Updates: SI asks GitHub for its latest release when it starts and every few hours, and Settings says when a newer
// one is out. Update downloads the release's Arch package into a fresh folder of its own under ~/.cache/si, checks it
// against what GitHub's API says about it (its size and sha256), and that it really is SI's package at that version
// (its .PKGINFO, not its name), then installs it with `pkexec pacman -U`: polkit asks for the password in a dialog of
// its own, so SI never sees it. Then SI restarts; sessions live in tmux, so they keep running.
//
// Only https, and only to GitHub: the API at api.github.com, the download at github.com, and the two hosts GitHub sends
// a download on to; a redirect anywhere else stops it. Releases aren't signed, so this trusts GitHub's checksum over
// TLS. Only a newer release is ever offered: never an older one, a draft or a pre-release.
//
// No Electron in here, so scripts/shots/update_unit.mjs runs it in plain Node against a stand-in for GitHub
// (scripts/shots/ghstub.mjs). main.js gives it the real system.
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const http = require('http');
const https = require('https');
const crypto = require('crypto');

const REPO = 'DevCrazyCube/super-intelligence';
const GITHUB = { api: 'https://api.github.com', web: 'https://github.com' };
// where a download may go: the API, the release's page on github.com, and where github.com sends its files
const HOSTS = new Set(['api.github.com', 'github.com', 'objects.githubusercontent.com', 'release-assets.githubusercontent.com']);
const HOUR = 3600e3;
// how often: when SI starts (unless it looked in the last hour, so restarts don't add up), every six hours after
// that, and Check now at most once a minute; after a look that failed, the timer tries again in half an hour. Never
// more than six requests an hour, whatever asks: GitHub allows sixty an hour without an account, for everything on
// this network together
const START = HOUR, EVERY = 6 * HOUR, AGAIN = 60e3, RETRY = 30 * 60e3, CAP = 6, TICK = 10 * 60e3;
const MAX = 512 << 20;

const TAG = /^v(\d{1,4})\.(\d{1,4})\.(\d{1,4})$/;
const parse = v => { const m = /^(\d{1,4})\.(\d{1,4})\.(\d{1,4})$/.exec(String(v || '')); return m ? m.slice(1).map(Number) : null };
// 1 if a is newer than b, -1 if older, 0 if the same; null if either isn't a plain version
function compare(a, b) {
  const x = parse(a), y = parse(b); if (!x || !y) return null;
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i] ? 1 : -1;
  return 0;
}

// a link SI may follow: https to GitHub's own hosts, on the standard port, with nothing hidden in it. A stand-in for
// tests (origin) is the only other place, and only on this computer
function trusted(u, origin) {
  let x; try { x = u instanceof URL ? u : new URL(u) } catch { return false }
  if (x.username || x.password) return false;
  if (origin) return x.origin === origin;
  return x.protocol === 'https:' && !x.port && HOSTS.has(x.hostname);
}

// what a release offers: its version, its page, and its Arch package, if it has one. A draft, a pre-release, or a tag
// that isn't a plain vX.Y.Z offers nothing
function pick(rel, web) {
  if (!rel || typeof rel !== 'object' || rel.draft || rel.prerelease) return null;
  const tag = String(rel.tag_name || ''), m = TAG.exec(tag); if (!m) return null;
  const version = m.slice(1).map(Number).join('.');
  const name = new RegExp(`^si-${version.replace(/\./g, '\\.')}-(\\d{1,3})-any\\.pkg\\.tar\\.zst$`);
  const a = (Array.isArray(rel.assets) ? rel.assets : []).find(x => x && typeof x.name === 'string' && name.test(x.name));
  const pkg = a ? { name: a.name, rel: name.exec(a.name)[1], url: String(a.browser_download_url || ''), size: a.size, digest: String(a.digest || '') } : null;
  return { tag, version, page: `${web}/${REPO}/releases/tag/${tag}`, pkg };
}

// .PKGINFO's fields, as pacman writes them: "key = value", one a line
function pkginfo(text) {
  const o = {};
  for (const l of String(text).split('\n')) { const m = /^([a-z]+) = (.*)$/.exec(l.trim()); if (m && !(m[1] in o)) o[m[1]] = m[2] }
  return o;
}

const strip = s => String(s || '').replace(/\x1b\[[0-9;]*[A-Za-z]/g, '');
// what to show of pacman's output: its last error, or else its last line
function lastLine(out) {
  const ls = strip(out).split('\n').map(l => l.trim()).filter(Boolean);
  return [...ls].reverse().find(l => /^error:/i.test(l)) || ls.at(-1) || '';
}

class Stop extends Error { }
const stop = m => { throw new Stop(m) };
const NET = /^(ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ECONNRESET|ETIMEDOUT|ENETUNREACH|EHOSTUNREACH|EPIPE|ECONNABORTED)$/;
const OFFLINE = "SI couldn’t reach GitHub. Check the connection and try again.";
const FOREIGN = 'GitHub sent the download somewhere SI doesn’t trust, so it stopped.';

module.exports = function updates({
  version, installed, dir, cache, api = null, pkexec = 'pkexec', pacman = '/usr/bin/pacman', bsdtar = 'bsdtar', tar = 'tar',
  run, tell = () => { }, restart = () => { }, log = () => { }, now = Date.now,
}) {
  // a stand-in for GitHub serves the API and the downloads from one place on this computer
  let origin = null;
  if (api) { const u = new URL(api); if (!/^(127\.0\.0\.1|localhost|\[::1\])$/.test(u.hostname)) throw new Error('A stand-in for GitHub must be on this computer'); origin = u.origin }
  const API = origin || GITHUB.api, WEB = origin || GITHUB.web;
  const FILE = path.join(dir, 'update.json'), ROOT = path.join(cache, 'si');

  // what lasts across a start: when SI last asked, what GitHub said, and its ETag (asking again with it costs nothing
  // off the hourly limit when nothing changed)
  let kept = { checked: 0, etag: null, latest: null };
  try { const o = JSON.parse(fs.readFileSync(FILE, 'utf8')); if (o && typeof o === 'object') kept = { ...kept, ...o } } catch { }
  const save = () => fsp.mkdir(dir, { recursive: true, mode: 0o700 }).then(() => fsp.writeFile(FILE, JSON.stringify(kept, null, 2), { mode: 0o600 })).catch(() => { });
  // the latest release is only ever trusted as GitHub's own answer: what was kept is checked again
  if (kept.latest && !(kept.latest.version && compare(kept.latest.version, '0.0.0') !== null)) kept.latest = null;

  let st = 'idle', error = null, progress = null, checking = null, timer = null, limited = 0, tried = -Infinity;
  const hits = [];
  const newer = () => !!(kept.latest && compare(kept.latest.version, version) === 1);
  function state() {
    const L = newer() ? kept.latest : null;
    return { version, installed: !!installed, state: st, checked: kept.checked || null, newer: !!L, latest: L ? { version: L.version, tag: L.tag } : null, canInstall: !!(L && L.pkg && installed), error, progress };
  }
  const set = (s, more = {}) => { st = s; if ('error' in more) error = more.error; if ('progress' in more) progress = more.progress; tell(state()) };

  // one GET, following redirects only to trusted places; resolves with the response
  function get(url, headers, hops = 0) {
    return new Promise((res, rej) => {
      let u; try { u = new URL(url) } catch { return rej(new Stop(FOREIGN)) }
      if (!trusted(u, origin)) return rej(new Stop(FOREIGN));
      const req = (u.protocol === 'https:' ? https : http).get(u, { headers: { 'user-agent': 'SI-updater', ...headers }, timeout: 20000 }, r => {
        if ([301, 302, 303, 307, 308].includes(r.statusCode)) {
          r.resume();
          if (hops >= 5) return rej(new Stop('GitHub sent the download around too many times, so SI stopped.'));
          let next; try { next = new URL(r.headers.location || '', u) } catch { return rej(new Stop(FOREIGN)) }
          return res(get(next.href, headers, hops + 1));
        }
        res(r);
      });
      req.on('timeout', () => req.destroy(Object.assign(new Error('timed out'), { code: 'ETIMEDOUT' })));
      req.on('error', rej);
    });
  }
  const said = e => e instanceof Stop ? e.message : NET.test(e && e.code || '') ? OFFLINE : `Something went wrong: ${e && e.message || e}`;
  const body = (r, max) => new Promise((res, rej) => { const b = []; let n = 0; r.on('data', d => { n += d.length; if (n > max) { r.destroy(); rej(new Stop('GitHub answered with more than SI expected.')) } else b.push(d) }); r.on('end', () => res(Buffer.concat(b).toString('utf8'))); r.on('error', rej) });

  // why: 'start' (SI just started), 'tick' (the timer), 'now' (Check now). Answers from what's known when it's too soon
  async function check(why = 'tick') {
    if (checking) return checking;
    if (st !== 'idle') return state();
    const t = now(), since = t - (kept.checked || 0), last = t - tried;
    if (since >= 0 && since < (why === 'now' ? AGAIN : why === 'start' ? START : EVERY)) return state();
    if (last >= 0 && last < (why === 'now' ? AGAIN : RETRY)) return state();
    while (hits.length && t - hits[0] >= HOUR) hits.shift();
    if (hits.length >= CAP || t < limited) return state();
    hits.push(t); tried = t;
    checking = (async () => {
      set('checking', { error: null });
      try {
        const r = await get(`${API}/repos/${REPO}/releases/latest`, { accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', ...(kept.etag ? { 'if-none-match': kept.etag } : {}) });
        if (r.statusCode === 304) { r.resume(); kept.checked = now() }
        else if (r.statusCode === 404) { r.resume(); kept.latest = null; kept.etag = null; kept.checked = now() }
        else if (r.statusCode === 200) { const j = JSON.parse(await body(r, 4 << 20)); kept.latest = pick(j, WEB); kept.etag = r.headers.etag || null; kept.checked = now() }
        else {
          r.resume();
          if ((r.statusCode === 403 || r.statusCode === 429) && r.headers['x-ratelimit-remaining'] === '0') {
            // GitHub says when, by its clock: wait that long (a minute to an hour) from now
            limited = now() + Math.max(60e3, Math.min(HOUR, (+r.headers['x-ratelimit-reset'] * 1000 || 0) - Date.now()));
            stop('GitHub is limiting how often SI may ask. It tries again later.');
          }
          stop(`GitHub answered ${r.statusCode}. SI tries again later.`);
        }
        await save();
        set('idle', { error: null });
        log('checked', state().latest ? `newer: ${kept.latest.version}` : 'up to date');
      } catch (e) { await save(); set('idle', { error: { when: 'check', text: said(e) } }) }
      finally { checking = null }
      return state();
    })();
    return checking;
  }

  // the package's own idea of what it is, read from the archive without unpacking it
  async function readInfo(file) {
    let r = await run(bsdtar, ['-xOf', file, '.PKGINFO']);
    if (r.code) r = await run(tar, ['--zstd', '-xOf', file, '.PKGINFO']);
    return r.code ? null : pkginfo(r.out);
  }

  async function fetchTo(url, file, size, sha) {
    const r = await get(url, { accept: 'application/octet-stream' });
    if (r.statusCode !== 200) { r.resume(); stop(`GitHub answered ${r.statusCode} for the download. Try again later.`) }
    const h = crypto.createHash('sha256'), out = fs.createWriteStream(file, { mode: 0o600, flags: 'wx' });
    let n = 0, shown = -1;
    await new Promise((res, rej) => {
      const fail = e => { r.destroy(); out.destroy(); rej(e) };
      r.on('data', d => {
        n += d.length;
        if (n > size) return fail(new Stop("The download wasn’t the size GitHub gave, so SI didn’t install it."));
        h.update(d);
        if (!out.write(d)) { r.pause(); out.once('drain', () => r.resume()) }
        const p = Math.floor(100 * n / size); if (p !== shown) { shown = p; set('downloading', { progress: n / size }) }
      });
      r.on('end', () => out.end(res)); r.on('error', fail); r.on('aborted', () => fail(Object.assign(new Error('aborted'), { code: 'ECONNRESET' }))); out.on('error', fail);
    });
    if (n !== size) stop("The download wasn’t the size GitHub gave, so SI didn’t install it.");
    if (h.digest('hex') !== sha) stop("The download didn’t match GitHub’s checksum, so SI didn’t install it.");
  }

  async function install() {
    if (st !== 'idle' || checking) return state();
    const L = kept.latest, fail = text => { set('idle', { error: { when: 'install', text }, progress: null }); return state() };
    if (!installed) return fail('SI runs from source here: update it with git pull.');
    if (!newer()) return fail('There’s no newer SI to install.');
    if (!pkexec) return fail('A test run installs only through SI_PKEXEC.');
    const p = L.pkg;
    if (!p) return fail('This release has no Arch package. Install it from the release page.');
    // the link must be the release's own file on GitHub, and GitHub must have given its checksum and size
    if (p.url !== `${WEB}/${REPO}/releases/download/${L.tag}/${p.name}`) return fail(FOREIGN);
    const m = /^sha256:([0-9a-f]{64})$/.exec(p.digest);
    if (!m) return fail('GitHub gave no checksum for the package, so SI won’t install it.');
    if (!Number.isInteger(p.size) || p.size <= 0 || p.size > MAX) return fail('GitHub gave no size for the package, so SI won’t install it.');
    let folder = null;
    try {
      set('downloading', { error: null, progress: 0 });
      // a folder of its own, closed to everyone else, made fresh for this one download
      await fsp.mkdir(ROOT, { recursive: true, mode: 0o700 });
      await fsp.chmod(ROOT, 0o700);
      folder = await fsp.mkdtemp(path.join(ROOT, 'update-'));
      await fsp.chmod(folder, 0o700);
      const file = path.join(folder, p.name);
      await fetchTo(p.url, file, p.size, m[1]);
      set('verifying', { progress: null });
      const info = await readInfo(file);
      if (!info) stop("The download isn’t an Arch package, so SI didn’t install it.");
      if (info.pkgname !== 'si' || info.pkgver !== `${L.version}-${p.rel}`) stop(`The download isn’t SI ${L.version}’s package, so SI didn’t install it.`);
      set('installing');
      log('installing', L.version);
      const r = await run(pkexec, [pacman, '-U', '--noconfirm', file], { timeout: 15 * 60e3 });
      if (r.code === 'ENOENT') stop('pkexec isn’t installed (it comes with polkit), so SI can’t ask for the password.');
      if (r.code === 126) stop('The password prompt was closed, so nothing changed.');
      if (r.code === 127) stop(/no authentication agent/i.test(r.err + r.out) ? 'No password prompt could open: no polkit agent is running on this desktop. Nothing changed.' : 'Your computer didn’t allow it: the password wasn’t accepted, or this account may not install packages. Nothing changed.');
      if (r.code) { const why = lastLine(r.err + '\n' + r.out).replace(/^error:\s*/i, '').replace(/[.\s]+$/, ''); stop(`pacman couldn’t install it: ${why || `it stopped with code ${r.code}`}.`) }
      set('restarting');
      log('installed', L.version);
      restart();
      return state();
    } catch (e) { return fail(said(e)) }
    finally { if (folder) await fsp.rm(folder, { recursive: true, force: true }).catch(() => { }) }
  }

  // downloads an earlier SI left behind (it stopped halfway, say)
  async function tidy() {
    let names = []; try { names = await fsp.readdir(ROOT) } catch { return }
    for (const n of names) if (/^update-/.test(n)) await fsp.rm(path.join(ROOT, n), { recursive: true, force: true }).catch(() => { });
  }

  // the first look a little after SI starts, then a look every ten minutes at whether six hours have gone by (a timer
  // of six hours would drift while the computer sleeps)
  function start(delay = 15000) {
    tidy();
    timer = setTimeout(() => { check('start').catch(() => { }); timer = setInterval(() => check('tick').catch(() => { }), TICK); timer.unref?.() }, delay);
    timer.unref?.();
  }
  function quit() { clearTimeout(timer); clearInterval(timer); timer = null }
  const page = () => newer() ? kept.latest.page : null;

  return { state, check, install, start, quit, page, tidy };
};
Object.assign(module.exports, { compare, trusted, pick, pkginfo, lastLine, REPO, HOSTS, limits: { START, EVERY, AGAIN, RETRY, CAP } });
