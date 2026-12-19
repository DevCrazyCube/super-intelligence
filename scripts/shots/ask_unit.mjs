/* Checks for agents asking each other, without Electron:
     node scripts/shots/ask_unit.mjs [root]
   app/asks.js against a made-up SI: sessions, their conversations and screens, and the window's answers to control
   requests, all plain objects here. It checks the line the asked agent reads (and that ui/ask.js reads it back), every
   refusal, where an ask is from the first moment to its answer, and how long --wait may wait. Then the si command
   (app/sictl.py) against a stand-in for SI's socket: what it sends, what it prints, the wait running out, and --json.
   root, if given, is another copy of SI to check. Prints one line per check and exits 1 if any failed. */
import { createRequire } from 'module';
import { execFile } from 'child_process';
import fs from 'fs';
import net from 'net';
import os from 'os';
import path from 'path';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '../..'));
const fails = []; let n = 0;
const ok = (k, v, seen) => { n++; if (v) console.log('ok  ', k); else { fails.push(k); console.log('FAIL', k, seen === undefined ? '' : JSON.stringify(seen).slice(0, 600)) } };
const has = f => fs.existsSync(path.join(ROOT, f));
if (!has('app/asks.js') || !has('ui/ask.js')) { ok('asks-module', false, 'app/asks.js or ui/ask.js is missing'); }
else await (async () => {
  const Asks = require(path.join(ROOT, 'app/asks.js')), ASK = require(path.join(ROOT, 'ui/ask.js'));

  /* the line the asked agent reads first */
  const A = { id: 'rpix1', title: 'Fix the collision bug', project: 'pixel-garden' };
  const f = Asks.frame(A, 'Does the physics step run before or after input?\nI see jitter.');
  ok('frame-one-line-then-question', f.split('\n').length === 3 && f.split('\n')[1] === 'Does the physics step run before or after input?', f);
  ok('frame-says-who', /Fix the collision bug/.test(f.split('\n')[0]) && /pixel-garden/.test(f) && /rpix1/.test(f), f);
  ok('frame-not-the-user', /another agent, not the user/.test(f) && /goes back to it automatically/.test(f) && /don't change files or run things/.test(f), f);
  const p = ASK.parse(f);
  ok('parse-round-trip', p && p.id === 'rpix1' && p.title === 'Fix the collision bug' && p.project === 'pixel-garden' && p.q === 'Does the physics step run before or after input?\nI see jitter.', p);
  const odd = Asks.frame({ id: 'r9', title: 'Say "hi" ] [now]\nplease', project: '' }, 'Q?');
  const po = ASK.parse(odd);
  ok('frame-odd-title', odd.split('\n').length === 2 && po && po.id === 'r9' && po.q === 'Q?', [odd, po]);
  const term = Asks.frame(null, 'From a shell?');
  ok('frame-terminal', /, in a terminal\./.test(term) && ASK.parse(term)?.id === null && ASK.parse(term)?.q === 'From a shell?', term);
  ok('parse-plain-is-not', ASK.parse('Hello [Question from another agent') === null && ASK.parse('Fix the tests') === null);
  ok('frame-main', ASK.parse(Asks.frame({ id: 'main', title: 'SI', project: '' }, 'x'))?.id === 'main');

  /* a made-up SI */
  let clock = 1_000_000;
  const now = () => clock;
  const W = { S: {}, sent: [], started: [], tx: {}, scr: {}, mt: {} };
  const ses = (id, o = {}) => { W.S[id] = { id, title: o.title || id, ag: o.ag || 'claude', cwd: o.cwd || `/home/sam/${id}`, sid: 's-' + id, created: 0, since: 0, file: `/tx/${id}.jsonl`, tmux: 'si-' + id, project: o.project || 'proj', ended: !!o.ended, askedBy: o.askedBy || null, state: o.state || 'Working', pend: null }; W.tx[id] = []; W.scr[id] = idle(); W.mt[id] = 0; return W.S[id] };
  const idle = () => 'claude (stand-in)\n\n─────\n❯ \n─────\n  ? for shortcuts';
  const busy = () => '✻ Working… (3s · esc to interrupt)\n\n─────\n❯ \n─────';
  const menu = (opts = ['Yes', "Yes, and don't ask again", 'No, and tell Claude what to do differently (esc)'], q = 'Do you want to proceed?') =>
    ['─────', ' Bash command', '', '   rm -rf build', '', ` ${q}`, ...opts.map((o, i) => (i ? '   ' : ' ❯ ') + `${i + 1}. ${o}`), '', ' Esc to cancel'].join('\n');
  const find = id => W.S[id] || Object.values(W.S).find(s => s.title === id);
  const ui = async q => {
    if (q.cmd === 'info') { const s = q.exact ? W.S[q.id] : find(q.id); if (!s) return { error: 'no' }; return { ...s, pend: q.ask && s.pend && s.pend.ask === q.ask ? { state: s.pend.state } : null } }
    if (q.cmd === 'status') return { sessions: Object.values(W.S).map(s => ({ id: s.id, title: s.title, state: s.ended ? 'Done' : s.state, asked_by: s.askedBy })) };
    if (q.cmd === 'asksend') { W.sent.push(q); W.S[q.id].pend = { ask: q.ask, state: 'sending' }; return { ok: true } }
    if (q.cmd === 'askstart') { W.started.push(q); const id = 'h' + W.started.length; ses(id, { title: 'Helper ' + W.started.length, askedBy: q.from || { id: null } }); return { id, title: W.S[id].title, project: 'proj' } }
    return { error: 'unknown ' + q.cmd };
  };
  const make = (test = false) => Asks.create({ ui, transcript: async t => ({ msgs: W.tx[t.id] || [], file: t.file }), capture: async name => W.scr[name.slice(3)] ?? null, mtime: async f => W.mt[path.basename(f, '.jsonl')] || 0, now, test });
  const X = make();
  ses('ra', { title: 'Session A' }); ses('rb', { title: 'Session B' }); ses('rc', { title: 'Session C', ag: 'codex' });
  ses('rsh', { title: 'A shell', ag: 'shell' }); ses('rg', { title: 'A Gemini one', ag: 'gemini' }); ses('rend', { title: 'Old one', ended: true });
  W.S.main = { ...ses('main', { title: 'SI', project: '' }), project: '' };
  const err = r => (r && r.error) || '';

  /* refusals */
  ok('refuse-self', /can't ask yourself/.test(err(await X.start({ to: 'ra', from: 'ra', text: 'hi' }))));
  ok('refuse-self-by-title', /can't ask yourself/.test(err(await X.start({ to: 'Session A', from: 'ra', text: 'hi' }))));
  ok('refuse-shell', /is a shell.*si peek rsh/.test(err(await X.start({ to: 'rsh', from: 'ra', text: 'hi' }))), await X.start({ to: 'rsh', from: 'ra', text: 'hi' }));
  ok('refuse-gemini-session', /can't read/.test(err(await X.start({ to: 'rg', from: 'ra', text: 'hi' }))));
  ok('refuse-gemini-fresh', /Gemini/.test(err(await X.start({ agent: 'gemini', from: 'ra', text: 'hi' }))) && W.started.length === 0);
  ok('refuse-other-agent', /claude or codex/.test(err(await X.start({ agent: 'vim', from: 'ra', text: 'hi' }))));
  ok('refuse-main', /si ask <question>, without --to/.test(err(await X.start({ to: 'main', from: 'ra', text: 'hi' }))));
  ok('refuse-ended', /has ended/.test(err(await X.start({ to: 'rend', from: 'ra', text: 'hi' }))));
  ok('refuse-unknown', /No session matches nope/.test(err(await X.start({ to: 'nope', from: 'ra', text: 'hi' }))));
  ok('refuse-empty', /give the question/.test(err(await X.start({ to: 'rb', from: 'ra', text: '  ' }))));
  ok('nothing-sent-on-refusal', W.sent.length === 0, W.sent);

  /* an ask, and where it is */
  const r1 = await X.start({ to: 'rb', from: 'ra', text: 'Which port does the dev server use?' });
  ok('ask-sent', r1.ok && /^a[0-9a-z]{4}$/.test(r1.ask) && r1.session === 'rb' && W.sent.length === 1 && W.sent[0].id === 'rb' && W.sent[0].ask === r1.ask, r1);
  ok('ask-framed', ASK.parse(W.sent[0].text)?.id === 'ra' && ASK.parse(W.sent[0].text)?.q === 'Which port does the dev server use?', W.sent[0]);
  ok('ask-wait-default', r1.wait === 540, r1.wait);
  const st = async () => (await X.status(r1.ask)).state;
  ok('state-sending', await st() === 'sending');
  W.S.rb.pend.state = 'held'; ok('state-held', await st() === 'held');
  W.S.rb.pend.state = 'queued'; ok('state-queued', await st() === 'queued');
  W.S.rb.pend.state = 'back'; ok('state-unsent', await st() === 'unsent');
  W.S.rb.pend.state = 'took';
  // the same words, written before the ask began, are an earlier message
  W.tx.rb.push({ r: 'u', x: W.sent[0].text, t: clock - 60000 }, { r: 'a', x: 'Old answer.' });
  ok('earlier-copy-ignored', !['asked', 'answered', 'answering'].includes(await st()), await X.status(r1.ask));
  /* the cycle: B may not ask A while A waits on B, nor C ask A while A waits on B and B on C */
  ok('refuse-cycle', /Session A is waiting on your answer; answer it first\./.test(err(await X.start({ to: 'ra', from: 'rb', text: 'And you?' }))), await X.start({ to: 'ra', from: 'rb', text: 'And you?' }));
  const r2 = await X.start({ to: 'rc', from: 'rb', text: 'Codex, what do you think?' });
  ok('chain-allowed', r2.ok, r2);
  ok('refuse-cycle-through', /Session A is waiting on your answer/.test(err(await X.start({ to: 'ra', from: 'rc', text: 'Loop?' }))), await X.start({ to: 'ra', from: 'rc', text: 'Loop?' }));
  ok('terminal-never-a-cycle', (await X.start({ to: 'ra', text: 'From a terminal' })).ok);
  W.S.ra.pend = null;
  // it arrives
  clock += 1000; W.tx.rb.push({ r: 'u', x: W.sent[0].text, t: clock }); W.mt.rb = clock;
  ok('state-asked', await st() === 'asked', await X.status(r1.ask));
  W.tx.rb.push({ r: 'a', x: 'Port 5173.' }); W.scr.rb = busy();
  ok('state-answering', (await X.status(r1.ask)).state === 'answering' && (await X.status(r1.ask)).messages.join() === 'Port 5173.', await X.status(r1.ask));
  W.scr.rb = menu();
  ok('state-waiting-on-a-menu', await st() === 'waiting');
  W.scr.rb = idle(); clock += 1000;
  ok('not-yet-while-writing', await st() !== 'answered', await X.status(r1.ask));
  W.tx.rb.push({ r: 't', x: 'Read vite.config.ts' }, { r: 'a', x: 'It is set in vite.config.ts.' });
  clock += 3000;
  const a1 = await X.status(r1.ask);
  ok('answered', a1.state === 'answered' && JSON.stringify(a1.messages) === JSON.stringify(['Port 5173.', 'It is set in vite.config.ts.']), a1);
  ok('answered-stays', (await X.status(r1.ask)).state === 'answered');
  // answered, B no longer waits on... A's ask is done: B may ask A now
  const r3 = await X.start({ to: 'ra', from: 'rb', text: 'Thanks. Is A done?' });
  ok('ask-back-after-answer', r3.ok, r3);
  ok('cycle-other-way', /Session B is waiting on your answer/.test(err(await X.start({ to: 'rb', from: 'ra', text: 'again' }))));
  // an ask open past half an hour no longer counts as waiting
  clock += 31 * 60e3;
  ok('stale-not-waiting', (await X.start({ to: 'rb', from: 'ra', text: 'later' })).ok);
  ok('unknown-ask', /There's no ask a0000/.test(err(await X.status('a0000'))));

  /* the session ends */
  ses('rx', { title: 'Ends' }); const r4 = await X.start({ to: 'rx', from: 'ra', text: 'Will you end?' });
  W.S.rx.ended = true;
  ok('ended-before-it-got-it', (await X.status(r4.ask)).state === 'failed');
  ses('ry', { title: 'Ends after' }); const r5 = await X.start({ to: 'ry', from: 'ra', text: 'Answer then end' });
  W.tx.ry.push({ r: 'u', x: W.sent[W.sent.length - 1].text, t: clock }, { r: 'a', x: 'Here.' }); W.S.ry.ended = true;
  ok('ended-after-answering', (await X.status(r5.ask)).state === 'answered');
  ses('rz', { title: 'Lost' }); const r6 = await X.start({ to: 'rz', from: 'ra', text: 'lost' }); W.S.rz.pend.state = 'notsent'; W.S.rz.pend.err = 'Its terminal is gone.';
  ok('not-sent-fails', (await X.status(r6.ask)).state === 'failed');

  /* fresh helpers */
  W.S.ra.cwd = '/home/sam/orbit';
  const f1 = await X.start({ agent: 'claude', from: 'ra', text: 'Review the diff in src/', cwd: '/elsewhere' });
  ok('fresh-started', f1.ok && f1.fresh && W.started.length === 1 && W.started[0].agent === 'claude' && W.started[0].from.id === 'ra', [f1, W.started]);
  ok('fresh-in-asker-folder', W.started[0].where === '/home/sam/orbit' && W.started[0].like === 'ra', W.started[0]);
  ok('fresh-framed', ASK.parse(W.started[0].text)?.q === 'Review the diff in src/' && W.started[0].question === 'Review the diff in src/');
  await X.start({ agent: 'codex', from: 'ra', project: 'pixel-garden', text: 'Second opinion?' });
  ok('fresh-project', W.started[1].where === 'pixel-garden' && W.started[1].like === null && W.started[1].agent === 'codex', W.started[1]);
  await X.start({ agent: 'claude', text: 'From a terminal', cwd: '/home/sam/notes' });
  ok('fresh-terminal-cwd', W.started[2].where === '/home/sam/notes' && W.started[2].from === null, W.started[2]);
  const cap = await X.start({ agent: 'claude', from: 'ra', text: 'A fourth?' });
  ok('fresh-cap-3', /3 helpers are running already: Helper 1, Helper 2, Helper 3\..*--to/.test(err(cap)) && W.started.length === 3, cap);
  W.S.h2.ended = true;
  ok('fresh-cap-counts-running', (await X.start({ agent: 'claude', from: 'main', text: 'From SI' })).ok && W.started.length === 4);
  ok('fresh-main-starts-home', W.started[3].where === '' && W.started[3].like === null && W.started[3].from.id === 'main', W.started[3]);
  W.S.h1.ended = true; W.S.h3.ended = true;
  const deep = await X.start({ agent: 'claude', from: 'h4', text: 'Another level?' });
  ok('fresh-depth', /helper another agent started.*--to/.test(err(deep)) && W.started.length === 4, deep);
  ok('helper-may-ask-running', (await X.start({ to: 'rb', from: 'h4', text: 'A helper asks B' })).ok);
  // a helper in plan mode asking to leave it has answered; any other session showing a menu is waiting
  const fa = await X.start({ agent: 'claude', from: 'ra', text: 'Plan question' }), hid = fa.session;
  W.tx[hid].push({ r: 'u', x: W.started[W.started.length - 1].text, t: clock }, { r: 'a', x: 'My plan answer.' });
  W.scr[hid] = menu(['Yes, and auto-accept edits', 'Yes, and manually approve edits', 'No, keep planning'], 'Would you like to proceed?'); clock += 3000;
  ok('plan-end-is-answered', (await X.status(fa.ask)).state === 'answered', await X.status(fa.ask));
  ok('plan-end-reader', ASK.planEnd({ q: 'Would you like to proceed?', opts: [{ label: 'No, keep planning' }] }) && !ASK.planEnd({ q: 'Do you want to proceed?', opts: [{ label: 'Yes' }] }) && Asks.planEnd({ q: 'Ready to code?', opts: [] }));

  /* how long --wait waits: nine minutes; a test run of SI may say otherwise, nothing else can */
  ses('rw', { title: 'Waits' });
  ok('wait-not-settable', (await X.start({ to: 'rw', from: 'ra', text: 'w', wait_s: 3 })).wait === 540);
  ok('wait-settable-in-tests', (await make(true).start({ to: 'rw', from: 'rb', text: 'w2', wait_s: 3 })).wait === 3);
  ok('wait-under-ten-minutes', Asks.WAIT < 600 && Asks.WAIT >= 480);
})();

/* the phone's line: nothing new it may call, and asking is no call at all */
{
  const R = require(path.join(ROOT, 'app/remote.js')), main = fs.readFileSync(path.join(ROOT, 'app/main.js'), 'utf8');
  const chans = [...main.matchAll(/ipcMain\.(?:handle|on)\('([^']+)'/g)].map(m => m[1]);
  // spot:ask is the desktop popup's, and desk-only already
  const askish = chans.filter(c => /ask|answer/i.test(c));
  ok('no-ask-channel-for-phones', askish.every(c => !R.allowed(c)) && !R.allowed('ctl:res'), askish);
  ok('ask-only-on-the-socket', /if \(req\.cmd === 'ask' && \(req\.to \|\| req\.agent\)\) return asks\.start\(req\)/.test(main), 'ctl() has no ask --to');
}

/* the si command, against a stand-in for SI's socket */
const T = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'si-ask-unit-'));
const SOCK = path.join(T, 'ctl.sock'), seen = [];
let mode = 'answer';
const srv = net.createServer(c => { let b = ''; c.on('data', d => { b += d; const i = b.indexOf('\n'); if (i < 0) return; const q = JSON.parse(b.slice(0, i)); seen.push(q); c.end(JSON.stringify(reply(q)) + '\n') }) });
let polls = 0;
const reply = q => {
  if (q.cmd === 'ask' && q.text === 'refuse me') return { error: 'Session A is waiting on your answer; answer it first.' };
  if (q.cmd === 'ask') { polls = 0; return { ok: true, ask: 'a1b2c', to: q.to ? 'Fix the collision bug' : 'Review the diff', session: 'rpix1', ...(q.agent ? { fresh: true, agent: q.agent, project: q.project || 'orbit' } : {}), wait: q.wait_s ? +q.wait_s : 540 } }
  if (q.cmd === 'answer') { polls++; if (mode === 'never') return { ask: q.id, to: 'Fix the collision bug', state: 'queued', wait: q.wait_s ? +q.wait_s : 540 }; return polls < 3 ? { ask: q.id, state: 'asked', to: 'Fix the collision bug' } : { ask: q.id, to: 'Fix the collision bug', state: 'answered', messages: ['It runs after input.', 'See src/physics.rs.'] } }
  return { error: 'unknown' };
};
await new Promise(r => srv.listen(SOCK, r));
const si = (args, env = {}) => new Promise(res => execFile('python3', ['-I', path.join(ROOT, 'app/sictl.py'), ...args], { cwd: T, timeout: 30000, env: { PATH: '/usr/bin:/bin', HOME: T, SI_CTL: SOCK, ...env } }, (e, out, err) => res({ code: e ? (e.code ?? 1) : 0, out: String(out), err: String(err) })));
let r = await si(['ask', '--to', 'rpix1', '--wait', 'Does', 'physics', 'run', 'first?'], { SI_SESSION: 'rorb1' });
let q = seen.find(x => x.cmd === 'ask');
ok('cli-sends', q && q.to === 'rpix1' && q.text === 'Does physics run first?' && q.from === 'rorb1' && q.cwd === fs.realpathSync(T) && !q.agent, q);
ok('cli-wait-prints-answer', r.code === 0 && /Asked Fix the collision bug \(ask a1b2c\)/.test(r.out) && /It runs after input\.\n\nSee src\/physics\.rs\./.test(r.out), r);
seen.length = 0; r = await si(['ask', '--to', 'rpix1', 'No', 'wait']);
ok('cli-no-wait-prints-id', r.code === 0 && /ask a1b2c/.test(r.out) && /si answer a1b2c --wait/.test(r.out) && !seen.some(x => x.cmd === 'answer') && seen[0].from === null, [r, seen]);
seen.length = 0; r = await si(['ask', '--agent', 'codex', '--project', 'orbit', '--wait', '--json', 'Second', 'opinion?']);
q = seen.find(x => x.cmd === 'ask');
ok('cli-agent', q && q.agent === 'codex' && q.project === 'orbit' && q.text === 'Second opinion?', q);
ok('cli-json', r.code === 0 && JSON.parse(r.out).state === 'answered', r);
mode = 'never'; seen.length = 0;
r = await si(['ask', '--to', 'rpix1', '--wait', 'Slow', 'one'], { SI_ASK_WAIT: '2' });
ok('cli-timeout-says-how', r.code === 0 && /hasn't answered yet: it's busy, and your question is queued\. Get the answer later with: si answer a1b2c --wait/.test(r.out) && seen.find(x => x.cmd === 'ask').wait_s === '2', r);
mode = 'answer'; polls = 0;
r = await si(['answer', 'a1b2c', '--wait']);
ok('cli-answer-later', r.code === 0 && /It runs after input\./.test(r.out), r);
r = await si(['ask', '--to', 'x', 'refuse me']);
ok('cli-refusal', r.code === 1 && r.err.trim() === 'Session A is waiting on your answer; answer it first.' && !r.out, r);
r = await si(['ask', '--to', 'x', '--agent', 'claude', 'both']);
ok('cli-not-both', r.code === 1 && /not both/.test(r.err), r);
r = await si(['ask', '--project', 'orbit', 'q']);
ok('cli-project-needs-agent', r.code === 1 && /--project goes with --agent/.test(r.err), r);
seen.length = 0; r = await si(['ask', 'what', 'needs', 'me?']);
ok('cli-plain-ask-unchanged', seen[0] && seen[0].cmd === 'ask' && seen[0].text === 'what needs me?' && !('to' in seen[0]) && !('from' in seen[0]), seen[0]);
srv.close(); fs.rmSync(T, { recursive: true, force: true });

console.log(`${n - fails.length} of ${n} passed${fails.length ? '; failed: ' + fails.join(', ') : ''}`);
process.exit(fails.length ? 1 : 0);
