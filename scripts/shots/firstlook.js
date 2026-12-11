/* Checks for SI's first look (ui/setup.js, app/setup.js), on the computer before SI (world.py fresh):
     SI_WORLD=fresh SI_SHOTS_OUT=/tmp/fl sh scripts/shots/take.sh scripts/shots/firstlook.js scripts/shots/firstlook2.js
   This half, SI's first start: its chat opens with SI's question, and Not now keeps that answer and changes nothing
   else. firstlook2.js, after a restart, checks it isn't asked again, then asks from the Memory page and looks around.
   Prints SI_TEST> {...}; "fail" lists the checks that didn't pass. */
(async () => {
  const w = ms => new Promise(r => setTimeout(r, ms));
  const frames = n => new Promise(r => { const f = () => (--n ? requestAnimationFrame(f) : r()); requestAnimationFrame(f) });
  const quiet = () => document.querySelectorAll('.toast,.bsay').forEach(e => e.remove());
  const shot = async (name, ms = 900) => { await w(ms); quiet(); await frames(4); await w(120); console.log('si:shot ' + name); await w(300) };
  const until = async (f, ms = 8000) => { for (const t0 = Date.now(); !f() && Date.now() - t0 < ms;) await w(100); return f() };
  const out = { fail: [] }; const ok = (k, v, seen) => { out[k] = v ? true : (seen === undefined ? false : seen); if (!v) out.fail.push(k) };
  const H = APP.home, W = H.slice(0, H.lastIndexOf('/')), SET = H + '/.agents/si/setup';
  const rd = async p => (await APP.readText(p, 4 << 20)).text ?? null;
  const calls = async () => ((await rd(W + '/calls.jsonl')) || '').split('\n').filter(Boolean).map(l => JSON.parse(l));
  const untouched = async () => [await rd(H + '/.agents/AGENTS.md'), await rd(H + '/.agents/skills/debugging/SKILL.md'), await rd(H + '/.claude/CLAUDE.md'), await rd(SET + '/inventory.json')].every(x => x === null)
    && await rd(H + '/.codex/AGENTS.md') === '# Codex\n\n- Use two spaces in TypeScript.\n' && /Sam's own/.test(await rd(H + '/.agents/skills/cold-read/SKILL.md'));

  await w(3500); PREF.theme = 'dark'; applyLook(); go('home'); await w(1200);
  await until(() => FL.st && $('#mcol .flo'));

  // the first start: SI's chat, with SI's question as its first message
  ok('first', FL.st?.first === true && FL.st?.record?.choice === 'offer', FL.st);
  ok('asked', talking() && MAIN.msgs.length === 1 && MAIN.msgs[0].r === 'f' && $$('#mcol .flo [data-fl]').map(b => b.dataset.fl).join() === 'pack,look,later', MAIN.msgs.map(m => m.r));
  const t = $('#mcol .flo')?.textContent || '';
  ok('says-what-it-reads', /your projects and their READMEs, your notes and Markdown files, and the tools you have installed/.test(t) && /I never open keys, passwords, \.env files, SSH, browsers or mail\./.test(t) && /What I read goes to Claude, the AI I run on\./.test(t), t);
  ok('pack-on', $('#mcol .flo .tg')?.getAttribute('aria-pressed') === 'true');
  // Sam has a cold-read of their own, so the pack has one skill fewer to add
  ok('pack-says', $('#flph')?.textContent === 'Working rules for Claude Code, Codex and Gemini CLI, and 11 skills, like debugging and git worktrees. Nothing of yours is replaced.', $('#flph')?.textContent);
  ok('buttons', $('#mcol [data-fl=look]')?.textContent === 'Look around' && $('#mcol [data-fl=later]')?.textContent === 'Not now');
  const r0 = JSON.parse(await rd(SET + '/state.json') || 'null');
  ok('offer-kept', r0?.choice === 'offer' && r0?.anchor?.sid === null && r0?.anchor?.n === 0, r0);
  ok('nothing-yet', await untouched());
  await shot('first-look-dark');
  PREF.theme = 'light'; applyLook(); await shot('first-look-light'); PREF.theme = 'dark'; applyLook(); await w(300);

  // the switch, and the label beside it, turn the starter pack off and on
  $('#mcol .flp b').click(); await w(100); const off = $('#mcol .flo .tg')?.getAttribute('aria-pressed');
  $('#mcol .flo .tg').click(); await w(100);
  ok('pack-switch', off === 'false' && FL.pack === true && $('#mcol .flo .tg')?.getAttribute('aria-pressed') === 'true', off);

  // Not now: the question goes, Home is as it was, and nothing was installed, listed or asked
  $('#mcol [data-fl=later]').click(); await w(500);
  ok('not-now', !$('.flo') && !talking() && !!$('#mchips .chip') && /Look around any time from the Memory page\./.test($('.toast')?.textContent || ''), $('.toast')?.textContent);
  await FL.q;
  const r1 = JSON.parse(await rd(SET + '/state.json') || 'null');
  ok('not-now-kept', r1?.choice === 'later', r1);
  ok('not-now-changed-nothing', await untouched());
  const C = await calls();
  ok('not-now-asked-nobody', !C.some(c => c.cmd === 'first-look' || (c.cmd === 'claude' && (c.args.includes('--add-dir') || c.args[0] === 'auth'))), C.map(c => c.cmd + ' ' + c.args.join(' ').slice(0, 80)));
  return JSON.stringify(out);
})()
