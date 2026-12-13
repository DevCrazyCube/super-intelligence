/* Checks for updating SI (app/update.js, the Updates section in Settings), on the example world:
     SI_SHOTS_OUT=/tmp/si-checks sh scripts/shots/take.sh scripts/shots/update.js
   take.sh starts a stand-in for GitHub (ghstub.mjs) and points SI at it and at its stand-in pkexec, which runs nothing.
   This writes what the stand-in serves (gh/scenario) and how its pkexec answers (gh/pkexec.mode), next to the made-up
   home, and reads back what reached them (gh/hits.jsonl, gh/pkexec.jsonl). Pictures: the row up to date, with a newer
   SI out (dark and light), installing, restarting and an error. With SI_UPDATE_INSTALLED empty, SI runs from source:
   it checks that row instead. Prints SI_TEST> {...} with every check; "fail" lists the ones that didn't pass. */
(async () => {
  const w = ms => new Promise(r => setTimeout(r, ms));
  const frames = n => new Promise(r => { const f = () => (--n ? requestAnimationFrame(f) : r()); requestAnimationFrame(f) });
  const quiet = () => document.querySelectorAll('.toast,.bsay').forEach(e => e.remove());
  const shot = async (name, ms = 700) => { await w(ms); quiet(); await frames(3); await w(120); console.log('si:shot ' + name); await w(300) };
  const until = async (f, ms = 10000) => { for (const t0 = Date.now(); !f() && Date.now() - t0 < ms;) await w(100); return f() };
  const out = { fail: [] }; const ok = (k, v, seen) => { out[k] = v ? true : (seen === undefined ? false : seen); if (!v) out.fail.push(k) };
  const toastHas = t => [...document.querySelectorAll('.toast')].some(e => e.textContent.includes(t));
  const W = APP.home.slice(0, APP.home.lastIndexOf('/')), G = W + '/gh', CACHE = APP.home + '/.cache/si';
  const rd = async p => (await APP.readText(p, 4 << 20)).text ?? null;
  const jl = async f => ((await rd(G + '/' + f)) || '').split('\n').filter(Boolean).map(l => { try { return JSON.parse(l) } catch { return null } }).filter(Boolean);
  const put = (f, t) => APP.writeText(G + '/' + f, t);
  const hits = async () => (await jl('hits.jsonl')).filter(h => h.path.endsWith('/releases/latest'));
  const left = async () => { const r = await APP.list(CACHE); return (r.items || r.entries || (Array.isArray(r) ? r : [])).map(x => x.name || x.n).filter(n => /^update-/.test(n || '')) };
  const row = () => $('#ups .set');
  const b = () => row()?.querySelector('b')?.textContent, sm = () => row()?.querySelector('small')?.textContent;
  const btns = () => [...(row()?.querySelectorAll('button') || [])].map(x => x.textContent);
  const ver = () => $('#sver')?.textContent;
  const V = APP.version, N = V.replace(/\d+$/, d => +d + 1);
  const ROSE = ['rgb(255, 126, 170)', 'rgb(192, 36, 94)'];
  const noRose = () => [...document.querySelectorAll('#ups, #ups *, #sver, #sver *')].every(e => { const c = getComputedStyle(e); return ![c.color, c.backgroundColor, c.borderTopColor, c.outlineColor].some(x => ROSE.includes(x)) });
  const press = async name => { const x = [...(row()?.querySelectorAll('button') || [])].find(y => y.textContent === name); if (!x) return false; x.click(); return true };
  const view1 = async () => { $('#ups')?.scrollIntoView({ block: 'end' }); await w(200) };

  await w(2500); PREF.theme = 'dark'; applyLook(); go('settings'); await w(400);
  const first = await APP.update.get();

  if (!first.installed) {
    // SI from source: it looks for new versions too, but says to update with git pull, and offers no Update
    await until(() => /up to date/.test(b() || ''), 15000);
    ok('source-uptodate', b() === `SI ${V}, up to date` && sm() === 'This SI runs from source, so it updates with git pull.' && btns().join() === 'Check now', [b(), sm(), btns()]);
    await put('scenario', 'newer'); await w(61500); await press('Check now');
    await until(() => /is out/.test(b() || ''));
    ok('source-newer', b() === `SI ${N} is out` && sm() === `You have ${V}, from source: update it with git pull.` && btns().join() === 'What’s new', [b(), sm(), btns()]);
    ok('source-install-refused', /git pull/.test((await APP.update.install()).error?.text || '') && !(await jl('pkexec.jsonl')).length);
    await view1(); await shot('update-source-dark');
    return JSON.stringify(out);
  }

  // when it starts: one look at GitHub, and the row says it's up to date
  await until(() => /up to date/.test(b() || ''), 15000);
  let h = await hits();
  ok('start-asks-once', h.length === 1 && h[0].ua === 'SI-updater', h);
  ok('row-up-to-date', b() === `SI ${V}, up to date` && sm() === 'SI looks for a new version when it starts and every few hours.' && btns().join() === 'Check now', [b(), sm(), btns()]);
  ok('sidebar-plain', ver() === `SI ${V} on workstation`, ver());
  ok('section-last', [...document.querySelectorAll('#main .sg')].map(x => x.textContent).at(-1) === 'Updates');
  // the page asks the main process as often as it likes; only the timers ask GitHub
  for (let i = 0; i < 30; i++) { await APP.update.get(); view() }
  await w(300);
  ok('paints-never-ask', (await hits()).length === 1);
  // Check now so soon after: from what SI knows, and it says so
  await press('Check now'); await until(() => toastHas('is the newest'));
  ok('check-now-soon', (await hits()).length === 1 && toastHas(`SI ${V} is the newest`));
  await view1(); await shot('update-uptodate-dark');

  // a newer SI: Check now a minute later finds it
  await put('scenario', 'newer');
  await w(61500); quiet();
  await press('Check now');
  await until(() => /is out/.test(b() || ''));
  ok('check-now-asks', (await hits()).length === 2);
  ok('row-newer', b() === `SI ${N} is out` && sm() === `You have ${V}. Updating asks for your password, then SI restarts; your sessions keep running.` && btns().join() === 'What’s new,Update', [b(), sm(), btns()]);
  ok('sidebar-hint', ver() === `SI ${V} on workstation · ${N} is out` && $('#sver a')?.getAttribute('href') === '#settings', ver());
  ok('no-rose', noRose());
  const lk = [...row().querySelectorAll('button')].find(x => x.textContent === 'What’s new'), up = [...row().querySelectorAll('button')].find(x => x.textContent === 'Update');
  ok('quiet-controls', lk.classList.contains('lk') && up.classList.contains('btn') && !up.classList.contains('pri'));
  await view1(); await shot('update-dark');
  PREF.theme = 'light'; applyLook(); segPick('theme', 'light'); await w(500); ok('no-rose-light', noRose()); await view1(); await shot('update-light');
  // What's new: the release page, in the browser (a test run opens none, and says so)
  const opened = await APP.update.open();
  ok('whats-new', opened.ok === true && opened.test === true, opened);
  await press('What’s new'); await w(400);
  ok('whats-new-click', !document.querySelector('.toast'));

  // Update, refused on the way: the download changed, then a redirect to another host
  const refused = async (k, re, name) => {
    await put('scenario', k); quiet();
    const c0 = (await jl('pkexec.jsonl')).length;
    await press(btns().includes('Try again') ? 'Try again' : 'Update');
    await until(() => re.test(sm() || ''), 15000);
    ok(name, re.test(sm() || '') && btns().join() === 'What’s new,Try again' && (await jl('pkexec.jsonl')).length === c0 && !(await left()).length, [sm(), btns()]);
  };
  await refused('tampered', /^The download didn’t match GitHub’s checksum, so SI didn’t install it\.$/, 'tampered-refused');
  await refused('foreign', /^GitHub sent the download somewhere SI doesn’t trust, so it stopped\.$/, 'foreign-refused');
  ok('foreign-never-reached', !(await jl('foreign.jsonl')).length);
  await put('scenario', 'newer');

  // the password prompt closed: nothing changes. What pkexec was handed is the package GitHub vouched for
  await put('pkexec.mode', 'cancel'); await press('Try again');
  await until(() => /password prompt was closed/.test(sm() || ''), 15000);
  ok('cancelled', sm() === 'The password prompt was closed, so nothing changed.' && btns().join() === 'What’s new,Try again', [sm(), btns()]);
  const calls = await jl('pkexec.jsonl'), c = calls.at(-1) || {}, good = ((await rd(G + '/good.sha256')) || '').trim();
  ok('pkexec-argv', calls.length === 1 && JSON.stringify(c.args.slice(0, 3)) === '["/usr/bin/pacman","-U","--noconfirm"]' && c.args.length === 4, c);
  ok('pkexec-file', c.args[3].startsWith(CACHE + '/update-') && c.args[3].endsWith(`/si-${N}-1-any.pkg.tar.zst`) && c.sha256 === good && c.dir_mode === '0o700', c);
  ok('download-gone', !(await left()).length);
  await view1(); await shot('update-error-light');

  // pacman failing: its last error
  await put('pkexec.mode', 'fail'); await press('Try again');
  await until(() => /pacman/.test(sm() || ''), 15000);
  ok('pacman-failed', sm() === 'pacman couldn’t install it: failed to commit transaction (conflicting files).', sm());

  // installed: while the password is asked for, then SI restarts (a test run only says so) and offers nothing more
  await put('pkexec.mode', 'wait'); await press('Try again');
  await until(() => /Installing/.test(sm() || ''), 15000);
  ok('installing', b() === `Updating to SI ${N}` && sm() === 'Installing. Your computer asks for your password.' && !btns().length, [b(), sm(), btns()]);
  await view1(); await shot('update-installing-light', 300);
  await put('pkexec.mode', 'ok');
  await until(() => /restarts now/.test(sm() || ''), 15000);
  ok('restarting', b() === `SI ${N} is installed` && sm() === 'SI restarts now. Your sessions keep running.' && !btns().length, [b(), sm(), btns()]);
  await view1(); await shot('update-restarting-light', 300);
  const n = (await jl('pkexec.jsonl')).length, again = await APP.update.install();
  ok('nothing-more', again.state === 'restarting' && (await jl('pkexec.jsonl')).length === n && (await APP.update.check()).state === 'restarting');
  ok('download-gone-after', !(await left()).length);
  PREF.theme = 'dark'; applyLook();
  return JSON.stringify(out);
})();
