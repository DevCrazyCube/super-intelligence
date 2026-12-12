/* The README's tour: walks SI through its screens on the example world and saves a picture of each, dark and light.
   take.sh runs it inside the app; every "si:shot <name>" log makes the app save what is on screen. */
(async () => {
  const w = ms => new Promise(r => setTimeout(r, ms));
  const frames = n => new Promise(r => { const f = () => (--n ? requestAnimationFrame(f) : r()); requestAnimationFrame(f) });
  const quiet = () => document.querySelectorAll('.toast,.bsay').forEach(e => e.remove());
  const shot = async (name, ms = 900) => { await w(ms); quiet(); await frames(4); await w(120); console.log('si:shot ' + name); await w(300) };
  const sess = t => S.find(s => s.t === t);
  const open = async (s, tab, ms = 1700) => { go('session-' + s.id); await w(250); if (s.tab !== tab) { s.tab = tab; setTab(s) } await w(ms) };
  const until = async (ok, ms = 8000) => { for (const t0 = Date.now(); !ok() && Date.now() - t0 < ms;) await w(100) };
  const type = (el, text) => { el.focus(); el.value = text; el.dispatchEvent(new Event('input', { bubbles: true })) };

  // what SI, the main agent, answers when asked what needs you
  const thread = [
    { r: 'u', x: 'What needs me?' },
    { r: 't', k: 'Ran', x: 'si status', d: '', o: '' },
    { r: 't', k: 'Ran', x: 'si peek rpix1 30', d: '', o: '' },
    { r: 't', k: 'Ran', x: 'si transcript rorb1 2', d: '', o: '' },
    { r: 'a', x: `One session is waiting on you:

- **Fix the collision bug** (Claude Code in pixel-garden) wants to run \`cargo test --release physics\`. The fix is in; this runs the physics tests. You can answer it from its chat.

The others are fine:

- **Add a dark mode to Settings** (orbit) is done: 4 files changed, the tests and the type check pass. It asks whether to tone down the yellow habit colour.
- **Export notes to Markdown** (Codex in fieldnotes) is running the export tests.
- **Write tests for the date helpers** finished this morning: 7 tests, all passing.` },
  ];

  // SI's own conversation in the example world (world.py's si_main): it keeps how to answer, then recalls pixel-garden.
  // Read from its transcript the way SI reads it, so the Remembered and Recalled lines are the real ones
  const SI_SID = '5dccc73c-6364-5b80-ad41-fffca7f597fa';
  const siChat = async () => { PREF.mainSid = SI_SID; MAIN.tn = 0; MAIN.tf = null; MAIN.tx = []; await mainPrep(); MAIN.sid = SI_SID; MAIN.created = 0; await pollTranscript(MAIN) };

  await w(3500);
  for (const theme of ['dark', 'light']) {
    PREF.theme = theme; applyLook(); await w(500);

    MAIN.shown = false; go('home'); await shot(`home-${theme}`, 1800);
    type($('#mq'), '/'); await shot(`slash-${theme}`, 700);
    type($('#mq'), ''); if (typeof sgClose === 'function') sgClose();
    MAIN.msgs = thread; MAIN.shown = true; view(); await shot(`si-${theme}`, 1500);
    await siChat(); view(); await until(() => $('#mth .steps')); await shot(`recall-${theme}`, 1500);
    MAIN.shown = false;

    await open(sess('Add a dark mode to Settings'), 'chat'); await shot(`session-${theme}`);
    await open(sess('Add a dark mode to Settings'), 'changes'); await until(() => $('#main .chg') && !$('#main .chg .empty'));
    await shot(`changes-${theme}`, 900);
    await open(sess('Fix the collision bug'), 'chat'); await shot(`ask-${theme}`);
    await open(sess('Export notes to Markdown'), 'chat'); await shot(`codex-${theme}`);
    await open(sess('Shell in dotfiles'), 'term', 2400); await shot(`terminal-${theme}`, 600);

    go('files'); await w(500); await fmGo(ROOT); fm.view = 'icons'; fmPaint(); await shot(`files-${theme}`, 1500);
    const orbit = kids(ROOT).find(n => n.n === 'orbit'); await fmGo(orbit); await w(500);
    fm.view = 'details'; const readme = kids(orbit).find(n => n.n === 'README.md'); fm.sel = new Set([readme]); fm.anchor = readme; fmPaint();
    await shot(`files-project-${theme}`, 1500); fm.view = 'icons'; fm.sel.clear();

    go('skills'); await shot(`skills-${theme}`, 1300);
    go('memory'); await shot(`memory-${theme}`, 1300);
    go('home'); await w(600);
    newSess(); await w(900); type($('#nsq'), 'Add a weekly summary screen: streaks, best day, and a sparkline per habit');
    await shot(`new-${theme}`, 700); closeModal(); await w(600);
    newSess(null, undefined, '', '', 'resume'); await until(() => $('#rlist .rr'), 20000); await shot(`resume-${theme}`, 900); closeModal(); await w(600);
    go('settings'); await until(() => PH && $('#phs .tg')); await shot(`settings-${theme}`, 1300); go('home'); await w(600);
  }

  /* Connectors and sessions on a schedule, after the rest so the pictures above don't change. Each step runs SI's own
     code against the stand-in CLIs that take.sh puts on PATH (clis.py): nothing reaches a real agent or systemd. */
  const C = k => (AU.cn?.items || []).find(x => x.key === k)?.agents || {};
  const signIn = async (k, ag) => { await AU.x.conn.signIn(k, ag); for (const t0 = Date.now(); Date.now() - t0 < 15000; await w(300)) { await cnLoad(); if (C(k)[ag] === 'on') break } };
  await AU.x.conn.add('github', ['claude', 'codex', 'gemini']); await AU.x.conn.add('sentry', ['claude', 'codex']);
  await signIn('github', 'claude'); await signIn('github', 'codex'); await signIn('sentry', 'claude'); await cnLoad();
  const dep = await AU.x.auto.save({ title: 'Update packages', agent: 'claude', cwd: APP.home + '/orbit', prompt: 'Update the packages and run the tests. Start a session for anything that broke.', schedule: { at: '07:00', days: [1, 2, 3, 4, 5] }, until: '09:30', on: true });
  // the morning briefing, run once for real: si run starts it through SI, the stand-in writes it, SI shows it
  await mainNew(); await AU.x.auto.on('morning-briefing', true); await autoLoad();
  await AU.x.auto.run('morning-briefing');
  const brief = () => AU.items.find(a => a.name === 'morning-briefing')?.runs?.find(x => x.st === 'done');
  for (const t0 = Date.now(); !brief() && Date.now() - t0 < 90000;) { await w(500); await autoLoad() }
  // set at its usual time, 08:30, rather than when the pictures were made
  const RL = APP.home + '/.agents/si/automations/morning-briefing.runs.jsonl', at = new Date(); at.setHours(8, 30, 4, 0);
  const ev = ((await APP.readText(RL, 1 << 20)).text || '').split('\n').filter(Boolean).map(l => JSON.parse(l));
  await APP.writeText(RL, ev.map(e => JSON.stringify({ ...e, ...(e.t0 ? { t0: +at } : {}), t: +at + (e.st === 'done' ? 68000 : 0) })).join('\n') + '\n');
  await autoLoad(); AU.text = {}; await autoLoad();
  const key = Object.keys(AU.text)[0];

  for (const theme of ['dark', 'light']) {
    PREF.theme = theme; applyLook(); await w(500);
    go('connectors'); await w(400); $('#main').scrollTop = 0; await shot(`connectors-${theme}`, 1300);
    go('home'); await w(600);
    newSess('orbit', 'claude'); await until(() => $('#nsf')); await w(600);
    type($('#nsq'), 'Update the packages and run the tests. Start a session for anything that broke.');
    $('[data-au=when][data-v=sch]').click(); await w(300); $('#aut').value = '07:00';
    await shot(`schedule-${theme}`, 700); closeModal(); await w(600);
    go('auto-' + (dep.name || dep.saved)); await w(400); $('#main').scrollTop = 0; await shot(`scheduled-${theme}`, 1300);
    if (key) briefOpen(key); await until(() => $('#mcol .brief')); await shot(`briefing-${theme}`, 1500);
  }

  /* AIs, last as well: an OpenRouter key for Claude Code and Ollama's models for Codex, through the stand-in provider
     and server (aistub.py), with a made-up key. Then Agents, with them and the connectors, and Add AI */
  await APP.ai.add({ kind: 'key', provider: 'openrouter', agent: 'claude', key: 'sk-test-si-4f2a', model: 'moonshotai/kimi-k3' });
  await APP.ai.add({ kind: 'local', server: 'ollama', agent: 'codex' }); await aiLoad(); await aiSubsLoad(true);
  for (const theme of ['dark', 'light']) {
    PREF.theme = theme; applyLook(); await w(500);
    go('agents'); await w(400); $('#main').scrollTop = 0; await shot(`agents-${theme}`, 1300);
    aiAdd('key'); await until(() => $('#aiq')); $('[data-ai=sel][data-v=openrouter]').click(); await until(() => $('#aik'));
    $('#aik').value = 'sk-or-v1-made-up-for-the-picture'; $('#aim').value = 'moonshotai/kimi-k3'; $('#aik').blur();
    await shot(`ai-${theme}`, 900); closeModal(); await w(600);
  }
  return 'done';
})()
