/* Checks SI's first look when Claude Code, the AI SI runs on, isn't signed in (the stand-in says so):
     SI_WORLD=fresh SI_SIGNED_OUT=1 SI_SHOTS_OUT=/tmp/fl sh scripts/shots/take.sh scripts/shots/firstlook-out.js
   The starter pack and the list still happen, since those need no AI; SI says plainly why it read nothing, keeps the
   list, and asks its agent nothing. */
(async () => {
  const w = ms => new Promise(r => setTimeout(r, ms));
  const until = async (f, ms = 8000) => { for (const t0 = Date.now(); !f() && Date.now() - t0 < ms;) await w(100); return f() };
  const out = { fail: [] }; const ok = (k, v, seen) => { out[k] = v ? true : (seen === undefined ? false : seen); if (!v) out.fail.push(k) };
  const H = APP.home, W = H.slice(0, H.lastIndexOf('/')), SET = H + '/.agents/si/setup';
  const rd = async p => (await APP.readText(p, 4 << 20)).text ?? null;
  await w(3500); go('home'); await w(1200); await until(() => $('#mcol .flo [data-fl=look]'));
  $('#mcol [data-fl=look]').click();
  await until(() => FL.st?.record?.ai === 'signed-out' && !FL.busy, 30000); await w(600);
  const say = $$('#mcol .ma').at(-1)?.textContent || '';
  ok('says-why', /^I couldn't read any of it: Claude Code isn't signed in\. Run claude in a terminal to sign in, then look around again from the Memory page\. What I found is listed in ~\/\.agents\/si\/setup\/inventory\.json\.$/.test(say), say);
  ok('chat', $$('#mcol .mu').map(e => e.textContent).join('|') === 'Look around' && $$('#mcol .done').length === 2 && !MAIN.wait && !$('#mcol .mwork') && !$('#mcol .flo [data-fl]'), [$$('#mcol .mu').length, $$('#mcol .done').length, MAIN.wait]);
  ok('kept-the-list', !!JSON.parse(await rd(SET + '/inventory.json') || 'null')?.projects?.length);
  ok('pack-went-in', /^# Instructions for every agent\n/.test(await rd(H + '/.agents/AGENTS.md') || ''));
  const C = ((await rd(W + '/calls.jsonl')) || '').split('\n').filter(Boolean).map(l => JSON.parse(l));
  ok('agent-not-asked', !C.some(c => c.cmd === 'first-look' || (c.cmd === 'claude' && c.args.includes('--add-dir'))) && C.some(c => c.cmd === 'claude' && c.args[0] === 'auth'));
  // the Memory page offers the look again
  ok('memory-asks', (go('memory'), await w(800), $('#main [data-fl=again]')?.textContent === 'Look around'));
  return JSON.stringify(out);
})()
