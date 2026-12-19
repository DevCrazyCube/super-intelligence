/* Checks for what the chat sends to an agent's terminal, on the example world:
     SI_SHOTS_OUT=/tmp/chatsend-shots sh scripts/shots/take.sh scripts/shots/chatsend.js
   Each case starts a session in a folder of its own under ~/cs, with a .standin.json that makes the stand-in agent draw
   Claude Code's or Codex's terminal (agent.py tui) and says how it behaves: busy turns that queue what's typed, Esc
   while something is queued, a paste that shows as a placeholder and swallows the first Enter, a permission question,
   a slow start, or a terminal that drops every key. The stand-in writes what reached it to .standin.log, so the checks
   read there what really arrived, and the conversation for what the chat shows. Prints SI_TEST> {...} with every
   check; "fail" lists the ones that didn't pass. */
(async () => {
  const w = ms => new Promise(r => setTimeout(r, ms));
  const frames = n => new Promise(r => { const f = () => (--n ? requestAnimationFrame(f) : r()); requestAnimationFrame(f) });
  const until = async (f, ms = 8000) => { for (const t0 = Date.now(); !(await f()) && Date.now() - t0 < ms;) await w(150); return !!(await f()) };
  const out = { fail: [] }; const ok = (k, v, seen) => { out[k] = v ? true : (seen === undefined ? false : seen); if (!v) out.fail.push(k) };
  const quiet = () => document.querySelectorAll('.toast,.bsay').forEach(e => e.remove());
  const shot = async name => { await w(500); quiet(); await frames(3); await w(120); console.log('si:shot ' + name); await w(300) };
  const H = APP.home, dirOf = c => `${H}/cs/${c}`;
  const ctl = (c, o) => APP.writeText(`${dirOf(c)}/.standin.json`, JSON.stringify(o));
  const log = async c => { const r = await APP.readText(`${dirOf(c)}/.standin.log`, 4 << 20); return (r && r.text || '').split('\n').filter(Boolean).map(l => JSON.parse(l)) };
  const got = async (c, text, evs = ['submit', 'enqueue', 'dequeue', 'absorb']) => (await log(c)).some(e => evs.includes(e.ev) && e.text === text);
  const evs = async (c, ev) => (await log(c)).filter(e => e.ev === ev);
  const users = s => (s.tx || []).filter(m => m.r === 'u').map(m => m.x);
  // what the chat shows for a message: its bubble's note ('' when it's a plain message of yours), or null when it isn't there
  const blkOf = (s, text) => { const col = s.main ? $('#mcol') : paneOf(s)?.querySelector('.col'); return [...(col ? col.querySelectorAll('.blk') : [])].filter(b => b.querySelector('.mu')?.textContent.trim() === text).pop() };
  const note = (s, text) => { const b = blkOf(s, text); return b ? (b.querySelector('.qn')?.textContent.trim() || '') : null };
  const press = (s, text, label) => { const b = [...(blkOf(s, text)?.querySelectorAll('.qn button') || [])].find(x => x.textContent.trim() === label); if (b) b.click(); return !!b };
  const look = async s => { go('session-' + s.id); await w(700); await pollTranscript(s); paintSession(s) };
  const ready = async c => until(async () => (await evs(c, 'ready')).length > 0, 20000);
  const start = async (c, ag = 'claude', o = {}) => {
    await ctl(c, o);
    const id = await startSession({ ag, pid: ensureProject(ROOT).id, cwd: '~/cs/' + c, q: '', quiet: true });
    return SS[id];
  };
  const took = async (s, text, ms = 8000) => until(async () => { await pollTranscript(s); return users(s).includes(text) }, ms);
  // nothing left on its way: each bubble gave way to its copy in the conversation
  const clear = async s => until(async () => { await pollTranscript(s); return !(s.pend || []).length }, 4000);
  const pends = s => (s.pend || []).map(p => [p.x, typeof PQ === 'undefined' ? '' : PQ.state(p, s.ag), p.err || '']);

  await w(3500); PREF.theme = 'dark'; applyLook(); go('home'); await w(800);

  // a message to an agent that isn't busy: in the chat at once, then a plain message of yours
  {
    const s = await start('idle'); await ready('idle'); await look(s);
    send(s, 'Hello there'); paintSession(s);
    ok('idle-shown-at-once', note(s, 'Hello there') !== null, note(s, 'Hello there'));
    ok('idle-taken', await took(s, 'Hello there') && (await until(() => { paintSession(s); return note(s, 'Hello there') === '' }, 4000)) && await clear(s), [note(s, 'Hello there'), pends(s)]);
  }

  // three messages sent at once arrive one by one, whole and in order
  {
    const s = await start('burst'); await ready('burst'); await look(s);
    for (const x of ['First of three', 'Second of three', 'Third of three']) send(s, x);
    const L0 = async () => (await log('burst')).filter(e => ['submit', 'enqueue'].includes(e.ev)).map(e => e.text);
    await until(async () => (await L0()).length >= 3, 12000);
    const L = await L0();
    ok('burst-whole-in-order', JSON.stringify(L) === JSON.stringify(['First of three', 'Second of three', 'Third of three']), L);
  }

  // cause 1: while it works, what you send is queued by Claude Code, and the chat says so only once its queue has it;
  // then it's taken in, in order
  {
    const s = await start('busy', 'claude', { turns: [7, 1, 1], absorb: false }); await ready('busy'); await look(s);
    send(s, 'Start a long job'); await took(s, 'Start a long job');
    send(s, 'Second while busy'); send(s, 'Third while busy');
    await until(async () => (await evs('busy', 'enqueue')).length >= 2, 8000);
    await until(() => { paintSession(s); return note(s, 'Third while busy') === 'Queued' }, 5000);
    ok('busy-queued', note(s, 'Second while busy') === 'Queued' && note(s, 'Third while busy') === 'Queued', [note(s, 'Second while busy'), note(s, 'Third while busy')]);
    const order = [...paneOf(s).querySelectorAll('.col .mu')].map(e => e.textContent.trim()).filter(t => /while busy$/.test(t));
    ok('busy-in-order', JSON.stringify(order) === JSON.stringify(['Second while busy', 'Third while busy']), order);
    await shot('chatsend-queued-dark');
    ok('busy-taken', await took(s, 'Third while busy', 16000) && JSON.stringify(users(s).slice(-2)) === JSON.stringify(['Second while busy', 'Third while busy']), users(s).slice(-3));
    await until(() => { paintSession(s); return note(s, 'Third while busy') === '' }, 4000);
    ok('busy-no-label-left', note(s, 'Second while busy') === '' && note(s, 'Third while busy') === '' && await clear(s), [note(s, 'Second while busy'), note(s, 'Third while busy'), pends(s)]);
  }

  // cause 1: a message that never reached it doesn't say Queued forever: it says it wasn't sent, and Retry sends it
  {
    const s = await start('deaf', 'claude', { deaf: true }); await ready('deaf'); await look(s);
    send(s, 'Anyone there?'); await w(4000); paintSession(s);
    ok('lost-not-called-queued', note(s, 'Anyone there?') !== 'Queued', note(s, 'Anyone there?'));
    await until(() => { paintSession(s); return /^Not sent/.test(note(s, 'Anyone there?') || '') }, 20000);
    ok('lost-says-not-sent', /^Not sent/.test(note(s, 'Anyone there?') || ''), note(s, 'Anyone there?'));
    await shot('chatsend-notsent-dark');
    await ctl('deaf', {}); await w(600);
    ok('lost-retry', press(s, 'Anyone there?', 'Retry') && await took(s, 'Anyone there?'), note(s, 'Anyone there?'));
  }

  // cause 2: Esc in the terminal while a message is queued: Claude Code puts it back in its input line, unsent. The
  // chat says so, and Send now sends it
  {
    const s = await start('esc', 'claude', { turns: [12, 1], absorb: false }); await ready('esc'); await look(s);
    send(s, 'A long task'); await took(s, 'A long task');
    send(s, 'Queued, then stopped'); await until(async () => (await evs('esc', 'enqueue')).length > 0, 6000);
    await w(1200); await APP.tmux.keys(s.tmux, 'Escape');
    await until(async () => (await evs('esc', 'popAll')).length > 0, 4000);
    await until(() => { paintSession(s); return /input line/.test(note(s, 'Queued, then stopped') || '') }, 6000);
    ok('esc-back-says-so', /^Not sent.*input line/.test(note(s, 'Queued, then stopped') || '') && !(await got('esc', 'Queued, then stopped', ['submit', 'dequeue'])), [note(s, 'Queued, then stopped'), (await log('esc')).map(e => e.ev)]);
    await shot('chatsend-back-dark');
    ok('esc-send-now', press(s, 'Queued, then stopped', 'Send now') && await took(s, 'Queued, then stopped'), note(s, 'Queued, then stopped'));
  }

  // cause 3: you scrolled back in the Terminal tab (tmux's history view): a message from the chat still arrives
  {
    const s = await start('scroll'); await ready('scroll'); await look(s);
    send(s, 'Warm up'); await took(s, 'Warm up');
    await APP.tmux.scroll(s.tmux, -5); await w(300);
    send(s, 'Sent while scrolled back');
    ok('copy-mode-arrives', await got('scroll', 'Sent while scrolled back') || await until(() => got('scroll', 'Sent while scrolled back'), 6000));
    ok('copy-mode-shown', await took(s, 'Sent while scrolled back', 4000), users(s).slice(-2));
  }

  // cause 4: several lines show as a paste placeholder, and the Enter right after the paste is swallowed: SI presses it
  // again, and only as often as it takes
  {
    const s = await start('paste'); await ready('paste'); await look(s);
    const text = 'Line one of three\nLine two\nLine three';
    send(s, text);
    ok('paste-arrives', await until(() => got('paste', text), 8000), (await log('paste')).map(e => e.ev));
    ok('paste-shown', await took(s, text, 4000), users(s).slice(-1));
    ok('paste-sent-once', (await evs('paste', 'submit')).filter(e => e.text === text).length === 1);
  }

  // cause 5: a message sent while a permission question is open never answers it: it waits, and goes in once you have
  {
    const s = await start('menu', 'claude', {}); await ready('menu'); await look(s);
    await ctl('menu', { do: [{ n: 1, ask: 1 }] });
    await until(() => s.st === 'approve', 10000);
    send(s, 'Use 2 spaces, not tabs'); await w(2500); paintSession(s);
    const L = (await log('menu')).map(e => e.ev);
    ok('menu-not-answered', !L.some(e => /^(approved|denied)/.test(e)) && !L.includes('key-in-menu'), L);
    ok('menu-held-says-so', /question/.test(note(s, 'Use 2 spaces, not tabs') || ''), note(s, 'Use 2 spaces, not tabs'));
    await shot('chatsend-held-dark');
    const no = (s.ask?.opts || []).findIndex(o => /tell Claude/.test(o.label));
    if (no >= 0) await choose(s, no);
    ok('menu-then-sent', await until(() => got('menu', 'Use 2 spaces, not tabs'), 10000) && (await log('menu')).findIndex(e => e.ev === 'denied') < (await log('menu')).findIndex(e => e.text === 'Use 2 spaces, not tabs'), (await log('menu')).map(e => e.ev));
    ok('menu-then-shown', await took(s, 'Use 2 spaces, not tabs', 4000), users(s).slice(-1));
  }

  // cause 6: typed before the agent is ready (a slow start): SI waits for its input line instead of losing it
  {
    const s = await start('slow', 'claude', { slow: 5 }); await w(400); await look(s);
    send(s, 'Typed while it starts');
    ok('slow-start-arrives', await until(() => got('slow', 'Typed while it starts'), 20000), (await log('slow')).map(e => e.ev));
    ok('slow-start-shown', await took(s, 'Typed while it starts', 4000), users(s));
  }

  // cause 6: a Codex session started again (its terminal was gone) with a message: it goes in once Codex is up
  {
    const s = await start('codex', 'codex'); await ready('codex');
    await APP.tmux.kill(s.tmux); await until(() => s.st === 'done', 12000);
    await ctl('codex', { slow: 6 }); await look(s);
    send(s, 'Pick it up again');
    ok('revive-arrives', await until(() => got('codex', 'Pick it up again'), 25000), (await log('codex')).map(e => e.ev));
    ok('revive-shown', await took(s, 'Pick it up again', 6000), [users(s), pends(s)]);
  }

  // Codex keeps no log of its queue: a message it queued stays Queued while its screen shows it, then is taken in
  {
    const s = await start('cq', 'codex', { turns: [22, 1] }); await ready('cq'); await look(s);
    send(s, 'Codex long task'); await took(s, 'Codex long task');
    send(s, 'Codex queued one'); await w(15000); paintSession(s);
    ok('codex-queued-stays', note(s, 'Codex queued one') === 'Queued', note(s, 'Codex queued one'));
    ok('codex-queued-taken', await took(s, 'Codex queued one', 14000), users(s).slice(-2));
  }

  // cause 7: two sessions in one folder. The second has written nothing yet when the first writes again: its chat must
  // never show the first one's conversation, and what you send it shows in its own
  {
    // the first one is at work, writing to its conversation every moment
    const a = await start('same', 'claude', { turns: [24, 1], step: 1.5 }); await ready('same'); await look(a);
    send(a, 'A says one'); await took(a, 'A says one', 20000);
    const b = await start('same'); await until(async () => (await evs('same', 'ready')).length >= 2, 20000); await look(b);
    let saw = false; for (const t0 = Date.now(); Date.now() - t0 < 18000;) { await pollTranscript(b); saw = saw || users(b).some(x => /^A says/.test(x)) || (b.tx || []).some(m => m.r === 't'); await w(1000) }
    ok('own-file-before', !saw, users(b));
    send(b, 'B says hi');
    ok('own-file-after', await took(b, 'B says hi') && !users(b).some(x => /^A says/.test(x)), users(b));
  }

  // cause 2 and 7, SI's own chat: a question asked while SI is still at work on something else is queued; Stop stops
  // that work and SI's question goes in. The same question asked twice shows twice, once each
  {
    const sm = `${H}/.agents/si/main/.standin.json`, mlog = async () => { const r = await APP.readText(`${H}/.agents/si/main/.standin.log`, 4 << 20); return (r && r.text || '').split('\n').filter(Boolean).map(l => JSON.parse(l)) };
    await APP.writeText(sm, JSON.stringify({ turns: [1], absorb: false }));
    go('home'); MAIN.shown = true; await w(600);
    mainAsk('First question for SI');
    await until(() => MAIN.on, 20000); await until(async () => (await mlog()).some(e => e.ev === 'reply'), 20000);
    await until(() => !MAIN.wait, 15000);
    await APP.writeText(sm, JSON.stringify({ turns: [1], absorb: false, do: [{ n: 1, busy: 25 }] }));
    await until(async () => (await mlog()).some(e => e.ev === 'busy'), 6000); await w(800);
    mainAsk('Second question, asked while busy');
    await until(async () => (await mlog()).some(e => e.ev === 'enqueue'), 8000);
    await w(1500); mainStop();
    ok('main-stop-sends-it', await until(async () => (await mlog()).some(e => e.ev === 'submit' && e.text === 'Second question, asked while busy'), 8000), (await mlog()).map(e => e.ev));
    ok('main-stop-shown', await until(async () => { await pollTranscript(MAIN); return users(MAIN).includes('Second question, asked while busy') }, 8000), users(MAIN).slice(-2));
    await until(() => !MAIN.wait, 20000);
    const count = () => { paintMain(); return $$('#mcol .mu').filter(e => e.textContent.trim() === 'First question for SI').length };
    const n0 = count(), seen = [];
    mainAsk('First question for SI');
    for (let i = 0; i < 30; i++) { await w(100); seen.push(count()) }
    ok('main-repeat-once-each', seen.every(n => n === n0 + 1), [n0, [...new Set(seen)], pends(MAIN)]);
    await until(async () => { await pollTranscript(MAIN); return users(MAIN).filter(x => x === 'First question for SI').length === 2 }, 10000);
    await until(() => !MAIN.wait, 15000); paintMain();
    ok('main-repeat-taken', users(MAIN).filter(x => x === 'First question for SI').length === 2 && !$$('#mcol .qn').length && await clear(MAIN), [users(MAIN).slice(-3), $$('#mcol .qn').map(e => e.textContent), pends(MAIN)]);
  }

  return JSON.stringify(out);
})()
