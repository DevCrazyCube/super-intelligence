/* Checks for the Browser tab and the pages agents open (ui/web.js, app/browser.js, app/pages.js), on the example world:
     SI_SHOTS_OUT=/tmp/browser-shots sh scripts/shots/take.sh scripts/shots/browser.js
   The stand-in agent in "Add a dark mode to Settings" acts out opening pages when SI types "::page <step>" into it
   (agent.py): a Claude Doc it writes and then edits, an HTML artifact it publishes and then changes, a dev server and
   an HTML file in its folder. The pages are served by the stand-in on 127.0.0.1, and the transcript's results point
   there. Prints SI_TEST> {...} with every check; "fail" lists the ones that didn't pass. Also takes the README's two
   pictures of it (browser-view and browser, dark and light). */
(async () => {
  const w = ms => new Promise(r => setTimeout(r, ms));
  const frames = n => new Promise(r => { const f = () => (--n ? requestAnimationFrame(f) : r()); requestAnimationFrame(f) });
  const quiet = () => document.querySelectorAll('.toast,.bsay').forEach(e => e.remove());
  const shot = async (name, ms = 700) => { await w(ms); quiet(); await frames(3); await w(400); console.log('si:shot ' + name); await w(300) };
  const until = async (f, ms = 10000) => { for (const t0 = Date.now(); !f() && Date.now() - t0 < ms;) await w(100); return f() };
  const out = { fail: [] }; const ok = (k, v, seen) => { out[k] = v ? true : (seen === undefined ? false : seen); if (!v) out.fail.push(k) };
  // the example world's sessions, once SI has read them (on a busy machine that takes longer than a fixed wait)
  await until(() => SS.rorb1 && SS.rfld1, 30000);
  const s = SS.rorb1, cx = SS.rfld1;
  const step = (x, k) => APP.tmux.send(x.tmux, `::page ${k} ${x.sid || ''}`, true);
  let L = null;
  const log = async () => { try { L = JSON.parse((await APP.readText(APP.home + '/.pages.json', 1 << 20)).text) } catch { } return L };
  const hits = p => (L && L.hits[p]) || 0;
  const placed = () => JSON.parse(WEB.last || '[]');
  const labels = x => [...(pq(x, '.shd .seg') || document).querySelectorAll('.shd .seg .tl')].map(e => e.textContent).join();
  const tab = k => pq(s, `.shd [data-a=tab][data-v=${k}]`);
  const rows = () => [...(pq(s, '.col') || document.createElement('i')).querySelectorAll('.wrow')].map(r => r.querySelector('b').textContent + '|' + r.querySelector('.wk').textContent);
  const loaded = t => s.wst && !s.wst.loading && (!t || s.wst.title === t);

  await w(3500); PREF.theme = 'dark'; applyLook(); MAIN.shown = false; go('home'); await w(800);

  // every session has the tab, SI's own too, between Terminal and Changes
  go('session-main'); await w(700);
  ok('tabs-si', labels(MAIN) === 'Chat,Terminal,Browser,Changes', labels(MAIN));
  go('session-rorb1'); s.tab = 'chat'; setTab(s); await w(900);
  ok('tabs-session', labels(s) === 'Chat,Terminal,Browser,Changes', labels(s));

  // nothing opened yet: one line, and the address field
  tab('web').click(); await w(700);
  ok('empty', pq(s, '.wempty')?.textContent === 'Pages this session opens show up here.' && !!pq(s, '.wbar .wu') && !pq(s, '[data-a=wnav]') && !placed().length, [pq(s, '.wempty')?.textContent, placed()]);
  await shot('browser-empty');

  /* a Claude Doc: a View row where it happens, a dot on the tab, and no switching */
  tab('chat').click(); await w(600);
  step(s, 'doc');
  await until(() => rows().length && pq(s, '.wdot'), 15000);
  ok('row-doc', rows().join() === 'Dark mode plan|Claude Doc' && !!pq(s, '.wrow [data-a=wview]'), rows());
  ok('dot', !!pq(s, '.shd [data-v=web] .wdot') && /new page/.test(tab('web').getAttribute('aria-label')));
  ok('no-switch', s.tab === 'chat' && !placed().length, [s.tab, placed()]);
  await shot('browser-row-before');
  pq(s, '.wrow [data-a=wview]').click();
  await until(() => s.tab === 'web' && loaded('Dark mode plan'), 15000); await w(900);
  ok('view-opens', s.tab === 'web' && s.web?.k === 'doc' && /\/doc\/dark-mode-plan$/.test(s.web.u) && loaded('Dark mode plan'), [s.tab, s.web, s.wst]);
  ok('placed', placed().length === 1 && placed()[0].id === 'rorb1' && placed()[0].w > 600, placed());
  ok('dot-gone', !pq(s, '.wdot'));
  ok('address', pq(s, '.wu')?.value === s.web.u && !!pq(s, '[data-a=wext]') && !!pq(s, '[data-v=back]'), pq(s, '.wu')?.value);
  await shot('browser-row-after');

  // the doc grows: its page shows each new part by itself, without loading again
  step(s, 'docup'); await w(2200); step(s, 'docup'); await w(2200); step(s, 'docup');
  await until(() => (log(), L && L.doc >= 4 && hits('/doc/dark-mode-plan.json') > 8), 15000); await w(1800); await log();
  ok('doc-live', hits('/doc/dark-mode-plan') === 1 && hits('/doc/dark-mode-plan.json') > 8 && L.doc === 4 && s.web.v === '4', [L && L.hits, L && L.doc, s.web.v]);
  await shot('browser-doc-live');

  /* an HTML artifact while the doc is showing: it waits, with the dot, until you look */
  step(s, 'art');
  await until(() => s.wnext?.k === 'artifact', 15000); await w(500);
  ok('art-waits', s.tab === 'web' && s.web.k === 'doc' && s.wnext?.t === 'Settings preview' && !!pq(s, '.wdot'), [s.tab, s.web, s.wnext]);
  await shot('browser-dot');
  tab('chat').click(); await until(() => rows().length === 2, 8000); await w(600);
  ok('rows-both', rows().join() === 'Dark mode plan|Claude Doc,Settings preview|Artifact', rows());
  await shot('browser-rows');
  // the README's pictures: a chat with its View rows here, the Browser tab with the artifact below
  for (const theme of ['dark', 'light']) { PREF.theme = theme; applyLook(); await w(300); pq(s, '.log').scrollTop = 1e6; await shot(`browser-view-${theme}`, 1000) }
  PREF.theme = 'dark'; applyLook(); await w(300);
  [...pq(s, '.col').querySelectorAll('.wrow')].at(-1).querySelector('[data-a=wview]').click();
  await until(() => s.tab === 'web' && s.web.k === 'artifact' && loaded('Settings preview'), 15000); await w(900); await log();
  ok('art-opens', s.web.k === 'artifact' && hits('/artifact/settings-preview') === 1 && s.web.v === 'v1', [s.web, L && L.hits]);
  await shot('browser-art-v1');
  // a new version: the page loads again, there
  step(s, 'artup');
  await until(() => (log(), hits('/artifact/settings-preview') === 2) && loaded('Settings preview'), 15000); await w(1200);
  ok('art-reloads', hits('/artifact/settings-preview') === 2 && s.web.v === 'v2' && s.tab === 'web' && !pq(s, '.wdot'), [L && L.hits, s.web]);
  await shot('browser-art-v2');
  for (const theme of ['dark', 'light']) { PREF.theme = theme; applyLook(); await shot(`browser-${theme}`, 1200) }
  PREF.theme = 'dark'; applyLook(); await w(500);
  ok('theme-keeps-place', placed().length === 1, placed());
  // and while you're on another tab: loaded again out of sight, and the dot says so
  tab('chat').click(); await w(500);
  step(s, 'artup');
  await until(() => (log(), hits('/artifact/settings-preview') === 3), 15000); await w(500);
  ok('art-reloads-hidden', hits('/artifact/settings-preview') === 3 && s.tab === 'chat' && !!pq(s, '.wdot') && !placed().length, [L && L.hits, s.tab, placed()]);
  tab('web').click(); await until(() => loaded('Settings preview'), 8000); await w(600);
  ok('tab-shows-it', s.tab === 'web' && s.web.v === 'v3' && !pq(s, '.wdot') && placed().length === 1, [s.web, placed()]);

  // what the page itself can reach: nothing of SI's or Node's, and every permission refused
  await log(); const pr = (L && L.probe || []).map(q => Object.fromEntries(new URLSearchParams(q)));
  ok('page-sandboxed', pr.length >= 2 && pr.filter(p => p.si).every(p => p.si === 'undefined' && p.req === 'undefined' && p.proc === 'undefined' && p.notify === 'denied' && p.camera !== 'granted' && p.clip !== 'read'), pr.slice(0, 2));

  /* nothing is drawn over a page: a dialog, a menu or the drawer hides it */
  ask('A dialog', 'Over the page.', 'OK', () => { }); await w(500);
  ok('hidden-dialog', !placed().length, placed());
  closeModal(); await w(600);
  ok('back-after-dialog', placed().length === 1, placed());

  /* the choice in Settings, a page of its own: the session's page goes while it's on screen */
  go('settings'); await w(700);
  ok('hidden-settings', !placed().length, placed());
  const set = [...$$('#main .set')].find(e => /When an agent opens a page/.test(e.textContent));
  set?.scrollIntoView({ block: 'center' }); await w(300);
  ok('settings-default', $('input[name=webswitch][value=view]')?.checked && /Show a View button/.test(set?.textContent || '') && /Switch to it/.test(set?.textContent || ''));
  // the choice is on the row's own line, on the right
  const sr = set?.getBoundingClientRect(), cr = set?.querySelector('.seg')?.getBoundingClientRect();
  ok('settings-row', sr && cr && cr.top > sr.top && cr.bottom < sr.bottom && Math.abs(sr.right - cr.right) < 1, [sr, cr]);
  await shot('browser-settings');
  $('input[name=webswitch][value=switch]').click(); await w(300);
  ok('settings-switch', PREF.webSwitch === 'switch' && JSON.parse(localStorage.getItem('si.prefs')).webSwitch === 'switch');
  go('session-' + s.id); await until(() => placed().length === 1, 5000); await w(300);
  ok('back-after-settings', s.tab === 'web' && placed().length === 1, [s.tab, placed()]);
  showCtx(300, 300); await w(300); ok('hidden-menu', !placed().length); hideCtx(); await w(400); ok('back-after-menu', placed().length === 1);

  /* switching to it, when you asked for that: only while you're watching and not typing */
  tab('chat').click(); await w(800);
  step(s, 'dev');
  await until(() => s.tab === 'web' && s.web.k === 'local', 15000);
  await until(() => loaded('orbit'), 8000); await w(700);
  ok('auto-switch', s.tab === 'web' && s.web.k === 'local' && /^http:\/\/127\.0\.0\.1:\d+\/dev\/$/.test(s.web.u) && loaded('orbit'), [s.tab, s.web]);
  await shot('browser-auto-switch');
  tab('chat').click(); await w(500);
  // still typing while the page comes: the hold lasts 3 s from the last key, and a send takes a moment to land
  const typing = setInterval(() => { WEB.typed = Date.now() }, 400);
  WEB.typed = Date.now(); step(s, 'file');
  await until(() => s.wnext?.k === 'file', 15000); await w(800); clearInterval(typing);
  ok('typing-holds', s.tab === 'chat' && s.wnext?.t === 'preview.html' && !!pq(s, '.wdot'), [s.tab, s.wnext]);
  PREF.webSwitch = 'view'; savePrefs();
  // a file in the session's folder opens; one outside it, and anything not a web page, doesn't
  [...pq(s, '.col').querySelectorAll('.wrow')].at(-1).querySelector('[data-a=wview]').click();
  await until(() => s.tab === 'web' && s.wst?.url?.startsWith('file://') && loaded(), 10000); await w(500);
  ok('file-opens', s.web.k === 'file' && s.wst.url === 'file://' + s.cwdAbs + '/preview.html' && !s.werr, [s.web, s.wst, s.werr]);
  // and what it loads: a picture in its folder, not one outside it
  await until(() => (log(), (L && L.probe || []).some(q => /inside=/.test(q))), 6000);
  const fp = Object.fromEntries(new URLSearchParams((L.probe || []).find(q => /inside=/.test(q)) || ''));
  ok('file-stays-in-folder', fp.inside === 'loaded' && fp.outside === 'refused', fp);
  const R = {};
  for (const [k, u] of [['passwd', 'file:///etc/passwd'], ['outside', 'file://' + APP.home + '/fieldnotes/../dotfiles/x.html'], ['js', 'javascript:alert(1)'], ['data', 'data:text/html,<b>x</b>'], ['chrome', 'chrome://gpu'], ['nonhtml', 'file://' + s.cwdAbs + '/package.json']])
    R[k] = (await APP.web.open(s.id, u, s.cwdAbs)).error || 'opened';
  ok('refused', Object.values(R).every(v => v !== 'opened'), R);
  ok('external', (await APP.web.external(s.id)).test === true);
  // a download: refused, and said so
  const base = L.base; let toastSeen = '';
  const mo = new MutationObserver(() => { const t = $('#toasts')?.textContent || ''; if (/Downloads are off/.test(t)) toastSeen = t }); mo.observe($('#toasts'), { childList: true, subtree: true });
  await APP.web.open(s.id, base + '/download', s.cwdAbs); await until(() => toastSeen, 8000); mo.disconnect();
  ok('download-refused', /Downloads are off/.test(toastSeen) && (await APP.readText(APP.home + '/Downloads/report.csv', 1000)).text == null, toastSeen);

  // Codex, and any agent: a local address on its screen
  step(cx, 'dev');
  await until(() => cx.wnext?.k === 'local', 15000);
  ok('codex-screen', cx.wnext?.k === 'local' && /\/dev\/$/.test(cx.wnext.u) && cx.wnew === 1 && cx.tab !== 'web', cx.wnext);

  // SI remembers each session's page
  await w(1200);
  const saved = JSON.parse((await APP.readText(APP.home + '/.agents/si/sessions.json', 1 << 20)).text || '[]').find(o => o.id === 'rorb1');
  ok('remembered', saved?.web?.k === 'file' && /preview\.html$/.test(saved.web.u), saved?.web);

  // Google's sign-in (a stand-in answers for it, app/browser.js): the tab says Google won't sign in here, and offers
  // the site that sent you there in your own browser
  const site = base + '/dev/';
  webGo(s, { u: site, t: '', k: 'nav' }); await until(() => s.wst?.url === site && loaded('orbit'), 8000); await w(500);
  const y0 = placed()[0]?.y || 0;
  webGo(s, { u: 'https://accounts.google.com/v3/signin/identifier?continue=' + encodeURIComponent(site), t: '', k: 'nav' });
  await until(() => !!pq(s, '.wnote') && loaded(), 8000); await w(600);
  const gb = pq(s, '.wnote [data-a=wext]');
  ok('google-note', s.wst?.google === site && /doesn’t allow signing in inside apps/.test(pq(s, '.wnote')?.textContent || '') && gb?.dataset.v === site && placed().length === 1 && placed()[0].y > y0 + 20, [s.wst, placed(), y0]);
  ok('google-open', (await APP.web.external(s.id, gb?.dataset.v)).test === true);
  for (const theme of ['dark', 'light']) { PREF.theme = theme; applyLook(); await shot(`browser-google-${theme}`, 900) }
  PREF.theme = 'dark'; applyLook();
  webGo(s, { u: site, t: '', k: 'nav' }); await until(() => !pq(s, '.wnote') && loaded('orbit'), 8000); await w(500);
  ok('google-note-goes', !pq(s, '.wnote') && Math.abs((placed()[0]?.y || 0) - y0) < 2, [placed(), y0]);

  // the last picture: back on the artifact
  webGo(s, [...s.msgs].reverse().find(m => m.r === 'w' && m.k === 'artifact')); await until(() => loaded('Settings preview'), 8000); await w(800);
  return JSON.stringify(out);
})()
