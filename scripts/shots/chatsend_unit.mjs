/* Checks for how the chat's messages reach an agent's terminal, without Electron:
     node scripts/shots/chatsend_unit.mjs [root]
   app/input.js reads the agent's screen (the question it's asking, its input line, whether a message is still there),
   from screens drawn the way Claude Code and Codex draw them (agent.py tui draws the same). ui/pend.js says where each
   message is, from the conversation and Claude Code's log of its queue (made-up lines in their shapes). root, if
   given, is another copy of SI to check. Prints one line per check and exits 1 if any failed. */
import { createRequire } from 'module';
import path from 'path';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '../..'));
const I = require(path.join(ROOT, 'app/input.js')), PQ = require(path.join(ROOT, 'ui/pend.js'));

const fails = []; let n = 0;
const ok = (k, v, seen) => { n++; if (v) console.log('ok  ', k); else { fails.push(k); console.log('FAIL', k, seen === undefined ? '' : JSON.stringify(seen).slice(0, 600)) } };

/* screens */
const NB = ' ', RULE = '─'.repeat(100), TOP = ['claude (stand-in for the checks)', ''];
const claude = (inp, o = {}) => [...TOP, ...(o.hist || []), ...(o.busy ? ['✻ Working… (3s · esc to interrupt)', ...(o.queue || []).map(q => '  ⎿ ' + q), ''] : []),
  RULE, '❯' + (o.plain ? ' ' : NB) + inp.split('\n')[0], ...inp.split('\n').slice(1).map(l => '  ' + l), RULE, '  ? for shortcuts'].join('\n');
const codex = (inp, o = {}) => [...(o.hist || []), ...(o.busy ? ['• Working (3s • esc to interrupt)', ...(o.queue || []).map(q => '  ↳ ' + q), ''] : []),
  '›' + NB + inp, '', '  ⏎ send   ⌃J newline   ⌃C quit'].join('\n');
const MENU = [RULE, ' Bash command', '', '   rm -rf build', '   Clear the build folder', '', ' Do you want to proceed?', ' ❯ 1. Yes',
  "   2. Yes, and don't ask again for rm commands in this folder", '   3. No, and tell Claude what to do differently (esc)', '', ' Esc to cancel'];
const HIST = ['> Fix the tests', '', '● Done with “Fix the tests”.', ''];

/* the question it's asking: only a live menu at the bottom counts */
const a = I.askOf([...TOP, ...HIST, ...MENU].join('\n'));
ok('menu-is-a-question', !!a && a.opts.length === 3 && a.opts[0].on && /proceed/.test(a.q), a);
ok('old-menu-is-not', I.askOf([...TOP, ...MENU.slice(0, -2), '', '● Ran it.', ''].join('\n') + '\n' + claude('', { hist: [] }).split('\n').slice(2).join('\n')) === null);
ok('plain-screen-is-not', I.askOf(claude('', { hist: HIST })) === null);

/* the input line */
ok('claude-input', I.inputOf(claude('hello there', { hist: HIST })) === 'hello there', I.inputOf(claude('hello there', { hist: HIST })));
ok('claude-input-empty', I.inputOf(claude('', { hist: HIST })) === '');
ok('claude-input-lines', I.inputOf(claude('line one\nline two')) === 'line one\nline two', I.inputOf(claude('line one\nline two')));
ok('claude-input-plain-space', I.inputOf(claude('hello there', { plain: true, hist: HIST })) === 'hello there', I.inputOf(claude('hello there', { plain: true, hist: HIST })));
ok('claude-busy-input', I.inputOf(claude('next', { busy: true, queue: ['queued one'] })) === 'next');
ok('codex-input', I.inputOf(codex('fix it', { hist: ['› Earlier', '', '• Done.'] })) === 'fix it');
ok('starting-has-none', I.inputOf([...TOP, 'Starting…'].join('\n')) === null);
ok('history-is-not-input', I.inputOf(['> a quote', '', '● Done.', ''].join('\n')) === null);
ok('menu-has-no-input', I.inputOf([...TOP, ...HIST, ...MENU].join('\n')) === null);

/* is the message still there */
ok('holds-exact', I.holds('Hello there', 'Hello  there', true) && !I.holds('draft Hello there', 'Hello there', true));
ok('holds-after-a-draft', I.holds('my draft Please run the tests now', 'Please run the tests now'));
ok('holds-paste-placeholder', I.holds(I.inputOf(claude('[Pasted text #1 +2 lines]')), 'one\ntwo\nthree'), I.inputOf(claude('[Pasted text #1 +2 lines]')));
ok('holds-not-a-one-line-placeholder', !I.holds('[Pasted text #1 +2 lines]', 'just one line'));
ok('holds-not-empty', !I.holds('', 'Hello') && !I.holds(null, 'Hello') && !I.holds(I.inputOf(claude('')), 'Hello'));
ok('holds-not-other-words', !I.holds('Try "fix the lint errors"', 'Please run the tests now'));
ok('on-screen-codex-queue', I.onScreen(codex('', { busy: true, queue: ['Second while busy'] }), 'Second while busy'));
ok('on-screen-not-the-input', !I.onScreen(codex('Second while busy'), 'Second while busy'));
ok('on-screen-not-elsewhere', !I.onScreen(claude('', { hist: HIST }), 'Something else entirely'));

/* where a message is: the conversation and Claude Code's queue log */
const T0 = Date.parse('2026-12-01T10:00:00Z');
let id = 0;
const P = (x, dt = 0, o = {}) => ({ id: ++id, x, at: T0 + dt, ui: 1000, n0: 0, ...o });
const U = (x, dt) => ({ r: 'u', x, t: T0 + dt });
const Q = (op, x, dt) => ({ op, x, t: T0 + dt });
{
  const [p] = PQ.settle([P('Hello')], [U('Hello', 400)], []);
  ok('taken-in', p === undefined);
}
{
  // the same words a minute before, already in the conversation when it was sent
  const L = PQ.settle([P('Hello', 0, { n0: 1 })], [U('Hello', -60000)], []);
  ok('earlier-copy-is-not-it', L.length === 1, L);
}
{
  const L = PQ.settle([P('Again'), P('Again', 100)], [U('Again', 300)], []);
  ok('one-copy-one-message', L.length === 1, L);
}
{
  const L = PQ.settle([P('Second while busy')], [U('Fix it', -2000)], [Q('enqueue', 'Second while busy', 200)]);
  ok('queued', L.length === 1 && PQ.state(L[0], 'claude') === 'queued', L);
}
{
  const L = PQ.settle([P('Second while busy')], [], [Q('enqueue', 'Second while busy', 200), Q('remove', 'Second while busy', 5000)]);
  ok('taken-mid-turn', L.length === 1 && PQ.state(L[0], 'claude') === 'took', L);
}
{
  const L = PQ.settle([P('Second while busy')], [], [Q('enqueue', 'Second while busy', -90000), Q('remove', 'Second while busy', -80000)]);
  ok('earlier-queue-is-not-it', L.length === 1 && PQ.state(L[0], 'claude') === 'sending', L);
}
{
  const ps = [P('One while busy'), P('Two while busy', 200)];
  const q = [Q('enqueue', 'One while busy', 100), Q('enqueue', 'Two while busy', 300), Q('popAll', 'One while busy\nTwo while busy', 4000)];
  const L = PQ.settle(ps, [], q);
  ok('esc-puts-it-back', L.length === 2 && L.every(p => PQ.state(p, 'claude') === 'back'), L.map(p => PQ.state(p, 'claude')));
  // sent from the input line as it stands: one message with both
  const L2 = PQ.settle(L, [U('One while busy\nTwo while busy', 9000)], q);
  ok('back-then-sent-together', L2.length === 0, L2);
}
{
  const ps = [P('Same words'), P('Same words', 200)];
  const q = [Q('enqueue', 'Same words', 100), Q('enqueue', 'Same words', 300), Q('remove', 'Same words', 2000)];
  const L = PQ.settle(ps, [], q);
  ok('each-log-line-once', L.map(p => PQ.state(p, 'claude')).join() === 'took,queued', L.map(p => PQ.state(p, 'claude')));
}
{
  const L = PQ.settle([P('Typed', 0, { n0: 3 })], [{ r: 'u', x: 'Typed' }, { r: 'a', x: 'ok' }, { r: 'u', x: 'Other' }], []);
  ok('no-times-uses-place', L.length === 1, L);
  ok('no-times-taken', PQ.settle([P('Typed', 0, { n0: 3 })], [{ r: 'u', x: 'Typed' }, { r: 'a', x: 'ok' }, { r: 'u', x: 'Other' }, { r: 'u', x: 'Typed' }], []).length === 0);
}
{
  const L = PQ.settle([P('/compact keep the tests'), P('/compact keep the tests', 100)], [], [Q('command', '/compact keep the tests', 600)]);
  ok('slash-command-went-in', L.length === 1 && L[0].id === id, L);
}
{
  // the copy is back before SI's main process has said it typed it in
  ok('copy-before-the-answer', PQ.settle([P('Quick one', 0, { at: null, t0: T0 })], [U('Quick one', 300)], []).length === 0);
}
{
  const p = { id: 1, x: 'Not typed yet', at: null };
  ok('not-typed-yet-stays', PQ.settle([p], [U('Not typed yet', 0)], []).length === 1 && PQ.state(p, 'claude') === 'sending');
}

/* nothing heard of it: the agent's screen */
{
  const now = 50000, p = { x: 'Lost one', at: T0, ui: now - 4000 };
  ok('looks-after-a-moment', PQ.due(p, now) && !PQ.due({ ...p, ui: now - 1000 }, now));
  PQ.judge(p, { menu: false, input: false, screen: false }, now, 'Claude Code');
  ok('not-at-once', PQ.state(p, 'claude') === 'sending', p);
  PQ.judge(p, { menu: false, input: false, screen: false }, now + 7000, 'Claude Code');
  ok('then-not-sent', PQ.state(p, 'claude') === 'notsent' && p.err === "It didn't reach Claude Code.", p);
}
{
  // its first prompt, given as it starts: a slow start isn't a lost message
  const p = { x: 'First prompt', at: T0, ui: 0 };
  PQ.judge(p, { ready: false, input: false, screen: false }, 20000, 'Claude Code');
  PQ.judge(p, { ready: true, input: false, screen: false }, 25000, 'Claude Code');
  ok('slow-start-is-not-lost', PQ.state(p, 'claude') === 'sending', p);
  PQ.judge(p, { ready: true, input: false, screen: false }, 31000, 'Claude Code');
  ok('slow-start-then-lost', PQ.state(p, 'claude') === 'notsent', p);
}
{
  const p = { x: 'Left there', at: T0, ui: 0 };
  PQ.judge(p, { input: true }, 4000, 'Claude Code');
  ok('still-in-input', PQ.state(p, 'claude') === 'left' && !PQ.due(p, 99999), p);
}
{
  const p = { x: 'Codex queue', at: T0, ui: 0 };
  PQ.judge(p, { input: false, screen: true }, 4000, 'Codex');
  ok('codex-queued-on-screen', PQ.state(p, 'codex') === 'queued', p);
  PQ.judge(p, { input: false, screen: true }, 40000, 'Codex');
  ok('codex-queued-stays', PQ.state(p, 'codex') === 'queued', p);
  PQ.judge(p, { input: false, screen: false }, 60000, 'Codex');
  ok('codex-taken-off-screen', PQ.state(p, 'codex') === 'took' && !p.err, p);
  const c = { x: 'Claude shows it', at: T0, ui: 0 };
  PQ.judge(c, { input: false, screen: true }, 4000, 'Claude Code');
  ok('claude-on-screen-is-in', PQ.state(c, 'claude') === 'took', c);
}
{
  const p = { x: 'Behind a question', at: T0, ui: 0 };
  PQ.judge(p, { menu: true, input: false, screen: false }, 60000, 'Claude Code');
  ok('question-open-waits', PQ.state(p, 'claude') === 'sending', p);
  PQ.judge(p, { gone: true }, 61000, 'Claude Code');
  ok('terminal-gone', PQ.state(p, 'claude') === 'notsent' && /gone/.test(p.err), p);
  ok('held-says-so', PQ.state({ x: 'h', at: null, held: true }, 'claude') === 'held');
}

console.log(`${n - fails.length} of ${n} passed${fails.length ? '; failed: ' + fails.join(', ') : ''}`);
process.exit(fails.length ? 1 : 0);
