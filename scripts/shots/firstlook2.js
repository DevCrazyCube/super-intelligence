/* Checks for SI's first look, second half (see firstlook.js): after Not now and a restart, SI doesn't ask again; the
   Memory page asks, and Look around installs the starter pack without replacing anything of Sam's, lists the computer,
   and asks SI's agent (the stand-in, agent.py first_look), which reads what the list names and keeps notes with the
   real si remember. The made-up secret in the made-up keys, .env, browser profile, mail and sign-in files must be in
   none of what SI wrote: the list, the agent's prompt, its conversation, or the notes. */
(async () => {
  const w = ms => new Promise(r => setTimeout(r, ms));
  const frames = n => new Promise(r => { const f = () => (--n ? requestAnimationFrame(f) : r()); requestAnimationFrame(f) });
  const quiet = () => document.querySelectorAll('.toast,.bsay').forEach(e => e.remove());
  const shot = async (name, ms = 900) => { await w(ms); quiet(); await frames(4); await w(120); console.log('si:shot ' + name); await w(300) };
  const until = async (f, ms = 8000) => { for (const t0 = Date.now(); !f() && Date.now() - t0 < ms;) await w(100); return f() };
  const out = { fail: [] }; const ok = (k, v, seen) => { out[k] = v ? true : (seen === undefined ? false : seen); if (!v) out.fail.push(k) };
  const H = APP.home, W = H.slice(0, H.lastIndexOf('/')), SET = H + '/.agents/si/setup', SECRET = 'MADE-UP-SECRET-7Q2X';
  const rd = async p => (await APP.readText(p, 4 << 20)).text ?? null;
  const calls = async () => ((await rd(W + '/calls.jsonl')) || '').split('\n').filter(Boolean).map(l => JSON.parse(l));
  // where the never-read files are; none of these may show up anywhere SI or its agent wrote
  const NEVER = ['orbit/.env', 'dev.pem', '/.ssh', 'id_ed25519', '/.aws', '.netrc', '/.mozilla', 'logins.json', 'google-chrome', 'Login Data', '.thunderbird', '.password-store', '.credentials.json', 'auth.json', 'oauth_creds', 'passwords.txt', 'recovery-codes'];
  const clean = t => !!t && !t.includes(SECRET) && !NEVER.some(k => t.includes(k));
  const seen = t => [t?.includes(SECRET) && 'SECRET', ...NEVER.filter(k => t?.includes(k))].filter(Boolean);
  const STARTER = ['agent-progress-log', 'debugging', 'design-principles', 'evidence-first-research', 'git-worktrees', 'laptop-safe', 'pick-up-work', 'research-rigor', 'security-principles', 'skill-keeper', 'work-end-to-end'];

  await w(3500); PREF.theme = 'dark'; applyLook(); go('home'); await w(1200);
  await until(() => FL.st);

  // not asked again
  ok('not-asked-again', FL.st?.first === false && FL.st?.record?.choice === 'later' && !$('.flo') && !talking(), [FL.st, talking()]);

  // the Memory page asks
  go('memory'); await w(800);
  ok('memory-asks', $('#main [data-fl=again]')?.textContent === 'Look around', $('#main [data-fl=again]')?.textContent);
  $('#main [data-fl=again]').click();
  await until(() => R().v === 'home' && $('#mcol .flo [data-fl=look]'));
  ok('asked-again', R().v === 'home' && !!$('#mcol .flo [data-fl=look]') && $('#mcol .flo .tg')?.getAttribute('aria-pressed') === 'true');

  // Look around: the starter pack, the list, then SI's agent
  $('#mcol [data-fl=look]').click(); await w(150);
  ok('looking', MAIN.wait && !$('#mcol .flo [data-fl]') && $$('#mcol .mu').map(e => e.textContent).join('|') === 'Look around' && !!$('#mcol .mwork'), [MAIN.wait, $$('#mcol .mu').map(e => e.textContent)]);
  await until(() => $$('#mcol .done').length >= 2, 20000);
  const steps = $$('#mcol .done').map(e => e.textContent);
  ok('steps', steps[0] === 'Added the starter pack: working rules for every agent and 11 skills, and kept your own cold-read' && /^Listed \d+ projects, \d+ notes and \d+ installed tools$/.test(steps[1] || ''), steps);
  await until(() => MAIN.msgs.some(m => m.r === 'a' && /Memory page/.test(m.x)), 60000); await w(1500);
  const A = MAIN.msgs.filter(m => m.r === 'a').at(-1)?.x || '';
  ok('answered', /^You build orbit, .*Memory page, to change or delete\.$/s.test(A) && !MAIN.wait, A);
  const mu = $$('#mcol .mu').map(e => e.textContent), kinds = MAIN.msgs.map(m => m.r).join('');
  ok('one-bubble', mu.join('|') === 'Look around', mu);
  ok('order', /^fuff+t+a$/.test(kinds) && !$('#mcol .flo [data-fl]'), kinds);
  ok('steps-under-it', $$('#mcol .done').length === 2 && $('#mcol .mu').closest('.blk').nextElementSibling?.querySelector('.done')?.textContent === steps[0]);

  // the starter pack: everything it has, nothing of Sam's replaced, linked and wired only for what it added
  const AG = await rd(H + '/.agents/AGENTS.md');
  ok('agents-md', /^# Instructions for every agent\n/.test(AG || ''), (AG || '').slice(0, 60));
  const sk = await Promise.all(STARTER.map(n => rd(`${H}/.agents/skills/${n}/SKILL.md`)));
  ok('skills', sk.every((t, i) => t?.startsWith(`---\nname: ${STARTER[i]}\n`)), STARTER.filter((n, i) => !sk[i]?.startsWith(`---\nname: ${n}\n`)));
  ok('kept-own-skill', /Sam's own/.test(await rd(H + '/.agents/skills/cold-read/SKILL.md')));
  ok('linked', (await rd(H + '/.claude/skills/debugging/SKILL.md')) === sk[1] && (await rd(H + '/.codex/skills/debugging/SKILL.md')) === sk[1] && (await rd(H + '/.claude/skills/cold-read/SKILL.md')) === null);
  const CM = await rd(H + '/.claude/CLAUDE.md'), CX = await rd(H + '/.codex/AGENTS.md'), GM = await rd(H + '/.gemini/GEMINI.md');
  ok('wired', /^@~\/\.agents\/AGENTS\.md <!-- si:agents/.test(CM || '') && (CX || '').startsWith('# Codex\n\n- Use two spaces in TypeScript.\n\n') && /si:agents/.test(CX || '') && GM === AG, [CM, CX, (GM || '').slice(0, 40)]);

  // the list SI made, without AI
  const IT = await rd(SET + '/inventory.json'), inv = JSON.parse(IT || '{}');
  ok('inventory-projects', ['orbit', 'fieldnotes', 'pixel-garden', 'dotfiles'].every(n => inv.projects?.some(p => p.path === `${H}/${n}` && p.readme === `${H}/${n}/README.md`)), inv.projects?.map(p => p.path));
  ok('inventory-git', inv.projects?.find(p => p.path === H + '/orbit')?.git === true && inv.projects?.find(p => p.path === H + '/orbit')?.commits > 0);
  ok('inventory-notes', ['vault/Projects/orbit roadmap.md', 'vault/Daily/2026-12-09.md', 'notes/ideas.md', 'todo.md', 'Documents/reading-list.md'].every(n => inv.notes?.some(x => x.path === `${H}/${n}`)) && inv.vaults?.[0]?.name === 'vault', inv.notes?.map(x => x.path));
  ok('inventory-system', inv.system?.os === 'Arch Linux' && inv.system?.agents?.join() === 'claude,codex,gemini' && inv.system?.desktop === 'Hyprland' && inv.system?.editors?.join() === 'nvim,code', inv.system);
  ok('inventory-never', clean(IT), seen(IT));

  // what SI's agent was asked, and what it did
  const C = await calls(), look = C.filter(c => c.cmd === 'first-look');
  ok('agent-asked', look.length === 1 && look[0].prompt.startsWith('First look at this computer.') && look[0].prompt.includes(SET + '/inventory.json'), look.map(c => c.prompt.slice(0, 60)));
  ok('agent-started-with-it', C.some(c => c.cmd === 'claude' && c.args.includes('--add-dir') && c.args.at(-1) === look[0]?.prompt));
  ok('signed-in-checked', C.some(c => c.cmd === 'claude' && c.args.join(' ') === 'auth status --json'));
  ok('prompt-never', clean(look[0]?.prompt), seen(look[0]?.prompt));
  const TX = await rd(`${H}/.claude/projects/${MAIN.cwdAbs.replace(/[^a-zA-Z0-9]/g, '-')}/${MAIN.sid}.jsonl`);
  ok('conversation-never', clean(TX), seen(TX));
  await initMemory();
  const NT = [await rd(H + '/.agents/si/memory/you.md'), ...await Promise.all(MEM.projects.map(p => rd(`${H}/.agents/si/memory/projects/${p.n}.md`)))].join('\n');
  ok('notes-kept', MEM.you.some(n => n.src === 'First look' && /Arch Linux/.test(n.x)) && ['orbit', 'pixel-garden', 'fieldnotes', 'dotfiles'].every(n => MEM.projects.some(p => p.n === n && p.notes.some(x => x.src === 'First look'))), [MEM.you, MEM.projects.map(p => p.n)]);
  ok('notes-never', clean(NT), seen(NT));

  // SI's agent can't open those places in any conversation, and knows the first look is the one time it goes looking
  const set = JSON.parse(await rd(H + '/.agents/si/main/.claude/settings.json') || '{}'), md = await rd(H + '/.agents/si/main/CLAUDE.md') || '';
  ok('deny-rules', ['Read(~/.ssh/**)', 'Read(~/.gnupg/**)', 'Read(//**/.env)', 'Read(//**/.env.*)', 'Read(~/.mozilla/**)', 'Read(~/.thunderbird/**)', 'Read(~/.codex/auth.json)', 'Read(~/.claude/.credentials.json)'].every(r => set.permissions?.deny?.includes(r)) && set.permissions?.allow?.includes('Read'), set.permissions?.deny?.length);
  ok('main-md', md.includes('"First look at this computer"') && md.includes('Never open keys, passwords, tokens'));
  await FL.q; const rec = JSON.parse(await rd(SET + '/state.json') || 'null');
  ok('recorded', rec?.choice === 'look' && rec?.sent === true && rec?.ai === 'ok' && rec?.starter === true && rec?.steps?.length === 2 && rec?.anchor?.sid === MAIN.sid, rec);

  // the pictures: what SI said, and the notes it kept
  const th = $('#mth'); if (th) th.scrollTop = th.scrollHeight;
  await shot('first-look-said-dark');
  PREF.theme = 'light'; applyLook(); if (th) th.scrollTop = th.scrollHeight; await shot('first-look-said-light');
  go('memory'); await w(900);
  ok('memory-again', $('#main [data-fl=again]')?.textContent === 'Look around again', $('#main [data-fl=again]')?.textContent);
  await shot('first-look-notes-light');
  PREF.theme = 'dark'; applyLook(); await shot('first-look-notes-dark');
  return JSON.stringify(out);
})()
