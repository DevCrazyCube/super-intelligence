/* The end-to-end check of AIs, second half: SI started again on the same world. The session on OpenRouter starts again
   on OpenRouter; the one on Ollama, which was removed, starts on Codex's own sign-in and says so in its chat. */
(async () => {
  const w = ms => new Promise(r => setTimeout(r, ms));
  const until = async (ok, ms = 10000) => { for (const t0 = Date.now(); !ok() && Date.now() - t0 < ms;) await w(100); return ok() };
  const out = [], ok = (k, v, seen) => { out.push([k, !!v]); console.warn(`ai-e2e ${v ? 'ok  ' : 'FAIL'} ${k}${v || seen === undefined ? '' : ' ' + JSON.stringify(seen)}`) };
  const W = APP.home.replace(/\/home$/, '');
  const file = async p => (await APP.readText(p, 1 << 20)).text;
  const first = JSON.parse(await file(W + '/ai-first.json'));

  await w(3500);
  await until(() => AIX.d && SS[first.s1] && SS[first.s2], 15000);
  const s1 = SS[first.s1], s2 = SS[first.s2];
  ok('kept-across-restart', s1 && s1.ai && s1.aiN === 'OpenRouter (kimi-k3)' && s2 && s2.ai, s1 && { ai: s1.ai, aiN: s1.aiN });
  ok('ended-after-restart', ended(s1) && ended(s2), [s1.st, s2.st]);
  await revive(s1); await revive(s2);
  await until(() => s1.st === 'run' && s2.st === 'run' && !s1.reviving && !s2.reviving, 15000);
  ok('resumed-same-ai', s1.ai && s1.aiN === 'OpenRouter (kimi-k3)', { ai: s1.ai, aiN: s1.aiN });
  ok('gone-to-own', !s2.ai && !s2.aiN, { ai: s2.ai, aiN: s2.aiN });
  const note = 'Ollama (gpt-oss:20b) was removed, so it started again on Codex’s own sign-in.';
  ok('note-kept', (s2.notes || []).some(n => n.x === note), s2.notes);
  ok('note-in-chat', s2.msgs.some(m => m.r === 'n' && m.x === note), s2.msgs.slice(-3));
  go('session-' + s2.id); await w(800);
  ok('note-shown', document.body.innerText.includes(note), 0);
  ok('header-own', document.body.innerText.includes('Codex in fieldnotes') && !document.body.innerText.includes('Codex on Ollama'), 0);
  console.log('si:shot e2e-note-dark'); await w(500);
  await w(2500); saveSessions(); await w(600);
  const saved = JSON.parse(await file(APP.home + '/.agents/si/sessions.json'));
  ok('note-saved', saved.find(x => x.id === s2.id)?.notes?.[0]?.x === note && !saved.find(x => x.id === s2.id).ai, saved.find(x => x.id === s2.id));

  await APP.writeText(W + '/ai-restarted.json', JSON.stringify({ s1: { tmux: s1.tmux, sid: s1.sid }, s2: { tmux: s2.tmux } }));
  console.warn('ai-e2e handed over to ai_check.py again');
  let checked = null;
  for (const t0 = Date.now(); Date.now() - t0 < 120000 && !checked; await w(500)) { const t = await file(W + '/ai-checked2.json'); if (t) checked = JSON.parse(t) }
  ok('outside-checks-done', checked && checked.done, checked);
  const all = [...first.results, ...out, ...((checked && checked.results) || [])];
  const bad = all.filter(x => !x[1]).map(x => x[0]);
  return `ai-e2e: ${all.length - bad.length} of ${all.length} passed${bad.length ? '; failed: ' + bad.join(', ') : ''}`;
})()
