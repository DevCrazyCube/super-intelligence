/* Checks for the connectors and scheduled sessions modules (app/connectors.js, app/automations.js), without Electron:
     node scripts/shots/auto_unit.mjs
   Everything happens in a throwaway home. The agents' CLIs are the stand-ins in clis.py, which change made-up config
   files the way the real ones would; systemd is a function that writes down what it was asked. Prints one line per
   check and exits 1 if any failed. */
import { createRequire } from 'module';
import { spawn, execFile, execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const Conn = require(path.join(ROOT, 'app/connectors.js'));
const Auto = require(path.join(ROOT, 'app/automations.js'));
const CLIS = path.join(ROOT, 'scripts/shots/clis.py');

const T = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'si-auto-unit-'));
const HOME = path.join(T, 'home'); fs.mkdirSync(HOME);
const CALLS = path.join(T, 'calls.jsonl');
// the stand-ins get an empty environment of their own: this home, and nothing of yours
const env = extra => ({ HOME, PATH: '/usr/bin:/bin', LANG: 'C.UTF-8', SI_CALLS: CALLS, ...extra });
let loginEnv = {};
const exec = (cmd, args, o = {}) => new Promise(res => execFile('python3', ['-I', CLIS, cmd, ...args], { env: env(loginEnv), timeout: o.timeout || 20000 }, (e, out, err) => res({ code: e ? (e.code ?? 1) : 0, out: String(out), err: String(err) })));
const spawnIt = (cmd, args, o) => spawn('python3', ['-I', CLIS, cmd, ...args], { ...o, env: env(loginEnv) });
const which = async c => c !== 'gemini' || !process.env.NO_GEMINI;
const calls = () => fs.existsSync(CALLS) ? fs.readFileSync(CALLS, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l)) : [];
const clear = () => fs.rmSync(CALLS, { force: true });
const read = p => fs.readFileSync(path.join(HOME, p), 'utf8');

const fails = []; let n = 0;
const ok = (k, v, seen) => { n++; if (v) console.log('ok  ', k); else { fails.push(k); console.log('FAIL', k, seen === undefined ? '' : JSON.stringify(seen)) } };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* connectors */
const C = Conn.create({ home: HOME, exec, which, spawn: spawnIt });
let L = await C.list();
ok('conn-empty', L.items.length === 0 && L.more.map(x => x.key).join() === 'github,sentry,linear,slack,supabase' && L.account.length === 3, L);
ok('conn-tools', eq(L.tools, { claude: true, codex: true, gemini: true }), L.tools);
ok('conn-no-files-yet', !fs.existsSync(path.join(HOME, '.agents/connectors.json')) && !fs.existsSync(path.join(HOME, '.claude.json')));

let r = await C.add('github', ['claude', 'codex', 'gemini']);
const gh = 'https://api.githubcopilot.com/mcp/';
ok('add-ok', r.ok, r);
ok('add-claude-args', calls().some(c => c.cmd === 'claude' && eq(c.args, ['mcp', 'add', '-s', 'user', '-t', 'http', 'github', gh])), calls());
ok('add-codex-args', calls().some(c => c.cmd === 'codex' && eq(c.args, ['mcp', 'add', 'github', '--url', gh])));
ok('add-gemini-args', calls().some(c => c.cmd === 'gemini' && eq(c.args, ['mcp', 'add', '-s', 'user', '-t', 'http', 'github', gh])));
ok('add-no-health-checks', !calls().some(c => c.args.includes('list') || c.args.includes('get')));
L = await C.list(); let g = L.items.find(x => x.key === 'github');
ok('add-needs-sign-in', g && eq(g.agents, { claude: 'in', codex: 'in', gemini: 'in' }), g);
ok('add-off-the-more-list', !L.more.some(x => x.key === 'github'));
ok('add-listed', JSON.parse(read('.agents/connectors.json')).connectors.github.url === gh);

clear(); r = await C.add({ name: 'notes', cmd: ['npx', '-y', 'notes-mcp'], title: 'Notes' }, ['claude', 'gemini']);
ok('add-command', r.ok && calls().some(c => c.cmd === 'claude' && eq(c.args, ['mcp', 'add', '-s', 'user', 'notes', '--', 'npx', '-y', 'notes-mcp'])) && calls().some(c => c.cmd === 'gemini' && eq(c.args, ['mcp', 'add', '-s', 'user', 'notes', 'npx', '--', '-y', 'notes-mcp'])), calls());
L = await C.list(); const no = L.items.find(x => x.key === 'notes');
ok('command-needs-no-sign-in', no && eq(no.agents, { claude: 'on', codex: 'off', gemini: 'on' }) && no.custom && no.n === 'Notes', no);

for (const [k, spec] of [['bad-name', { name: '../x', url: 'https://x.test/mcp' }], ['bad-scheme', { name: 'x', url: 'javascript:alert(1)' }], ['bad-file', { name: 'x', url: 'file:///etc/passwd' }], ['no-target', { name: 'x' }], ['unknown-key', 'nope']]) {
  clear(); const e = await C.add(spec, ['claude']); ok('refuse-' + k, e.error && !calls().length, e) }
clear(); r = await C.set('github', 'codex', false);
ok('set-off', r.ok && calls().some(c => c.cmd === 'codex' && eq(c.args, ['mcp', 'remove', 'github'])) && !/mcp_servers\.github/.test(read('.codex/config.toml')), calls());
clear(); r = await C.set('github', 'codex', true);
ok('set-on', r.ok && calls().some(c => c.cmd === 'codex' && eq(c.args, ['mcp', 'add', 'github', '--url', gh])));
ok('set-refuses-other-agents', (await C.set('github', 'zsh', true)).error);

// signing in: the agent's own login, its address passed on, its token noticed by name only
const evs = []; clear();
r = C.signIn('github', 'claude', e => evs.push(e));
await new Promise(res => { const t = setInterval(() => { if (evs.some(e => e.state === 'done' || e.state === 'failed')) { clearInterval(t); res() } }, 100) });
ok('login-args', calls().some(c => c.cmd === 'claude' && eq(c.args, ['mcp', 'login', 'github'])), calls());
ok('login-events', eq(evs.map(e => e.state), ['waiting', 'url', 'done']) && evs[1].url.startsWith('https://example.test/'), evs);
L = await C.list(); g = L.items.find(x => x.key === 'github');
ok('login-noticed', g.agents.claude === 'on' && g.agents.codex === 'in', g.agents);
ok('list-has-no-tokens', !JSON.stringify(L).includes('made-up-for-the-checks'));
loginEnv = { SI_LOGIN_FAIL: '1' }; const ev2 = [];
C.signIn('github', 'codex', e => ev2.push(e));
await new Promise(res => { const t = setInterval(() => { if (ev2.some(e => e.state === 'done' || e.state === 'failed')) { clearInterval(t); res() } }, 100) });
loginEnv = {};
ok('login-fails-says-why', ev2.at(-1).state === 'failed' && /cancelled/.test(ev2.at(-1).why), ev2);
ok('login-fail-not-signed', (await C.list()).items.find(x => x.key === 'github').agents.codex === 'in');
ok('login-gemini-refused', C.signIn('github', 'gemini', () => {}).error);
// a sign-in Gemini keeps itself
fs.mkdirSync(path.join(HOME, '.gemini'), { recursive: true }); fs.writeFileSync(path.join(HOME, '.gemini/mcp-oauth-tokens.json'), JSON.stringify([{ serverName: 'github', token: { accessToken: 'made-up' } }]));
ok('gemini-signed-noticed', await C.geminiSigned('github') && (await C.list()).items.find(x => x.key === 'github').agents.gemini === 'on');

// one added outside SI shows up, marked
const cj = JSON.parse(read('.claude.json')); cj.mcpServers.sentry = { type: 'http', url: 'https://mcp.sentry.dev/mcp' }; fs.writeFileSync(path.join(HOME, '.claude.json'), JSON.stringify(cj));
L = await C.list(); const se = L.items.find(x => x.key === 'sentry');
ok('outside-shown', se && eq(se.outside, ['claude']) && se.agents.claude === 'in' && se.agents.codex === 'off', se);
clear(); r = await C.remove('github');
ok('remove-everywhere', r.ok && ['claude', 'codex', 'gemini'].every(a => calls().some(c => c.cmd === a && c.args[0] === 'mcp' && c.args[1] === 'remove' && c.args.includes('github'))), calls());
L = await C.list(); ok('removed', !L.items.some(x => x.key === 'github') && L.more.some(x => x.key === 'github'));
ok('not-installed-is-na', await (async () => { process.env.NO_GEMINI = '1'; const x = (await C.list()).items.find(i => i.key === 'notes'); delete process.env.NO_GEMINI; return x.agents.gemini === 'na' })());

/* scheduled sessions */
const UNITS = path.join(T, 'units'), sys = [], notes = [], started = [];
const S = Auto.systemd({ unitDir: UNITS, systemctl: async a => { sys.push(a.join(' ')); return { code: 0, out: '', err: '' } }, execStart: ['/usr/bin/python3', '-I', '/opt/my si/sictl.py'] });
const A = Auto.create({ home: HOME, scheduler: S, notifier: (t, b, k) => notes.push({ t, b, k }), startRun: n => { started.push(n); return { ok: true } } });
const DIR = path.join(HOME, '.agents/si/automations');
let li = await A.list();
const b0 = li.items[0];
ok('briefing-ready-made', li.items.length === 1 && b0.name === 'morning-briefing' && b0.builtin && b0.on === false && eq(b0.schedule, { at: '08:30', days: [1, 2, 3, 4, 5] }) && b0.until === '11:00' && b0.agent === 'si', b0);
ok('briefing-no-file-until-asked', !fs.existsSync(DIR) || !fs.readdirSync(DIR).some(f => f.endsWith('.json')));

ok('cal-weekdays', Auto.onCalendar({ at: '08:30', days: [1, 2, 3, 4, 5] }) === 'Mon..Fri *-*-* 08:30:00');
ok('cal-every-day', Auto.onCalendar({ at: '02:00', days: [0, 1, 2, 3, 4, 5, 6] }) === '*-*-* 02:00:00');
ok('cal-some-days', Auto.onCalendar({ at: '18:05', days: [1, 3, 5] }) === 'Mon,Wed,Fri *-*-* 18:05:00');
ok('cal-weekend', Auto.onCalendar({ at: '10:00', days: [0, 6] }) === 'Sun,Sat *-*-* 10:00:00');
ok('cal-15', Auto.onCalendar({ every: 15 }) === '*-*-* *:00/15:00');
ok('cal-hour', Auto.onCalendar({ every: 60 }) === '*-*-* *:00:00');
ok('cal-2h', Auto.onCalendar({ every: 120 }) === '*-*-* 00/2:00:00');
// systemd itself agrees, where it's here to ask (systemd-analyze only reads its argument)
try {
  for (const s of [{ at: '08:30', days: [1, 2, 3, 4, 5] }, { at: '18:05', days: [1, 3, 5] }, { at: '10:00', days: [0, 6] }, { every: 15 }, { every: 60 }, { every: 120 }, { every: 720 }]) {
    const c = Auto.onCalendar(s); let good = true; try { execFileSync('systemd-analyze', ['calendar', c], { stdio: 'pipe', env: { PATH: '/usr/bin:/bin' } }) } catch { good = false } ok('systemd-reads ' + c, good)
  }
} catch {}
const at = new Date(2026, 11, 9, 9, 47);  // a Wednesday
ok('next-today', Auto.nextRun({ schedule: { at: '18:00', days: [3] } }, at) === new Date(2026, 11, 9, 18, 0).getTime());
ok('next-skips-weekend', Auto.nextRun({ schedule: { at: '08:30', days: [1, 2, 3, 4, 5] } }, new Date(2026, 11, 11, 9, 0)) === new Date(2026, 11, 14, 8, 30).getTime());
ok('next-every', Auto.nextRun({ schedule: { every: 30 } }, at) === new Date(2026, 11, 9, 10, 0).getTime());

for (const [k, o] of [['no-title', { prompt: 'x', agent: 'claude', cwd: '/tmp', schedule: { at: '08:00' } }], ['no-prompt', { title: 'x', agent: 'claude', cwd: '/tmp', schedule: { at: '08:00' } }],
  ['bad-time', { title: 'x', prompt: 'x', agent: 'claude', cwd: '/tmp', schedule: { at: '25:00' } }], ['no-days', { title: 'x', prompt: 'x', agent: 'claude', cwd: '/tmp', schedule: { at: '08:00', days: [] } }],
  ['odd-every', { title: 'x', prompt: 'x', agent: 'claude', cwd: '/tmp', schedule: { every: 7 } }], ['relative-folder', { title: 'x', prompt: 'x', agent: 'claude', cwd: 'orbit', schedule: { at: '08:00' } }],
  ['unknown-agent', { title: 'x', prompt: 'x', agent: 'rm', cwd: '/tmp', schedule: { at: '08:00' } }], ['no-such', { name: 'nope', prompt: 'x' }]]) {
  const e = await A.save(o); ok('refuse-' + k, e.error && !sys.length, e) }

r = await A.save({ title: 'Nightly checks 100% done', agent: 'claude', cwd: '/home/sam/orbit', prompt: 'Run the tests, and start a session for anything that broke.', schedule: { at: '02:00', days: [0, 1, 2, 3, 4, 5, 6] }, until: '05:00', evil: 1 });
const nm = r.name;
ok('save-ok', r.ok && nm === 'nightly-checks-100-done', r);
const saved = JSON.parse(fs.readFileSync(path.join(DIR, nm + '.json'), 'utf8'));
ok('save-only-known-fields', !('evil' in saved) && saved.on === true && saved.until === '05:00' && saved.agent === 'claude', saved);
const svc = fs.readFileSync(path.join(UNITS, `si-auto-${nm}.service`), 'utf8'), tmr = fs.readFileSync(path.join(UNITS, `si-auto-${nm}.timer`), 'utf8');
ok('unit-exec', svc.includes(`ExecStart="/usr/bin/python3" "-I" "/opt/my si/sictl.py" "run" "${nm}"`), svc);
ok('unit-keeps-tmux', /KillMode=process/.test(svc) && /Type=oneshot/.test(svc));
ok('unit-percent', svc.includes('Description=SI: Nightly checks 100%% done'), svc);
ok('timer', tmr.includes('OnCalendar=*-*-* 02:00:00') && tmr.includes('Persistent=true') && tmr.includes('WantedBy=timers.target'), tmr);
ok('systemctl', eq(sys, ['daemon-reload', `enable --now si-auto-${nm}.timer`]), sys);
r = await A.save({ title: 'Nightly checks 100% done', agent: 'shell', cwd: '/tmp', prompt: 'make', schedule: { every: 60 } });
ok('same-title-new-name', r.ok && r.name === nm + '-2', r);
sys.length = 0; r = await A.save({ name: nm, schedule: { every: 120 } });
ok('edit-schedule', r.ok && fs.readFileSync(path.join(UNITS, `si-auto-${nm}.timer`), 'utf8').includes('OnCalendar=*-*-* 00/2:00:00') && JSON.parse(fs.readFileSync(path.join(DIR, nm + '.json'), 'utf8')).until === null, sys);
sys.length = 0; r = await A.setOn(nm, false);
ok('pause', r.ok && eq(sys, [`disable --now si-auto-${nm}.timer`]) && JSON.parse(fs.readFileSync(path.join(DIR, nm + '.json'), 'utf8')).on === false, sys);
sys.length = 0; r = await A.setOn(nm, true);
ok('resume', r.ok && eq(sys, ['daemon-reload', `enable --now si-auto-${nm}.timer`]), sys);
sys.length = 0; r = await A.del(nm);
ok('delete', r.ok && !fs.existsSync(path.join(UNITS, `si-auto-${nm}.timer`)) && !fs.existsSync(path.join(UNITS, `si-auto-${nm}.service`)) && !fs.existsSync(path.join(DIR, nm + '.json')) && eq(sys, [`disable --now si-auto-${nm}.timer`, 'daemon-reload']), sys);
ok('delete-unknown', (await A.del('nope')).error);

// the briefing: turned on, it gets its file and its timer
sys.length = 0; r = await A.setOn('morning-briefing', true);
const bf = JSON.parse(fs.readFileSync(path.join(DIR, 'morning-briefing.json'), 'utf8'));
ok('briefing-on', r.ok && bf.on && bf.kind === 'briefing' && bf.agent === 'si' && !bf.cwd && !bf.builtin && bf.notify && bf.message, bf);
ok('briefing-timer', fs.readFileSync(path.join(UNITS, 'si-auto-morning-briefing.timer'), 'utf8').includes('OnCalendar=Mon..Fri *-*-* 08:30:00'));
r = await A.save({ name: 'morning-briefing', prompt: 'Only my sessions, please.', notify: false });
ok('briefing-edit', r.ok && JSON.parse(fs.readFileSync(path.join(DIR, 'morning-briefing.json'), 'utf8')).prompt === 'Only my sessions, please.' && JSON.parse(fs.readFileSync(path.join(DIR, 'morning-briefing.json'), 'utf8')).kind === 'briefing');
ok('run-now', (await A.runNow('morning-briefing')).ok && eq(started, ['morning-briefing']));
// what si run writes: a line per event, one run per slot, the newest first
const LOG = path.join(DIR, 'morning-briefing.runs.jsonl');
fs.writeFileSync(LOG, [{ slot: '2026-12-08T08:30:00', st: 'skip', why: 'late', t0: 1 }, { slot: '2026-12-09T08:30:00', st: 'start', id: 'a1', t0: 2 }, { slot: '2026-12-09T08:30:00', st: 'done', text: 'Morning.\nAll quiet. [open: a1]', gist: 'All quiet.' }, 'not json'].map(x => typeof x === 'string' ? x : JSON.stringify(x)).join('\n') + '\n');
const runs = await A.runs('morning-briefing');
ok('runs-by-slot', runs.length === 2 && runs[0].st === 'done' && runs[0].id === 'a1' && runs[0].text.startsWith('Morning.') && runs[1].st === 'skip', runs);
await A.done('morning-briefing', '2026-12-09T08:30:00');
ok('done-quiet-when-off', notes.length === 0, notes);
await A.save({ name: 'morning-briefing', notify: true }); await A.done('morning-briefing', '2026-12-09T08:30:00');
ok('done-notifies', notes.length === 1 && notes[0].t === 'Your morning briefing is ready' && notes[0].b === 'All quiet.' && notes[0].k === 'morning-briefing|2026-12-09T08:30:00', notes);
sys.length = 0; r = await A.del('morning-briefing'); li = await A.list();
ok('briefing-reset', r.ok && li.items[0].builtin && li.items[0].on === false && !fs.existsSync(LOG), li.items[0]);

fs.rmSync(T, { recursive: true, force: true });
console.log(`${n - fails.length} of ${n} passed${fails.length ? '; failed: ' + fails.join(', ') : ''}`);
process.exit(fails.length ? 1 : 0);
