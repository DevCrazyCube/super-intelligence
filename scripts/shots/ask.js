/* Checks for agents asking each other, on the example world:
     SI_SHOTS_OUT=/tmp/ask-shots sh scripts/shots/take.sh scripts/shots/ask.js
   Each case starts stand-in agents (agent.py tui) in folders of their own under ~/cs. A stand-in runs the real si
   command from its turn, the way an agent's Bash would, when its .standin.json says so (do: {si: [...]}); the asked
   stand-in answers a framed question "Answer to “…”.". What reached each one is in .standin.log beside it, what SI
   started in $SI_CALLS. It checks what the asked agent got and what --wait printed; an ask to a busy session, and to
   one showing a permission question; the refusals; fresh helpers (read-only, three at most, no helpers of helpers);
   si answer after --wait ran out; what the chat and the session list show; and that the skill an update brought is on
   the Skills page. Prints SI_TEST> {...} with every check; "fail" lists the ones that didn't pass. */
(async () => {
  const w = ms => new Promise(r => setTimeout(r, ms));
  const frames = n => new Promise(r => { const f = () => (--n ? requestAnimationFrame(f) : r()); requestAnimationFrame(f) });
  const until = async (f, ms = 8000) => { for (const t0 = Date.now(); !(await f()) && Date.now() - t0 < ms;) await w(150); return !!(await f()) };
  const out = { fail: [] }; const ok = (k, v, seen) => { out[k] = v ? true : (seen === undefined ? false : seen); if (!v) out.fail.push(k) };
  const quiet = () => document.querySelectorAll('.toast,.bsay').forEach(e => e.remove());
  const shot = async name => { await w(600); quiet(); await frames(3); await w(120); console.log('si:shot ' + name); await w(300) };
  const H = APP.home, W = H.slice(0, H.lastIndexOf('/')), dirOf = c => `${H}/cs/${c}`;
  const jl = async p => { const r = await APP.readText(p, 4 << 20); return (r && r.text || '').split('\n').filter(Boolean).map(l => { try { return JSON.parse(l) } catch { return null } }).filter(Boolean) };
  const N = {};
  // what a stand-in does next: each step once, by the session named
  const ctl = (c, o) => APP.writeText(`${dirOf(c)}/.standin.json`, JSON.stringify(o));
  const run = (c, s, args, env) => { N[c] = (N[c] || 0) + 1; return ctl(c, { do: [{ n: N[c], for: s.id, si: args, ...(env ? { env } : {}) }] }) };
  const log = c => jl(`${dirOf(c)}/.standin.log`);
  const evs = async (c, ev, me) => (await log(c)).filter(e => e.ev === ev && (!me || e.me === me));
  // what si printed, once it's done
  const si = async (c, s, n = 1, ms = 30000) => { await until(async () => (await evs(c, 'si', s.id)).length >= n, ms); return (await evs(c, 'si', s.id))[n - 1] || null };
  const calls = () => jl(W + '/calls.jsonl');
  const blkOf = (s, text) => { const col = paneOf(s)?.querySelector('.col'); return [...(col ? col.querySelectorAll('.blk') : [])].filter(b => b.querySelector('.mu')?.textContent.trim() === text).pop() };
  const note = (s, text) => { const b = blkOf(s, text); return b ? (b.querySelector('.qn')?.textContent.trim() || '') : null };
  const look = async s => { go('session-' + s.id); await w(700); await pollTranscript(s); paintSession(s) };
  const ready = async (c, n = 1) => until(async () => (await evs(c, 'ready')).length >= n, 20000);
  const start = async (c, t, ag = 'claude', o = {}) => {
    await ctl(c, o);
    const id = await startSession({ ag, pid: ensureProject(ROOT).id, cwd: '~/cs/' + c, q: '', t, quiet: true });
    return SS[id];
  };
  const pair = async (c, ta, tb, ob = {}) => { const a = await start(c + 'a', ta), b = await start(c + 'b', tb, 'claude', ob); await ready(c + 'a'); await ready(c + 'b'); return [a, b] };
  const answer = q => `Answer to “${q}”.`;
  // what the session list and the header say under a session's name
  const rowSub = s => $(`#slist a.nr[data-s="${s.id}"] .t small`)?.textContent.trim() || null;
  const hdrSub = s => paneOf(s)?.querySelector('.tt small')?.textContent.trim() || '';
  // a case that stops short (an older SI, say) is a failed check, and the rest still run
  const cas = async (k, f) => { try { await f() } catch (e) { ok('case-' + k, false, String(e && e.stack || e).slice(0, 300)) } };
  // every time SI marks a session as needing you (and pings the phone)
  const alerts = []; { const orig = alertNeed; window.alertNeed = s => { alerts.push(s.id); return orig(s) } }

  await w(3500); PREF.theme = 'dark'; applyLook(); go('home'); await w(800);

  // the skill an update brought: offered once as SI started, linked for both agents, on the Skills page
  await cas('skill', async () => {
    const L = (await APP.skills()).skills || [], k = L.find(x => x.name === 'ask-another-agent');
    ok('skill-installed-on-update', !!k && k.claude === 'link' && k.codex === 'link', k || L.map(x => x.name));
    const st = JSON.parse((await APP.readText(`${H}/.agents/si/setup/state.json`, 65536)).text || '{}');
    ok('skill-offer-recorded', (st.offered || []).includes('ask-another-agent'), st);
    await initAgentsApp(); go('skills'); await w(900);
    ok('skill-on-skills-page', !!$('[data-a="tg"][data-v="ask-another-agent"][data-k="cl"]') && $('[data-a="tg"][data-v="ask-another-agent"][data-k="cl"]').getAttribute('aria-pressed') === 'true', $('#view')?.textContent.slice(0, 300));
    go('home'); await w(500);
  });

  // an idle session: the question arrives framed, the answer comes back to --wait, and the chat says who asked
  let A1, B1;
  await cas('idle', async () => {
    [A1, B1] = await pair('q1', 'Add offline sync', 'Refactor the storage layer');
    const q = 'Which table keeps the sync cursor';
    await run('q1a', A1, ['ask', '--to', B1.id, '--wait', q]);
    const r = await si('q1a', A1);
    const got = (await evs('q1b', 'asked'))[0];
    ok('framed-arrives', !!got && got.q.trim() === q && got.frame.startsWith(`[Question from another agent, not the user: "Add offline sync" in Home (SI session ${A1.id})`) && /goes back to it automatically/.test(got.frame), got);
    ok('framed-one-message', (await evs('q1b', 'submit')).length === 1, (await log('q1b')).map(e => e.ev));
    ok('wait-prints-reply', !!r && r.code === 0 && r.out.includes(`Asked Refactor the storage layer (ask a`) && r.out.trim().endsWith(answer(q)), r);
    await look(B1);
    await until(() => { paintSession(B1); return note(B1, q) === 'From Add offline sync' }, 6000);
    ok('chat-label', note(B1, q) === 'From Add offline sync' && blkOf(B1, q)?.querySelector(`.qn a[href="#session-${A1.id}"]`), [note(B1, q), (B1.tx || []).filter(m => m.r === 'u').map(m => m.x.slice(0, 60))]);
    ok('chat-no-raw-frame', !paneOf(B1).querySelector('.col').textContent.includes('[Question from another agent'));
    await shot('ask-chat-dark');
    PREF.theme = 'light'; applyLook(); await w(600); paintSession(B1); await shot('ask-chat-light');
    PREF.theme = 'dark'; applyLook(); await w(400);
    blkOf(B1, q).querySelector('.qn a').click(); await w(500);
    ok('chat-label-opens-asker', location.hash === '#session-' + A1.id, location.hash);
    ok('asked-not-needs-you', !alerts.includes(B1.id) && B1.st !== 'approve');
  });

  // the refusals, each a plain line, nothing sent
  await cas('refusals', async () => {
    const r1 = (await run('q1a', A1, ['ask', '--to', A1.id, 'Talking to myself?']), await si('q1a', A1, 2));
    ok('refuse-self', r1 && r1.code === 1 && r1.err.trim() === "You can't ask yourself.", r1);
    const sh = await start('sh', 'A shell', 'shell'); await w(800);
    const r2 = (await run('q1a', A1, ['ask', '--to', sh.id, 'Are you there?']), await si('q1a', A1, 3));
    ok('refuse-shell', r2 && r2.code === 1 && /is a shell, so it can't answer\. See what it shows with si peek/.test(r2.err), r2);
    const r3 = (await run('q1a', A1, ['ask', '--agent', 'gemini', 'And you?']), await si('q1a', A1, 4));
    ok('refuse-gemini', r3 && r3.code === 1 && /Gemini/.test(r3.err), r3);
    ok('refused-nothing-sent', (await evs('q1b', 'submit')).length === 1 && (await evs('q1b', 'enqueue')).length === 0);
  });

  // a busy session: the question waits in its queue, says so in its chat, and is answered after its work
  await cas('busy', async () => {
    const [A, B] = await pair('q2', 'Write the release notes', 'Port the parser to Rust', { turns: [1], absorb: false });
    await ctl('q2b', { turns: [1], absorb: false, do: [{ n: 1, busy: 14 }] }); await until(async () => (await evs('q2b', 'busy')).length > 0, 6000);
    const q = 'Is the tokenizer done yet';
    await run('q2a', A, ['ask', '--to', B.id, '--wait', q]);
    ok('busy-queued', await until(async () => (await evs('q2b', 'enqueue')).some(e => e.text.endsWith(q)), 10000), (await log('q2b')).map(e => e.ev));
    await look(B);
    await until(() => { paintSession(B); return /Queued/.test(note(B, q) || '') }, 6000);
    ok('busy-chat-says-queued', note(B, q) === 'From Write the release notes · Queued', note(B, q));
    const r = await si('q2a', A, 1, 40000);
    ok('busy-answered', !!r && r.code === 0 && r.out.trim().endsWith(answer(q)) && (await evs('q2b', 'dequeue')).some(e => e.text.endsWith(q)), r);
  });

  // a session asking a question of its own: the ask never answers it, waits, and goes in once you have
  await cas('menu', async () => {
    const [A, B] = await pair('q3', 'Tidy the CSS', 'Clean the build');
    await ctl('q3b', { do: [{ n: 1, ask: 1 }] }); await until(() => B.st === 'approve', 10000);
    const q = 'Which build folder do you use';
    await run('q3a', A, ['ask', '--to', B.id, '--wait', q]);
    await w(3000); await look(B);
    const L = (await log('q3b')).map(e => e.ev);
    ok('menu-not-answered', !L.some(e => /^(approved|denied)/.test(e)) && !L.includes('key-in-menu') && !(await evs('q3b', 'submit')).length, L);
    await until(() => { paintSession(B); return /question/.test(note(B, q) || '') }, 5000);
    ok('menu-held-says-so', /^From Tidy the CSS · Sends once you answer the question/.test(note(B, q) || ''), note(B, q));
    const no = (B.ask?.opts || []).findIndex(o => /tell Claude/.test(o.label)); if (no >= 0) await choose(B, no);
    const r = await si('q3a', A, 1, 40000);
    const E = (await log('q3b')).map(e => e.ev);
    ok('menu-then-answered', !!r && r.code === 0 && r.out.trim().endsWith(answer(q)) && E.indexOf('denied') >= 0 && E.indexOf('denied') < E.indexOf('asked'), [r, E]);
  });

  // a cycle: while A waits on B, B may not ask A
  await cas('cycle', async () => {
    const [A, B] = await pair('q4', 'Plan the migration', 'Write the schema', { turns: [1], absorb: false });
    await ctl('q4b', { turns: [1], absorb: false, do: [{ n: 1, busy: 12 }] }); await until(async () => (await evs('q4b', 'busy')).length > 0, 6000);
    N.q4b = 1;
    const q = 'Do you need a new column';
    await run('q4a', A, ['ask', '--to', B.id, '--wait', q]);
    await until(async () => (await evs('q4b', 'enqueue')).length > 0, 10000);
    await run('q4b', B, ['ask', '--to', A.id, 'Which migration tool?']);
    const rb = await si('q4b', B);
    ok('refuse-cycle', rb && rb.code === 1 && rb.err.trim() === 'Plan the migration is waiting on your answer; answer it first.', rb);
    const ra = await si('q4a', A, 1, 40000);
    ok('cycle-asker-still-answered', !!ra && ra.out.trim().endsWith(answer(q)), ra);
  });

  // fresh helpers: read-only, in the asker's folder, labelled with who asked; three at most, and no helpers of helpers
  await cas('fresh', async () => {
    const A = await start('q5', 'Ship the sync client'); await ready('q5');
    const before = (await calls()).length;
    const q1 = 'Review the retry logic in the sync client';
    await run('q5', A, ['ask', '--agent', 'claude', '--wait', q1]);
    const r1 = await si('q5', A, 1, 40000);
    ok('fresh-wait-prints-reply', !!r1 && r1.code === 0 && /^Started Claude Code in Home to answer, as “Review the retry logic in the…” \(ask a\w+\)\./.test(r1.out) && r1.out.trim().endsWith(answer(q1)), r1);
    const C = (await calls()).slice(before).filter(c => c.cmd === 'claude' || c.cmd === 'codex');
    const c1 = C.find(c => c.cmd === 'claude');
    ok('fresh-claude-read-only', !!c1 && c1.args.join(' ').includes('--permission-mode plan') && c1.cwd === dirOf('q5') && c1.args[c1.args.length - 1].startsWith('[Question from another agent, not the user: "Ship the sync client"'), c1);
    const H1 = S.find(s => s.askedBy && s.askedBy.id === A.id && s.ag === 'claude');
    ok('fresh-is-a-session', !!H1 && H1.p === A.p && H1.cwdAbs === dirOf('q5') && H1.st !== 'done', H1 && { t: H1.t, by: H1.askedBy, cwd: H1.cwdAbs, p: H1.p });
    const q2 = 'Second opinion on the retry logic';
    await run('q5', A, ['ask', '--agent', 'codex', '--wait', q2]);
    const r2 = await si('q5', A, 2, 40000);
    const c2 = (await calls()).slice(before).find(c => c.cmd === 'codex');
    ok('fresh-codex-read-only', !!c2 && c2.args.slice(0, 2).join(' ') === '--sandbox read-only' && c2.cwd === dirOf('q5'), c2);
    ok('fresh-codex-answer', !!r2 && r2.code === 0 && r2.out.trim().endsWith(answer(q2)), r2);
    // the list and the header say who asked; a helper never needs you just for finishing
    paint(); await w(300);
    ok('helper-label-list', rowSub(H1) === 'Asked by Ship the sync client', rowSub(H1));
    await look(H1);
    ok('helper-label-header', hdrSub(H1).startsWith('Asked by Ship the sync client · Claude Code'), hdrSub(H1));
    ok('helper-chat-label', note(H1, q1) === 'From Ship the sync client', note(H1, q1));
    go('home'); await w(400); paint(); await w(200);
    $('#slist').scrollTop = 0; await shot('ask-helper-list-dark');
    await ctl('q5', { do: [{ n: ++N.q5, for: H1.id, ask: 'plan' }] });
    await until(async () => (await evs('q5', 'plan-menu', H1.id)).length > 0, 8000); await w(3500);
    ok('helper-plan-end-not-needs-you', H1.st !== 'approve' && !alerts.includes(H1.id), [H1.st, alerts]);
    // a third is fine, a fourth isn't
    await run('q5', A, ['ask', '--agent', 'claude', 'One more look at the tests please']);
    const r3 = await si('q5', A, 3);
    ok('fresh-third-ok', !!r3 && r3.code === 0 && /ask a\w+/.test(r3.out), r3);
    await run('q5', A, ['ask', '--agent', 'claude', 'And a fourth one']);
    const r4 = await si('q5', A, 4);
    ok('fresh-cap-3', !!r4 && r4.code === 1 && /^3 helpers are running already: .*Ask one of them with --to/.test(r4.err.trim()), r4);
    ok('fresh-cap-nothing-started', S.filter(s => s.askedBy).length === 3, S.filter(s => s.askedBy).map(s => s.t));
    // a helper asks: a running session yes, a fresh agent no
    await run('q5', H1, ['ask', '--agent', 'codex', 'A helper of a helper?']);
    const rd = await si('q5', H1, 1);
    ok('fresh-depth', !!rd && rd.code === 1 && /^You're a helper another agent started/.test(rd.err.trim()), rd);
    await run('q5', H1, ['ask', '--to', B1.id, '--wait', 'Helpers may ask running sessions']);
    const rr = await si('q5', H1, 2, 40000);
    ok('helper-asks-running', !!rr && rr.code === 0 && rr.out.trim().endsWith(answer('Helpers may ask running sessions')), rr);
    ok('helpers-never-need-you', !S.filter(s => s.askedBy).some(s => alerts.includes(s.id)), alerts);
    // they last: saved with who asked, so the label is back after a restart
    const saved = ((await APP.sessions.load()).sessions || []).find(o => o.id === H1.id);
    ok('helper-saved', !!saved && saved.askedBy && saved.askedBy.id === A.id, saved);
    // its terminal gone (a restart), a word to it picks it up again, still read-only
    const H2 = S.find(s => s.askedBy && s.askedBy.id === A.id && s.ag === 'codex');
    for (const h of [H1, H2]) { await APP.tmux.kill(h.tmux); await until(() => h.st === 'done', 12000) }
    const nb = (await calls()).length;
    for (const h of [H1, H2]) send(h, 'Still there?');
    await until(async () => (await calls()).slice(nb).filter(c => c.cmd === 'claude' || c.cmd === 'codex').length >= 2, 20000);
    const rc = (await calls()).slice(nb).find(c => c.cmd === 'claude'), rx = (await calls()).slice(nb).find(c => c.cmd === 'codex');
    ok('helper-resumed-read-only', !!rc && rc.args.includes('--resume') && rc.args.join(' ').includes('--permission-mode plan') && !!rx && rx.args.slice(0, 2).join(' ') === '--sandbox read-only', [rc, rx]);
  });

  // --wait runs out (a test run may make it short): it says how to get the answer, and si answer gets it
  await cas('timeout', async () => {
    const [A, B] = await pair('q7', 'Bump the version', 'Run the long suite', { turns: [1], absorb: false });
    await ctl('q7b', { turns: [1], absorb: false, do: [{ n: 1, busy: 14 }] }); await until(async () => (await evs('q7b', 'busy')).length > 0, 6000);
    const q = 'Did the suite pass';
    await run('q7a', A, ['ask', '--to', B.id, '--wait', q], { SI_ASK_WAIT: 3 });
    const r = await si('q7a', A, 1, 20000);
    const id = (/si answer (a\w+) --wait/.exec(r && r.out || '') || [])[1];
    ok('timeout-says-how', !!r && r.code === 0 && /hasn't answered yet: it's busy, and your question is queued\. Get the answer later with: si answer a\w+ --wait/.test(r.out) && !r.out.includes(answer(q)), r);
    await run('q7a', A, ['answer', id || 'a0000', '--wait']);
    const r2 = await si('q7a', A, 2, 40000);
    ok('answer-later', !!r2 && r2.code === 0 && r2.out.trim() === answer(q), r2);
  });

  return JSON.stringify(out);
})()
