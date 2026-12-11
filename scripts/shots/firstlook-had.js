/* Checks that SI's first look leaves someone who already uses SI alone (the example world: SI has notes, sessions and
   a conversation):
     SI_SHOTS_OUT=/tmp/fl sh scripts/shots/take.sh scripts/shots/firstlook-had.js
   SI doesn't ask, writes nothing of its own for it, and the Memory page is where to ask it to look around. */
(async () => {
  const w = ms => new Promise(r => setTimeout(r, ms));
  const until = async (f, ms = 8000) => { for (const t0 = Date.now(); !f() && Date.now() - t0 < ms;) await w(100); return f() };
  const out = { fail: [] }; const ok = (k, v, seen) => { out[k] = v ? true : (seen === undefined ? false : seen); if (!v) out.fail.push(k) };
  const H = APP.home, W = H.slice(0, H.lastIndexOf('/'));
  const rd = async p => (await APP.readText(p, 4 << 20)).text ?? null;
  await w(3500); go('home'); await w(1500); await until(() => FL.st);
  ok('not-first', FL.st?.first === false && FL.st?.record === null, FL.st);
  MAIN.shown = true; MAIN.msgs = briefMerge(MAIN.msgs); paintMain(); await w(600);
  ok('not-asked', !$('.flo') && !MAIN.msgs.some(m => m.r === 'f'), MAIN.msgs.map(m => m.r).join(''));
  ok('nothing-written', await rd(H + '/.agents/si/setup/state.json') === null && await rd(H + '/.agents/si/setup/inventory.json') === null);
  // the example world's own AGENTS.md and skills stay as they are; nothing was linked or wired
  ok('nothing-installed', /^# Agents\n/.test(await rd(H + '/.agents/AGENTS.md') || '') && await rd(H + '/.agents/skills/debugging/SKILL.md') === null && await rd(H + '/.claude/CLAUDE.md') === null);
  const C = ((await rd(W + '/calls.jsonl')) || '').split('\n').filter(Boolean).map(l => JSON.parse(l));
  ok('nobody-asked', !C.some(c => c.cmd === 'first-look' || (c.cmd === 'claude' && c.args[0] === 'auth')));
  go('memory'); await w(800);
  ok('memory-asks', $('#main [data-fl=again]')?.textContent === 'Look around' && /Share with every agent/.test($('#main .ph .acts')?.textContent || ''));
  return JSON.stringify(out);
})()
