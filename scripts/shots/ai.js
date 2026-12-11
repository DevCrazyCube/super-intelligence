/* The end-to-end check of AIs, first half (ai.sh runs it through take.sh): adds AIs the way you would, starts a
   session on each, then lets ai_check.py look at the running sessions from outside SI. Everything it reaches is a
   stand-in: the providers and model servers are aistub.py, the agents clis.py, and the keys are made up.
   "si:shot" lines save pictures for a look; "ai-e2e" lines say what happened. ai_after.js is the second half. */
(async () => {
  const w = ms => new Promise(r => setTimeout(r, ms));
  const frames = n => new Promise(r => { const f = () => (--n ? requestAnimationFrame(f) : r()); requestAnimationFrame(f) });
  const until = async (ok, ms = 10000) => { for (const t0 = Date.now(); !ok() && Date.now() - t0 < ms;) await w(100); return ok() };
  const quiet = () => document.querySelectorAll('.toast,.bsay').forEach(e => e.remove());
  const shot = async (name, ms = 700) => { await w(ms); quiet(); await frames(4); await w(120); console.log('si:shot ' + name); await w(300) };
  const type = (el, text) => { el.focus(); el.value = text; el.dispatchEvent(new Event('input', { bubbles: true })) };
  const click = sel => { const e = typeof sel === 'string' ? $(sel) : sel; if (!e) throw new Error('nothing at ' + sel); e.click() };
  const toastSaid = () => [...document.querySelectorAll('.toast')].map(t => t.textContent).join(' | ');
  const out = [], ok = (k, v, seen) => { out.push([k, !!v]); console.warn(`ai-e2e ${v ? 'ok  ' : 'FAIL'} ${k}${v || seen === undefined ? '' : ' ' + JSON.stringify(seen)}`) };
  const W = APP.home.replace(/\/home$/, '');
  const GOOD = 'sk-test-si-0000', BAD = 'sk-test-si-bad1';
  const file = async p => (await APP.readText(p, 1 << 20)).text;
  const seen = sel => { const e = $(sel); return !!e && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().height > 0 };

  await w(3500);
  await until(() => AIX.d && AIX.subs, 15000);
  go('agents'); await w(600);
  const sec = () => $('#main .sec');
  ok('agents-ai-first', sec()?.querySelector('h2')?.textContent === 'AI', sec()?.querySelector('h2')?.textContent);
  ok('subs-shown', /Claude.*Signed in/.test(sec()?.textContent) && /ChatGPT.*Signed in/.test(sec()?.textContent) && /Google.*Sign in/.test(sec()?.textContent), sec()?.textContent);

  // with nothing added, New session has no AI field
  newSess('orbit', 'claude'); await until(() => $('#nsf')); await w(400);
  ok('no-field-without-ais', $('#nsaif') && !seen('#nsaif'), 0);
  closeModal(); await w(600); go('agents'); await w(400);

  // an API key, through the dialog: first one the provider turns down, then the good one
  click('[data-ai=add]'); await until(() => $('#aif'));
  ok('opens-on-subscription', AIX.dlg.tab === 'sub', AIX.dlg.tab);
  click('[data-ai=tab][data-v=key]'); await until(() => $('#aiq'));
  type($('#aiq'), 'open'); await w(200);
  const shown = [...$$('#ail .rr b')].map(b => b.textContent);
  ok('search', shown.includes('OpenRouter') && shown.includes('OpenAI') && !shown.includes('Mistral'), shown);
  click('[data-ai=sel][data-v=openrouter]'); await until(() => $('#aik'));
  ok('runs-in-both', [...$$('input[name=aiag]')].map(i => i.value).join() === 'claude,codex', 0);
  ok('kept-honestly', /Kept in (your keyring|~\/\.config\/SI, readable only by you)/.test($('#aifm .hint').textContent), $('#aifm .hint').textContent);
  ok('password-field', $('#aik').type === 'password', 0);
  click('[data-ai=getkey]'); await w(300);
  $('#aik').value = BAD; type($('#aim'), 'moonshotai/kimi-k3');
  $('#aif').requestSubmit(); await until(() => $('#aie')?.textContent, 15000);
  ok('bad-key-refused', $('#aie').textContent === 'OpenRouter turned that key down.' && $('#aif'), $('#aie')?.textContent);
  $('#aik').value = GOOD; $('#aif').requestSubmit(); await until(() => !$('#aif'), 15000);
  await until(() => toastSaid().includes('Added'), 3000);
  ok('added-toast', toastSaid().includes('Added OpenRouter'), toastSaid());
  const or = AIX.d.ais.find(a => a.provider === 'openrouter');
  ok('added-openrouter', or && or.last4 === '0000' && or.agent === 'claude' && or.checked && !JSON.stringify(AIX.d).includes(GOOD), or);
  ok('row-line', $('#main .sec').textContent.includes('Key ending 0000, kimi-k3, in Claude Code'), $('#main .sec').textContent);

  // the others straight through the bridge, as the dialog would send them
  let r = await APP.ai.add({ kind: 'key', provider: 'openai', agent: 'codex', key: GOOD, model: 'gpt-6.2-sol' });
  ok('added-openai', r.ok && r.checked, r);
  const oa = r.ai;
  r = await APP.ai.add({ kind: 'key', provider: 'google', agent: 'gemini', key: GOOD });
  ok('added-google', r.ok && r.checked, r);
  const gg = r.ai;

  // a server on this computer: Ollama too old for both agents first, then new enough
  await APP.writeText(W + '/stub/ollama-version', '0.12.9');
  await aiLoad(); click('[data-ai=add]'); await until(() => $('#aif'));
  click('[data-ai=tab][data-v=local]'); await until(() => $('[data-ai=sel][data-v=ollama]'), 15000);
  ok('ollama-listed', /3 models, version 0\.12\.9/.test($('[data-ai=sel][data-v=ollama]').textContent), $('[data-ai=sel][data-v=ollama]').textContent);
  ok('lmstudio-not-running', /Not running on this computer/.test($('[data-ai=sel][data-v=lmstudio]').textContent) && $('[data-ai=sel][data-v=lmstudio]').disabled, 0);
  click('[data-ai=sel][data-v=ollama]'); await until(() => $('#aifm'));
  ok('too-old-claude', $('#aifm').textContent.includes('Update Ollama to 0.14.0 to use it with Claude Code.') && $('#aigo').disabled, $('#aifm').textContent);
  const cx = $('input[name=aiag][value=codex]'); cx.checked = true; cx.dispatchEvent(new Event('change', { bubbles: true })); await w(200);
  ok('too-old-codex', $('#aifm').textContent.includes('Update Ollama to 0.13.4 to use it with Codex.') && $('#aigo').disabled, $('#aifm').textContent);
  closeModal(); await w(500);
  await APP.writeText(W + '/stub/ollama-version', '0.14.2');
  click('[data-ai=add]'); await until(() => $('#aif'));
  click('[data-ai=tab][data-v=local]'); await until(() => $('[data-ai=sel][data-v=ollama]'), 15000);
  click('[data-ai=sel][data-v=ollama]'); await until(() => $('#aifm'));
  const cx2 = $('input[name=aiag][value=codex]'); cx2.checked = true; cx2.dispatchEvent(new Event('change', { bubbles: true })); await w(200);
  ok('new-enough', !$('#aigo').disabled, $('#aifm').textContent);
  $('#aif').requestSubmit(); await until(() => !$('#aif'), 15000);
  const ol = AIX.d.ais.find(a => a.server === 'ollama');
  ok('added-ollama', ol && ol.agent === 'codex' && ol.models.length === 3, AIX.d.ais);
  ok('local-row-line', $('#main .sec').textContent.includes('3 models on this computer, in Codex'), $('#main .sec').textContent);

  // pictures, for a look at each step
  for (const theme of ['dark', 'light']) {
    PREF.theme = theme; applyLook(); await w(400); go('agents'); await w(300);
    await shot(`e2e-agents-${theme}`, 900);
    click('[data-ai=add]'); await until(() => $('#aif')); await shot(`e2e-sub-${theme}`);
    click('[data-ai=tab][data-v=key]'); await shot(`e2e-key-${theme}`);
    click('[data-ai=sel][data-v=openrouter]'); await until(() => $('#aik')); $('#aik').value = 'sk-or-v1-made-up-for-the-picture'; await shot(`e2e-keyform-${theme}`);
    click('[data-ai=tab][data-v=local]'); await until(() => $('[data-ai=sel][data-v=ollama]'), 15000); await shot(`e2e-local-${theme}`);
    closeModal(); await w(500);
    newSess('orbit', 'claude'); await until(() => $('#nsf')); await w(500); await shot(`e2e-new-${theme}`);
    click('#nsaib'); await until(() => $('#pkl .pko')); await shot(`e2e-picker-${theme}`, 400);
    closePicker(); closeModal(); await w(600);
  }
  PREF.theme = 'dark'; applyLook();

  // New session: the AI field, the picker, and the session on the AI
  newSess('orbit', 'claude'); await until(() => $('#nsf')); await w(400);
  ok('field-shown', seen('#nsaif') && $('#nsaib').textContent.includes('Claude Code’s own sign-in'), $('#nsaif')?.outerHTML);
  click('#nsaib'); await until(() => $('#pkl .pko'));
  const opts = [...$$('#pkl .pko')].map(o => o.dataset.v);
  ok('picker-lists-claude-ways', opts.length === 2 && opts[0] === '' && opts[1] === or.id, opts);
  click(`#pkl .pko[data-v="${or.id}"]`); await w(200);
  ok('picked', $('#nsai').value === or.id && $('#nsaib').textContent.includes('OpenRouter (kimi-k3)') && PREF.ai.claude === or.id, $('#nsaib').textContent);
  const shell = $('input[name=ag][value=shell]'); shell.checked = true; shell.dispatchEvent(new Event('change', { bubbles: true })); await w(200);
  ok('shell-none', !seen('#nsaif'), 0);
  const cl = $('input[name=ag][value=claude]'); cl.checked = true; cl.dispatchEvent(new Event('change', { bubbles: true })); await w(200);
  ok('remembered-per-agent', $('#nsai').value === or.id, $('#nsai').value);
  click('[data-au=when][data-v=sch]'); await w(200);
  ok('schedule-hides', !seen('#nsaif'), 0);
  click('[data-au=when][data-v=now]'); await w(200);
  ok('now-shows', seen('#nsaif'), 0);
  type($('#nsq'), 'Add a weekly summary screen');
  $('#nsf').requestSubmit();
  await until(() => S.find(s => s.ai && s.ai.id === or.id && s.st === 'run'), 15000);
  const s1 = S.find(s => s.ai && s.ai.id === or.id);
  ok('session-on-ai', s1 && s1.aiN === 'OpenRouter (kimi-k3)', s1 && { ai: s1.ai, aiN: s1.aiN });
  await w(800);
  ok('header', document.body.innerText.includes('Claude Code on OpenRouter (kimi-k3) in ~/'), 0);
  await shot('e2e-session-dark', 600);

  newSess('fieldnotes', 'codex'); await until(() => $('#nsf')); await w(400);
  click('#nsaib'); await until(() => $('#pkl .pko'));
  const copts = [...$$('#pkl .pko')].map(o => o.dataset.v);
  ok('picker-lists-codex-ways', copts.length === 5 && copts.includes(oa.id) && copts.includes(`${ol.id}|gpt-oss:20b`), copts);
  click(`#pkl .pko[data-v="${ol.id}|gpt-oss:20b"]`); await w(200);
  type($('#nsq'), 'Run the export tests');
  $('#nsf').requestSubmit();
  await until(() => S.find(s => s.ai && s.ai.id === ol.id && s.st === 'run'), 15000);
  const s2 = S.find(s => s.ai && s.ai.id === ol.id);
  ok('session-on-ollama', s2 && s2.ai.model === 'gpt-oss:20b' && s2.aiN === 'Ollama (gpt-oss:20b)', s2 && s2.ai);

  const id3 = await startSession({ ag: 'codex', pid: 'fieldnotes', q: '', ai: { id: oa.id }, aiN: 'OpenAI (gpt-6.2-sol)', quiet: true });
  const id4 = await startSession({ ag: 'gemini', pid: 'orbit', q: '', ai: { id: gg.id }, aiN: 'Google Gemini API', quiet: true });
  ok('sessions-started', id3 && id4, [id3, id4]);
  await w(2500);

  // what SI keeps about them
  const saved = JSON.parse(await file(APP.home + '/.agents/si/sessions.json'));
  const sv = saved.find(x => x.id === s1.id);
  ok('saved-with-ai', sv && sv.ai.id === or.id && sv.aiN === 'OpenRouter (kimi-k3)', sv);

  // over to ai_check.py, which looks at the running sessions from outside
  const ready = { sessions: [s1, s2, SS[id3], SS[id4]].map(s => ({ tmux: s.tmux, ag: s.ag, ai: s.ai, sid: s.sid || null, id: s.id })), ais: { or: or.id, oa: oa.id, gg: gg.id, ol: ol.id } };
  await APP.writeText(W + '/ai-ready.json', JSON.stringify(ready));
  console.warn('ai-e2e handed over to ai_check.py');
  const checked = await (async () => { for (const t0 = Date.now(); Date.now() - t0 < 120000; await w(500)) { const t = await file(W + '/ai-checked.json'); if (t) return JSON.parse(t) } return null })();
  ok('outside-checks-done', checked && checked.done, checked);

  // for the second half: Ollama is removed, and both sessions' terminals go, as when the computer restarts
  r = await APP.ai.remove(ol.id); await aiLoad();
  ok('removed-ollama', r.ok && !AIX.d.ais.some(a => a.id === ol.id), r);
  await APP.tmux.kill(s1.tmux); await APP.tmux.kill(s2.tmux);
  await until(() => ended(s1) && ended(s2), 15000);
  ok('ended', ended(s1) && ended(s2), [s1.st, s2.st]);
  saveSessions(); await w(800);
  await APP.writeText(W + '/ai-first.json', JSON.stringify({ s1: s1.id, s2: s2.id, sid: s1.sid, results: out }));
  return `first half: ${out.filter(x => x[1]).length} of ${out.length} passed`;
})()
