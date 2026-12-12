/* Checks for pings on the computer's side (app/phones.js), without Electron:
     node scripts/shots/phones_unit.mjs
   A throwaway folder for SI's state, a stand-in for ntfy.sh on 127.0.0.1 that writes down what it's sent, and a
   window that's in front or not. Covers when a ping goes (pings on, the window not in front or the computer idle or
   locked, once a minute a session), what it says (the generic line, si://session/<id>), Test, the errors, and the
   phones hearing pings turned on and off. Prints one line per check and exits 1 if any failed. */
import { createRequire } from 'module';
import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');

const R = [];
const check = (name, ok, more) => { R.push(ok); console.log((ok ? 'ok   ' : 'FAIL ') + name + (!ok && more !== undefined ? ' ' + JSON.stringify(more) : '')) };
const T = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'si-phones-unit-'));

// the stand-in for ntfy.sh: answers what it's told to, and keeps every post
const posts = []; let answer = 200;
const srv = http.createServer((q, r) => { let b = ''; q.on('data', d => b += d); q.on('end', () => { posts.push({ url: q.url, method: q.method, body: b, title: q.headers.title, click: q.headers['x-click'], tags: q.headers['x-tags'] }); r.writeHead(answer); r.end('{}') }) });
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const NTFY = `http://127.0.0.1:${srv.address().port}`;
process.env.SI_NTFY = NTFY + '/';

let focused = false, idle = 'active';
const told = [];
const win = { isDestroyed: () => false, isFocused: () => focused, webContents: { send: (ev, ...a) => told.push([ev, ...a]) } };
const make = () => require(path.join(ROOT, 'app/phones.js'))({ HOME: T, STATE: path.join(T, 'state'), run: async () => ({ code: 1, out: '' }), win: () => win, sictl: '/nowhere/sictl.py', idle: () => { if (idle === 'throw') throw new Error('no idle'); return idle } });
const P = make();

const n0 = posts.length;
check('pings are off until turned on', (await P.ping('r1abc')).error === 'Pings are off.' && posts.length === n0 && P.topic().pings === false && P.topic().topic === null);

const st = await P.set({ pings: true });
const topic = st.topic;
check('turning them on makes a random topic', /^si-[A-Za-z0-9]{20}$/.test(topic || ''), topic);
check('the phones hear it, with the server (trailing slash dropped)', JSON.stringify(told.pop()) === JSON.stringify(['phone:topic', { pings: true, topic, server: NTFY }]), told);
check("SI's state is kept, readable only by you", (fs.statSync(path.join(T, 'state/phone.json')).mode & 0o777) === 0o600 && JSON.parse(fs.readFileSync(path.join(T, 'state/phone.json'), 'utf8')).topic === topic);
await P.set({ pings: true }); await P.set({ awake: false });
check("nothing is said when pings didn't change", told.length === 0, told);

// a session needs you, the window isn't in front
let r = await P.ping('r1abc');
let p = posts.at(-1);
check('a ping goes when the window is not in front', r.ok === true && posts.length === n0 + 1, r);
check('it posts the generic line to the topic, titled SI, opening that session', p.method === 'POST' && p.url === '/' + topic && p.body === 'Something needs you in SI.' && p.title === 'SI' && p.click === 'si://session/r1abc' && p.tags === 'si', p);
check('the same session again within a minute: no second ping', (await P.ping('r1abc')).ok === false && posts.length === n0 + 1);
check('another session: its own ping', (await P.ping('r2def')).ok === true && posts.at(-1).click === 'si://session/r2def');
check('SI itself', (await P.ping('main')).ok === true && posts.at(-1).click === 'si://session/main');
check('an id that is not one opens SI itself', (await P.ping('../x y')).ok === true && posts.at(-1).click === 'si://session/main');

// the window in front: only when you're away from it
focused = true;
const n1 = posts.length;
idle = 'active'; check('the window in front, you at the computer: no ping', (await P.ping('r3a')).ok === false && posts.length === n1);
idle = 'unknown'; check("the window in front, idle state unknown: no ping (as before)", (await P.ping('r3b')).ok === false && posts.length === n1);
idle = 'throw'; check('the window in front, idle state failing: no ping', (await P.ping('r3c')).ok === false && posts.length === n1);
idle = 'idle'; check('the window in front, the computer idle: a ping', (await P.ping('r3d')).ok === true && posts.length === n1 + 1);
idle = 'locked'; check('the window in front, the computer locked: a ping', (await P.ping('r3e')).ok === true && posts.length === n1 + 2);

// Test, in Settings: always goes, says it's a test, opens SI
idle = 'active';
r = await P.ping('main', true); p = posts.at(-1);
check('Test goes even with the window in front', r.ok === true && posts.length === n1 + 3, r);
check('Test says so, and opens SI itself', p.body === 'This is how SI lets you know.' && p.click === 'si://session/main' && p.title === 'SI', p);
check('Test twice in a minute: twice', (await P.ping('main', true)).ok === true && posts.length === n1 + 4);

// what goes wrong says so
answer = 429; check('ntfy refusing says so', (await P.ping('main', true)).error === 'ntfy answered 429.');
answer = 200;
const gone = make(); process.env.SI_NTFY = 'http://127.0.0.1:9'; const dead = make(); process.env.SI_NTFY = NTFY;
check('ntfy unreachable says so', (await dead.ping('main', true)).error === "SI couldn't reach ntfy.sh.");
check('a second SI start reads the same topic', gone.topic().topic === topic);

// off: the phones hear it, and nothing more goes
focused = false;
await P.set({ pings: false });
check('turning them off: the phones hear it, with no topic', JSON.stringify(told.pop()) === JSON.stringify(['phone:topic', { pings: false, topic: null, server: NTFY }]), told);
const n2 = posts.length;
check('and no ping goes', (await P.ping('r9z')).error === 'Pings are off.' && posts.length === n2);
await P.set({ pings: true });
check('on again: the same topic, so the phone needs nothing new', P.topic().topic === topic && told.pop()[1].topic === topic);

// a phone may ask where its pings come from, but not turn them on or send them
const remote = require(path.join(ROOT, 'app/remote.js'));
check('a phone may ask for the topic', remote.allowed('phone:topic'));
check('a phone may not change pings, test them or send them', ['phone:set', 'phone:test', 'phone:ping', 'phone:get'].every(c => !remote.allowed(c)));

srv.close();
fs.rmSync(T, { recursive: true, force: true });
console.log(R.every(Boolean) ? 'all passed' : `${R.filter(x => !x).length} failed`);
process.exit(R.every(Boolean) ? 0 : 1);
