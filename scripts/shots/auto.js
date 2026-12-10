/* Checks for connectors and sessions on a schedule (ui/auto.js, app/autohost.js, app/sirun.py), on the example world:
     SI_SHOTS_OUT=/tmp/auto-shots sh scripts/shots/take.sh scripts/shots/auto.js
   Prints SI_TEST> {...} with every check; "fail" lists the ones that didn't pass. The agents' CLIs, systemctl and
   notify-send are the stand-ins from clis.py (take.sh points SI at them), which keep what they were asked in
   calls.jsonl next to the made-up home; the checks read there, and in the made-up home, what really happened. The
   morning briefing really runs: Run now starts si run, which asks SI to start the session, waits for the stand-in
   agent's answer and tells SI it's done. */
(async () => {
  const w = ms => new Promise(r => setTimeout(r, ms));
  const frames = n => new Promise(r => { const f = () => (--n ? requestAnimationFrame(f) : r()); requestAnimationFrame(f) });
  const quiet = () => document.querySelectorAll('.toast,.bsay').forEach(e => e.remove());
  const shot = async (name, ms = 700) => { await w(ms); quiet(); await frames(3); await w(120); console.log('si:shot ' + name); await w(300) };
  const until = async (f, ms = 8000) => { for (const t0 = Date.now(); !f() && Date.now() - t0 < ms;) await w(100); return f() };
  const out = { fail: [] }; const ok = (k, v, seen) => { out[k] = v ? true : (seen === undefined ? false : seen); if (!v) out.fail.push(k) };
  const typeIn = (el, text) => { el.focus(); for (const ch of text) { el.setRangeText(ch, el.selectionStart, el.selectionEnd, 'end'); el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: ch })) } };
  const W = APP.home.slice(0, APP.home.lastIndexOf('/')), DIR = APP.home + '/.agents/si/automations';
  const rd = async p => (await APP.readText(p, 4 << 20)).text ?? null;
  const jl = async p => ((await rd(p)) || '').split('\n').filter(Boolean).map(l => { try { return JSON.parse(l) } catch { return null } }).filter(Boolean);
  const calls = () => jl(W + '/calls.jsonl');
  const line = c => c.cmd + ' ' + c.args.join(' ');
  const cfm = async () => { await until(() => $('#modal.on [data-a=cfm]')); $('#modal [data-a=cfm]').click(); await w(300) };
  const cn = k => AU.cn?.items.find(x => x.key === k);

  await w(3500); PREF.theme = 'dark'; applyLook(); MAIN.shown = false; go('home'); await w(1200);

  // the sidebar: Scheduled above Sessions, with the briefing SI comes with, off and with no file until it's asked for
  await until(() => AU.loaded && AU.cn);
  ok('sched-listed', $('#sched .slab')?.textContent === 'Scheduled' && $('#sched .nr .t')?.textContent === 'Morning briefing' && $('#sched .nr .ra')?.textContent === 'Off', $('#sched')?.textContent);
  ok('sched-above-sessions', $('#sched')?.nextElementSibling?.textContent === 'Sessions');
  ok('briefing-no-file-yet', await rd(DIR + '/morning-briefing.json') === null);

  /* connectors */
  go('agents'); await w(800);
  ok('agents-section', $$('#main .sh h2').map(h => h.textContent).join('|') === 'Tools|Connectors|Skills|Memory|Files', $$('#main .sh h2').map(h => h.textContent));
  $('#main a.row[href="#connectors"]').click(); await until(() => $('.cnpage'));
  ok('conn-page', $('#ttl').textContent === 'Connectors' && !$$('.cnpage .cr').length && $$('.cnpage [data-au=cadd]').filter(b => b.dataset.k).length === 5 && $$('.cnpage .box .row .cnt').length >= 8);
  ok('conn-account-claude-only', /Claude Code only/.test($$('.cnpage .sh')[1]?.textContent) && $$('.cnpage .sh')[1]?.parentElement.querySelectorAll('.row .ra .lg').length === 3);
  $('[data-au=cadd][data-k=github]').click(); await until(() => $('#cnf'));
  ok('add-dialog', $$('#cnf input[name=cna]').length === 3 && $$('#cnf input[name=cna]:checked').length === 3);
  $('#cnf').requestSubmit(); await until(() => cn('github'), 20000); await w(300);
  ok('add-github', JSON.stringify(cn('github')?.agents) === '{"claude":"in","codex":"in","gemini":"in"}', cn('github')?.agents);
  let C = await calls();
  ok('add-own-commands', ['claude mcp add -s user -t http github https://api.githubcopilot.com/mcp/', 'codex mcp add github --url https://api.githubcopilot.com/mcp/', 'gemini mcp add -s user -t http github https://api.githubcopilot.com/mcp/'].every(x => C.map(line).includes(x)), C.map(line));
  ok('add-wrote-configs', /"github"/.test(await rd(APP.home + '/.claude.json')) && /\[mcp_servers\.github\]/.test(await rd(APP.home + '/.codex/config.toml')) && /"github"/.test(await rd(APP.home + '/.gemini/settings.json')) && /"github"/.test(await rd(APP.home + '/.agents/connectors.json')));
  $('[data-au=cadd][data-k=sentry]').click(); await until(() => $('#cnf'));
  $$('#cnf input[name=cna]').forEach(i => { i.checked = i.value === 'claude' }); $('#cnf').requestSubmit();
  await until(() => cn('sentry'), 20000); await w(300);
  ok('add-for-one', JSON.stringify(cn('sentry')?.agents) === '{"claude":"in","codex":"off","gemini":"off"}', cn('sentry')?.agents);
  // signing in: the dialog, and only on its button the agent's own login
  const before = (await calls()).length;
  $('[data-au=csign][data-k=github][data-v=claude]').click(); await until(() => $('[data-au=sgo]'));
  ok('signin-waits-for-you', (await calls()).length === before && /claude mcp login github/.test($('#modal').textContent));
  await shot('connectors-signin', 500);
  $('[data-au=sgo]').click(); const waited = await until(() => $('#cnsp .alive'), 5000);
  await until(() => cn('github')?.agents.claude === 'on', 20000);
  await w(900); ok('signin', waited && cn('github')?.agents.claude === 'on' && !$('#modal.on'), [!!waited, cn('github')?.agents, !!$('#modal.on')]);
  ok('signin-command', (await calls()).map(line).includes('claude mcp login github'));
  ok('open-guarded', (await APP.conn.open('https://example.test/')).test === true && !!(await APP.conn.open('file:///etc/passwd')).error);
  // off for one agent: its own remove; on again, the sign-in the agent kept still counts
  $('[data-au=cset][data-k=github][data-v=claude]').click(); await until(() => cn('github')?.agents.claude === 'off', 15000);
  ok('off-one', (await calls()).map(line).includes('claude mcp remove -s user github'));
  $('[data-au=cset][data-k=github][data-v=claude]').click(); await until(() => cn('github')?.agents.claude === 'on', 15000);
  ok('on-again-keeps-sign-in', cn('github')?.agents.claude === 'on' && !$('#modal.on'));
  // a sign-in left for later: Cancel before it starts runs nothing
  const c0 = (await calls()).length;
  $('[data-au=csign][data-k=github][data-v=codex]').click(); await until(() => $('[data-au=scancel]'));
  $('[data-au=scancel]').click(); await w(500);
  ok('signin-cancel', (await calls()).length === c0 && cn('github')?.agents.codex === 'in' && !$('#modal.on'));
  // Linear in and out again: out of every agent's settings, by each one's own command
  $('[data-au=cadd][data-k=linear]').click(); await until(() => $('#cnf')); $('#cnf').requestSubmit(); await until(() => cn('linear'), 20000);
  $('[data-au=crm][data-k=linear]').click(); await cfm(); await until(() => !cn('linear'), 20000);
  C = await calls();
  ok('remove-everywhere', ['claude mcp remove -s user linear', 'codex mcp remove linear', 'gemini mcp remove -s user linear'].every(x => C.map(line).includes(x)), C.map(line).filter(x => /linear/.test(x)));
  ok('never-a-health-check', !C.some(c => c.args[0] === 'mcp' && ['list', 'get'].includes(c.args[1])));
  await w(400); main.scrollTop = 0; await shot('connectors');
  PREF.theme = 'light'; applyLook(); await shot('connectors-light'); PREF.theme = 'dark'; applyLook();
  go('agents'); await w(700);
  ok('agents-row', /^2 connectors, 2 waiting for a sign-in/.test($('#main a.row[href="#connectors"]')?.textContent), $('#main a.row[href="#connectors"]')?.textContent);

  /* a session on a schedule, made in New session */
  go('home'); await w(600);
  newSess('orbit', 'claude'); await until(() => $('#nsf'));
  ok('when-now-first', $('[data-au=when].on')?.dataset.v === 'now' && $('#aufs').hidden && $('#nsf .dact .btn.pri').textContent === 'Start session');
  typeIn($('#nsq'), 'Update the dependencies and run the tests. Start a session for anything that broke.');
  $('[data-au=when][data-v=sch]').click(); await w(300);
  $('#aut').value = '7:00';
  ok('when-schedule', !$('#aufs').hidden && $('#nsw').hidden && $('#nsf .dact .btn.pri').textContent === 'Schedule it' && $$('.audays [aria-pressed=true]').length === 5);
  await shot('new-session-schedule');
  $('#nsf').requestSubmit(); await until(() => R().v === 'auto', 15000); await w(500);
  const nm = R().a?.name, f1 = nm && JSON.parse(await rd(`${DIR}/${nm}.json`) || 'null');
  ok('scheduled', !!f1 && f1.agent === 'claude' && f1.cwd === APP.home + '/orbit' && JSON.stringify(f1.schedule) === '{"at":"07:00","days":[1,2,3,4,5]}' && f1.until === '09:30' && f1.on === true, f1);
  ok('no-session-started', !S.some(s => s.t.startsWith('Update the dependencies')));
  const tmr = await rd(`${W}/units/si-auto-${nm}.timer`), svc = await rd(`${W}/units/si-auto-${nm}.service`);
  ok('timer', /OnCalendar=Mon\.\.Fri \*-\*-\* 07:00:00/.test(tmr || '') && /Persistent=true/.test(tmr || ''), tmr);
  ok('service', new RegExp(`ExecStart=.*sictl\\.py" "run" "${nm}"`).test(svc || '') && /KillMode=process/.test(svc || ''), svc);
  C = await calls();
  ok('systemctl', C.map(line).includes(`systemctl --user enable --now si-auto-${nm}.timer`) && C.map(line).includes('systemctl --user daemon-reload'), C.filter(c => c.cmd === 'systemctl').map(line));
  ok('sidebar-item', $$('#sched .nr').length === 2 && $('#sched .nr.on .t')?.textContent === f1?.title && $('#sched .nr.on .ra')?.textContent === '07:00', $('#sched')?.textContent);
  ok('page-title', $('#ttl').textContent === f1?.title && $('#main h1')?.textContent === f1?.title);
  await w(1200); await shot('scheduled');
  // changing it: every two hours
  $('[data-au=aedit]').click(); await until(() => $('#auf'));
  $('#aue').value = '120'; $('#aue').dispatchEvent(new Event('change', { bubbles: true })); await w(200);
  ok('edit-hides-time', $('.auat').hidden && $('#auuf').hidden);
  $('#auf').requestSubmit(); await until(() => auGet(nm)?.schedule.every === 120, 10000);
  ok('edit', /OnCalendar=\*-\*-\* 00\/2:00:00/.test(await rd(`${W}/units/si-auto-${nm}.timer`) || '') && $('#sched .nr.on .ra')?.textContent === '2 h');
  $('[data-au=aon]').click(); await until(() => auGet(nm)?.on === false, 10000);
  ok('pause', (await calls()).map(line).includes(`systemctl --user disable --now si-auto-${nm}.timer`) && $('#sched .nr.on .ra')?.textContent === 'Off');
  const ta = $('#aup'); ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); typeIn(ta, ' Quietly.'); ok('prompt-dirty', !$('[data-au=asave]').disabled);
  $('[data-au=asave]').click(); await until(() => auGet(nm)?.prompt.endsWith('Quietly.'), 10000);
  ok('prompt-saved', JSON.parse(await rd(`${DIR}/${nm}.json`)).prompt.endsWith('anything that broke. Quietly.'));
  $('[data-au=adel]').click(); await cfm(); await until(() => !auGet(nm), 10000);
  ok('delete', R().v === 'home' && await rd(`${DIR}/${nm}.json`) === null && await rd(`${W}/units/si-auto-${nm}.timer`) === null && $$('#sched .nr').length === 1);

  /* the morning briefing */
  go('auto-morning-briefing'); await until(() => R().v === 'auto'); await w(500);
  ok('briefing-page', $('#main h1')?.textContent === 'Morning briefing' && /Only read/.test($('#main').textContent) && !$('[data-au=adel]'));
  await shot('briefing-page');
  $('[data-au=aon]').click(); await until(() => auGet('morning-briefing')?.on, 10000);
  const bf = JSON.parse(await rd(`${DIR}/morning-briefing.json`) || 'null');
  ok('briefing-on', bf?.kind === 'briefing' && bf.agent === 'si' && bf.on && /OnCalendar=Mon\.\.Fri \*-\*-\* 08:30:00/.test(await rd(`${W}/units/si-auto-morning-briefing.timer`) || '') && $('#sched .nr.on .ra')?.textContent === '08:30', bf);
  const n0 = S.length;
  $('[data-au=arun]').click();
  await until(() => S.some(s => s.t === 'Morning briefing'), 30000);
  const run = S.find(s => s.t === 'Morning briefing');
  ok('run-is-a-session', !!run && S.length === n0 + 1 && R().v === 'auto' && run.cwdAbs === APP.home + '/.agents/si/main', run && { t: run.t, cwd: run.cwdAbs });
  await until(() => AU.notes.length, 60000);
  const nt = AU.notes[0];
  ok('notified', nt?.title === 'Your morning briefing is ready' && nt.key.startsWith('morning-briefing|') && /waiting on you/.test(nt.body), nt);
  ok('notify-log', (await jl(W + '/notify.jsonl')).length === 1);
  const runs = await jl(`${DIR}/morning-briefing.runs.jsonl`);
  ok('run-log', runs.map(r => r.st).join() === 'start,done' && runs[0].manual && runs[0].how === 'app' && runs[0].id === run?.id && /\[fix: orbit/.test(runs[1].text), runs.map(r => ({ ...r, text: undefined })));
  const ag = (await calls()).filter(c => c.cmd === 'claude' && c.args[0] !== 'mcp' && /morning briefing/i.test(c.args[0] || ''));
  const a0 = ag[0]?.args || [], allow = a0.slice(a0.indexOf('--allowedTools') + 1, a0.indexOf('--disallowedTools')), deny = a0.slice(a0.indexOf('--disallowedTools') + 1);
  ok('run-read-only', ag.length === 1 && a0.includes('dontAsk') && allow.some(x => /^Bash\(.* status:\*\)$/.test(x)) && deny.some(x => /^Bash\(.* send:\*\)$/.test(x)) && deny.includes('Edit') && !/^[#\/@!]/.test(a0[0]), a0.slice(0, 1).concat(allow.slice(0, 3), deny.slice(0, 3)));
  ok('run-saw-sessions', /\[open: rpix1\]/.test(runs[1]?.text || '') || /\[open: r/.test(runs[1]?.text || ''), runs[1]?.text);
  await until(() => run?.st === 'done', 15000);
  ok('run-session-ended', run?.st === 'done');
  ok('runs-listed', /Done: /.test($('#main .aurun')?.textContent || '') && !!$('#main .aurun a[href^="#session-"]'), $('#main .aurun')?.textContent);

  // the desktop's notification, drawn here from what SI asked it to show: the checks never show a real one
  const n = document.createElement('div'); n.className = 'shotnote';
  n.innerHTML = `<style>.shotnote{position:fixed;top:14px;right:14px;z-index:99;width:372px;display:grid;grid-template-columns:34px minmax(0,1fr);gap:0 12px;padding:12px 16px 12px 14px;border-radius:14px;background:rgb(38 36 44/.97);border:1px solid rgb(255 255 255/.1);box-shadow:0 18px 50px rgba(0,0,0,.42);color:#ecebf2;font:500 13.5px/1.4 var(--sans)}.shotnote i{width:34px;height:34px;border-radius:9px;background:#1b1922;display:grid;place-items:center}.shotnote i .ic{width:20px;height:20px;color:#cfc6ff}.shotnote small{display:block;color:#a7a3b5;font-size:12px}.shotnote b{display:block;font-size:14.5px;font-weight:700;line-height:1.35}</style><i>${ic('orbit')}</i><span><small>SI · now</small><b>${esc(nt?.title || '')}</b>${esc(nt?.body || '')}</span>`;
  document.body.append(n); await shot('notification'); n.remove();

  // clicking it: SI's chat, at the briefing
  briefOpen(nt.key); await until(() => R().v === 'home' && $('#mcol .brief'), 8000); await w(800);
  const bt = $$('#mcol .brief .bl .btn').map(b => b.textContent);
  ok('brief-in-chat', !!$('#mcol .brief .bday') && $('#mcol .brief .bday').textContent.startsWith('Today, '), $('#mcol')?.textContent.slice(0, 200));
  ok('brief-buttons', bt.includes('Open') && bt.filter(x => x === 'Fix it').length === 2, bt);
  ok('brief-no-tags', !/\[(open|review|fix):/.test($('#mcol .brief').textContent));
  ok('brief-open-the-run', !!$(`#mcol .brief a[href="#session-${run?.id}"]`));
  ok('brief-seen', PREF.briefs[nt.key]?.seen === true);
  $('#mth').scrollTop = 0; await shot('briefing-chat');
  PREF.theme = 'light'; applyLook(); await shot('briefing-chat-light'); PREF.theme = 'dark'; applyLook();
  // its buttons act on real sessions: Fix it is a new session in that project, Open goes to the session
  $$('#mcol [data-au=bfix]')[1].click(); await until(() => $('#nsf'));
  ok('fix-it', $('#nsp').value === 'orbit' && $('#nsq').value === 'Fix the two failing date helper tests on main', [$('#nsp')?.value, $('#nsq')?.value]);
  closeModal(); await w(400);
  const gid = $('#mcol [data-au=bgo]')?.dataset.v;
  $('#mcol [data-au=bgo]').click(); await until(() => R().v === 's');
  ok('open-it', R().s?.id === gid && R().s?.t === 'Fix the collision bug', R().s?.t);
  go('home'); await w(800);
  ok('still-there', !!$('#mcol .brief'));

  // replying: SI gets the briefing with what you wrote, and you see only what you wrote
  MAIN.wait = false; const box = $('#mq'); typeIn(box, 'Do the CI one first.'); box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  await w(400);
  ok('reply-wrapped', /^About your morning briefing of Today at \d\d:\d\d, which said:\n/.test(MAIN.pq || '') && MAIN.pq.includes('CI failed on main in orbit') && MAIN.pq.endsWith('\n\nMy reply: Do the CI one first.'), MAIN.pq);
  await w(2500);
  const sent = (await calls()).filter(c => c.cmd === 'claude' && c.args.includes('--add-dir'));
  ok('reply-reached-si', sent.length === 1 && sent[0].args.at(-1) === MAIN.pq, sent.map(c => c.args.slice(-1)[0]?.slice(0, 80)));
  ok('reply-starts-safe', sent.every(c => !/^[#\/@!]/.test(c.args.at(-1))));
  // Claude Code writes what it was started with to its transcript; the stand-in doesn't, so write it the same way
  const tp = `${APP.home}/.claude/projects/${MAIN.cwdAbs.replace(/[^a-zA-Z0-9]/g, '-')}/${MAIN.sid}.jsonl`;
  await APP.writeText(tp, JSON.stringify({ type: 'user', sessionId: MAIN.sid, cwd: MAIN.cwdAbs, timestamp: new Date().toISOString(), message: { role: 'user', content: MAIN.pq } }) + '\n');
  // SI looks a missing transcript up again at most every 15 s
  for (const t0 = Date.now(); !MAIN.tx?.length && Date.now() - t0 < 25000;) { await pollTranscript(MAIN); await w(500) }
  await w(300);
  const bubbles = $$('#mcol .mu').map(e => e.textContent), B = { ...PREF.briefs[nt.key] };
  ok('reply-bubble', MAIN.tx?.length === 1 && bubbles.at(-1) === 'Do the CI one first.' && !!$('#mcol .brief') && !MAIN.pq, [bubbles, MAIN.tx?.length, !!MAIN.pq]);
  ok('anchored', B.sid === MAIN.sid && B.n === 0 && MAIN.msgs[0]?.r === 'b' && MAIN.msgs[1]?.r === 'u', [B, MAIN.sid, MAIN.msgs.map(m => m.r)]);
  // New conversation: the briefing stays with the old one
  $('[data-a=mnew]')?.click(); await w(800);
  ok('new-conversation', !MAIN.msgs.some(m => m.r === 'b'));
  return JSON.stringify(out);
})()
