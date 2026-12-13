/* Checks for SI's updates on the computer (app/update.js), without Electron:
     node scripts/shots/update_unit.mjs
   A throwaway folder for SI's settings and cache, the stand-in for GitHub (ghstub.mjs) on 127.0.0.1 serving a
   made-up release with a made-up package, its stand-in pkexec, and a clock the checks move by hand. Covers which
   releases count as newer (never older, a draft, a pre-release or an odd tag), how often SI asks, which links it
   follows, what it refuses to install (the wrong checksum, size, package name or version, a foreign redirect), the
   password prompt closed or refused, pacman failing, a good install asking for the restart, and that a phone can't
   start one. Prints one line per check and exits 1 if any failed. */
import { createRequire } from 'module';
import { execFile } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { start } from './ghstub.mjs';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const U = require(path.join(ROOT, 'app/update.js'));
const remote = require(path.join(ROOT, 'app/remote.js'));

const R = [];
const check = (name, ok, more) => { R.push(ok); console.log((ok ? 'ok   ' : 'FAIL ') + name + (!ok && more !== undefined ? ' ' + JSON.stringify(more) : '')) };
const T = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'si-update-unit-'));
const run = (cmd, args, opts = {}) => new Promise(res => execFile(cmd, args, { timeout: 15000, maxBuffer: 32 << 20, ...opts }, (e, out, err) => res({ code: e ? (e.code ?? 1) : 0, out: String(out || ''), err: String(err || '') })));
const version = JSON.parse(fs.readFileSync(path.join(ROOT, 'app/package.json'), 'utf8')).version;
const g = await start(path.join(T, 'gh'), version);
const MIN = 60e3, HOUR = 60 * MIN;
let clock = Date.parse('2026-12-12T09:00:00Z');
const told = []; let restarts = 0;
const make = (o = {}) => U({ version, installed: true, dir: path.join(T, 'conf'), cache: path.join(T, 'cache'), api: g.origin, pkexec: g.pkexec, run, tell: s => told.push(s), restart: () => restarts++, now: () => clock, ...o });
const hits = () => g.lines('hits.jsonl').filter(h => h.path.endsWith('/releases/latest')).length;
const calls = () => g.lines('pkexec.jsonl');
const left = () => { try { return fs.readdirSync(path.join(T, 'cache/si')).filter(n => n.startsWith('update-')) } catch { return [] } };
const err = s => s.error && s.error.text || '';

/* versions */
check('a newer version is newer, the same and older ones are not', U.compare('0.4.2', '0.4.1') === 1 && U.compare('0.4.1', '0.4.1') === 0 && U.compare('0.4.0', '0.4.1') === -1 && U.compare('0.10.0', '0.9.9') === 1 && U.compare('1.0.0', '0.99.99') === 1);
check('anything that is not a plain version compares as nothing', U.compare('0.4.2-rc.1', '0.4.1') === null && U.compare('v0.4.2', '0.4.1') === null && U.compare('', '0.4.1') === null);
const rel = (tag, more = {}) => ({ tag_name: tag, assets: [{ name: `si-${tag.slice(1)}-1-any.pkg.tar.zst`, size: 10, digest: 'sha256:' + 'a'.repeat(64), browser_download_url: `https://github.com/${U.REPO}/releases/download/${tag}/si-${tag.slice(1)}-1-any.pkg.tar.zst` }], ...more });
const p1 = U.pick(rel('v0.4.2'), 'https://github.com');
check('a release offers its version, its page and its package', p1.version === '0.4.2' && p1.page === `https://github.com/${U.REPO}/releases/tag/v0.4.2` && p1.pkg.name === 'si-0.4.2-1-any.pkg.tar.zst' && p1.pkg.rel === '1', p1);
check('a pre-release, a draft or an odd tag offers nothing', [rel('v0.4.2', { prerelease: true }), rel('v0.4.2', { draft: true }), rel('v0.4.2-rc.1'), rel('0.4.2'), rel('v0.4'), { tag_name: 'v0.4.2', assets: 'x' }].every(r => { const p = U.pick(r, 'https://github.com'); return p === null || !p.pkg }));
check('another package in the release is not taken for SI', U.pick({ tag_name: 'v0.4.2', assets: [{ name: 'sx-0.4.2-1-any.pkg.tar.zst' }, { name: 'si-0.4.1-1-any.pkg.tar.zst' }, { name: 'si-phone-0.1.5-arm64.apk' }] }, 'https://github.com').pkg === null);

/* links */
const yes = ['https://api.github.com/repos/x', 'https://github.com/x', 'https://objects.githubusercontent.com/x', 'https://release-assets.githubusercontent.com/x?sig=1', 'https://github.com:443/x'];
const no = ['http://github.com/x', 'http://api.github.com/x', 'https://github.com:8443/x', 'https://github.com.example.com/x', 'https://example.com/x', 'https://user:pw@github.com/x', 'https://raw.githubusercontent.com/x', 'file:///etc/passwd', 'not a url'];
check('only https to GitHub’s own hosts is followed', yes.every(u => U.trusted(u)) && no.every(u => !U.trusted(u)), { yes: yes.filter(u => !U.trusted(u)), no: no.filter(u => U.trusted(u)) });
check('with a stand-in, only the stand-in', U.trusted(g.origin + '/x', g.origin) && !U.trusted('https://github.com/x', g.origin) && !U.trusted('http://localhost:' + new URL(g.origin).port + '/x', g.origin));
let threw = false; try { make({ api: 'http://example.com' }) } catch { threw = true }
check('a stand-in for GitHub must be on this computer', threw);

/* asking GitHub */
g.set('same');
const A = make();
check('before the first look it knows only its own version', A.state().version === version && A.state().newer === false && A.state().checked === null && hits() === 0);
let s = await A.check('start');
check('the same version: up to date', s.newer === false && s.latest === null && !s.error && s.checked === clock && hits() === 1, s);
check('it asks as SI-updater, with no account', g.lines('hits.jsonl')[0].ua === 'SI-updater');
for (let i = 0; i < 50; i++) A.state();
check('reading the state never asks GitHub', hits() === 1);
s = await A.check('now');
check('Check now within a minute answers from what it knows', hits() === 1 && s.newer === false);
// each from a start of its own: six looks in a few minutes would reach the hourly cap (checked below)
for (const [k, why] of [['older', 'an older one'], ['pre', 'a newer pre-release'], ['draft', 'a newer draft'], ['rc', 'a newer one tagged -rc.1'], ['none', 'no release at all']]) {
  g.set(k); clock += MIN + 1; const n = hits(); s = await make().check('now');
  check(`${why}: not offered`, hits() === n + 1 && s.newer === false && !s.error, s);
}
g.set('newer'); clock += MIN + 1; s = await A.check('now');
check('a newer release: offered, with its version', s.newer === true && s.latest.version === g.newer && s.latest.tag === 'v' + g.newer && s.canInstall === true && !s.error, s);
check('its release page is GitHub’s, built from the tag', A.page() === `${g.origin}/${U.REPO}/releases/tag/v${g.newer}`);
check('the window is told what changed', told.some(x => x.state === 'checking') && told.at(-1).newer === true);

/* how often */
let n = hits(); const t0 = clock;
clock = t0 + 30 * MIN; await A.check('start'); await A.check('tick');
check('a start or the timer half an hour later: no request', hits() === n);
clock = t0 + 5 * HOUR; await A.check('tick');
check('the timer after five hours: still no request', hits() === n);
clock = t0 + 6 * HOUR; s = await A.check('tick');
const last = g.lines('hits.jsonl').at(-1);
check('after six hours the timer asks again, with the ETag, and GitHub’s "not changed" keeps what it knew', hits() === n + 1 && last.inm === true && s.newer === true && s.latest.version === g.newer, { last, s });
const B = make();
check('a new start reads what it knew', B.state().newer === true && B.state().checked === clock);
clock += 10 * MIN; await B.check('start');
check('and asks nothing when it looked less than an hour ago', hits() === n + 1);
clock += HOUR; await B.check('start');
check('a start an hour after the last look asks again', hits() === n + 2);
// whatever asks, never more than six an hour
n = hits(); const C = make();
for (let i = 0; i < 12; i++) { clock += MIN + 1; await C.check('now') }
check(`Check now every minute for twelve minutes: ${U.limits.CAP} requests`, hits() - n === U.limits.CAP, hits() - n);
clock += HOUR; await C.check('now');
check('an hour later it may ask again', hits() - n === U.limits.CAP + 1);
clock += HOUR + 1; n = hits(); const E = make(); await Promise.all([E.check('now'), E.check('now'), E.check('start')]);
check('looks at the same moment share one request', hits() === n + 1, hits() - n);

/* GitHub saying no */
g.set('limited'); clock += HOUR; n = hits(); s = await C.check('now');
check('the hourly limit used up: said plainly', /limiting how often/.test(err(s)) && s.state === 'idle', s);
clock += 2 * MIN; await C.check('now');
check('and SI waits until GitHub says it may ask again', hits() === n + 1);
g.set('broken'); const D = make({ dir: path.join(T, 'conf-broken') }); clock += HOUR; n = hits(); s = await D.check('start');
check('GitHub failing: said plainly', /GitHub answered 500/.test(err(s)) && hits() === n + 1, s);
clock += 10 * MIN; await D.check('tick');
check('after a look that failed, the timer waits half an hour', hits() === n + 1);
clock += 21 * MIN; await D.check('tick');
check('and then tries again', hits() === n + 2);
const off = make({ api: 'http://127.0.0.1:9', dir: path.join(T, 'conf-off') }); s = await off.check('start');
check('no network: said plainly', err(s) === 'SI couldn’t reach GitHub. Check the connection and try again.' && s.error.when === 'check', s);

/* installing */
const fresh = async (k, o = {}) => { g.set(k); clock += 2 * HOUR; const X = make({ dir: path.join(T, 'conf-' + k + Math.random()), ...o }); await X.check('now'); return X };
const refused = async (k, re, o) => {
  const X = await fresh(k, o), c0 = calls().length; restarts = 0;
  const s = await X.install();
  return { ok: re.test(err(s)) && s.error.when === 'install' && calls().length === c0 && restarts === 0 && !left().length && s.state === 'idle', s };
};
let r;
r = await refused('newer', /from source here: update it with git pull/, { installed: false }); check('from source: Update says git pull, and installs nothing', r.ok, r.s);
r = await refused('newer', /only through SI_PKEXEC/, { pkexec: null }); check('a test run without a stand-in pkexec installs nothing', r.ok, r.s);
r = await refused('same', /no newer SI/); check('nothing newer: nothing to install', r.ok, r.s);
r = await refused('baddigest', /didn’t match GitHub’s checksum/); check('the API’s checksum does not match the download: refused', r.ok, r.s);
r = await refused('tampered', /didn’t match GitHub’s checksum/); check('the download changed on the way: refused', r.ok, r.s);
r = await refused('nodigest', /no checksum/); check('no checksum from GitHub: refused', r.ok, r.s);
r = await refused('badsize', /wasn’t the size GitHub gave/); check('the download is not the size GitHub gave: refused', r.ok, r.s);
r = await refused('wrongname', new RegExp(`isn’t SI ${g.newer.replace(/\./g, '\\.')}’s package`)); check('a package named si-… whose .PKGINFO says another name: refused', r.ok, r.s);
r = await refused('wrongver', /isn’t SI .*’s package/); check('a package whose .PKGINFO has another version: refused', r.ok, r.s);
r = await refused('foreign', /somewhere SI doesn’t trust/); check('a redirect to another host: refused, and that host never reached', r.ok && g.lines('foreign.jsonl').length === 0, r.s);
r = await refused('newer', /pkexec isn’t installed/, { pkexec: path.join(T, 'no-such-pkexec') }); check('no pkexec: said plainly', r.ok, r.s);

const viaPkexec = async (mode) => { g.mode(mode); const X = await fresh('newer'); const c0 = calls().length; restarts = 0; told.length = 0; const s = await X.install(); return { X, s, c: calls().slice(c0), states: told.map(x => x.state) } };
r = await viaPkexec('cancel');
const c = r.c[0] || {}, f = c.args?.[3] || '';
check('Update runs pkexec pacman -U --noconfirm on the downloaded file, once', r.c.length === 1 && c.args.length === 4 && c.args[0] === '/usr/bin/pacman' && c.args[1] === '-U' && c.args[2] === '--noconfirm', c);
check('the file is the verified package, in a fresh folder closed to others under the cache', c.sha256 === g.sha.good && c.dir_mode === '0o700' && f.startsWith(path.join(T, 'cache/si/update-')) && f.endsWith(`/si-${g.newer}-1-any.pkg.tar.zst`), c);
check('the password prompt closed: said plainly, nothing changes, and the download is gone', err(r.s) === 'The password prompt was closed, so nothing changed.' && restarts === 0 && !left().length, r.s);
check('the window saw it download, check and install', ['downloading', 'verifying', 'installing'].every(k => r.states.includes(k)) && r.states.indexOf('downloading') < r.states.indexOf('verifying') && r.states.at(-1) === 'idle', r.states);
r = await viaPkexec('deny'); check('the password refused: said plainly', /didn’t allow it/.test(err(r.s)) && restarts === 0, r.s);
r = await viaPkexec('noagent'); check('no polkit agent to ask: said plainly', /no polkit agent is running/.test(err(r.s)) && restarts === 0, r.s);
r = await viaPkexec('fail'); check('pacman failing: its last error, plainly', err(r.s) === 'pacman couldn’t install it: failed to commit transaction (conflicting files).' && restarts === 0 && !left().length, r.s);
r = await viaPkexec('ok');
check('installed: SI asks to restart, once', r.s.state === 'restarting' && restarts === 1 && !r.s.error && r.states.at(-1) === 'restarting', r.s);
check('and the download is gone', !left().length);
n = hits(); const c1 = calls().length; clock += 2 * HOUR; await r.X.install(); await r.X.check('now');
check('nothing is checked or installed again while it restarts', restarts === 1 && calls().length === c1 && hits() === n && r.X.state().state === 'restarting');

/* left behind, and what's kept */
fs.mkdirSync(path.join(T, 'cache/si/update-old'), { recursive: true }); fs.writeFileSync(path.join(T, 'cache/si/update-old/x.pkg.tar.zst'), 'x');
await make().tidy();
check('a download an earlier SI left behind is cleared away', !left().length);
check('what SI keeps about updates is readable only by you', (fs.statSync(path.join(T, 'conf/update.json')).mode & 0o777) === 0o600 && (fs.statSync(path.join(T, 'cache/si')).mode & 0o777) === 0o700);

/* the phone */
check('a phone may read whether there is an update', remote.allowed('update:get'));
check('a phone may not check, download, install or open the release page', ['update:check', 'update:install', 'update:open', 'update:download', 'update:anything'].every(k => !remote.allowed(k)));

g.close();
fs.rmSync(T, { recursive: true, force: true });
console.log(R.every(Boolean) ? 'all passed' : `${R.filter(x => !x).length} failed`);
process.exit(R.every(Boolean) ? 0 : 1);
