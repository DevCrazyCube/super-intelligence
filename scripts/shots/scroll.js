/* Checks for the wheel in a session's Terminal (tmux:scroll in app/main.js), on the example world:
     SI_SHOTS_OUT=/tmp/scroll-shots sh scripts/shots/take.sh scripts/shots/scroll.js
   Prints SI_TEST> {...} with every check; "fail" lists the ones that didn't pass. Three small programs stand in for
   what runs in a pane: one full screen that asked for the mouse (as Claude Code does), one full screen that didn't, and
   a shell with history. The full-screen ones write whatever reaches their input to a file, so the checks read there
   what really arrived. */
(async () => {
  const w = ms => new Promise(r => setTimeout(r, ms));
  const out = { fail: [] }; const ok = (k, v, seen) => { out[k] = v ? true : (seen === undefined ? false : seen); if (!v) out.fail.push(k) };
  await w(2500);
  const H = APP.home;
  // full screen, SGR mouse if asked, and everything read from the keyboard into a file
  const prog = (log, mouse) => ['python3', '-c', `import sys,os,tty,select,time
fd=sys.stdin.fileno(); tty.setraw(fd)
sys.stdout.write('\\x1b[?1049h'+('\\x1b[?1003h\\x1b[?1006h' if ${mouse ? 1 : 0} else '')+'full screen'); sys.stdout.flush()
f=open(${JSON.stringify(log)},'ab'); t=time.time()
while time.time()-t<60:
  r,_,_=select.select([fd],[],[],0.2)
  if r: f.write(os.read(fd,256)); f.flush()`];
  const read = async f => (await APP.readText(f, 1 << 16)).text || '';
  const start = async (id, args) => { const r = await APP.tmux.start({ id, name: 'si-' + id, cwd: H, args, cols: 100, rows: 30 }); await w(1500); return r };

  // Claude Code's way: full screen, asking for the mouse. The wheel reaches it as wheel events in the middle of the pane
  await start('mw1', prog(H + '/.mw1.log', true));
  const up = await APP.tmux.scroll('si-mw1', -6); await w(600);
  const got1 = await read(H + '/.mw1.log');
  ok('fullscreen-mouse-up', up && up.wheel === true && (got1.match(/\x1b\[<64;50;15M/g) || []).length === 2, [up, JSON.stringify(got1)]);
  const down = await APP.tmux.scroll('si-mw1', 3); await w(600);
  const got2 = await read(H + '/.mw1.log');
  ok('fullscreen-mouse-down', down && down.wheel === true && (got2.match(/\x1b\[<65;50;15M/g) || []).length === 1, [down, JSON.stringify(got2)]);
  // a big flick is held to ten notches
  await APP.tmux.scroll('si-mw1', -400); await w(600);
  ok('fullscreen-mouse-capped', ((await read(H + '/.mw1.log')).match(/\x1b\[<64;/g) || []).length === 12);

  // full screen without the mouse: nothing at all, not arrows that would walk through its earlier messages
  await start('mw2', prog(H + '/.mw2.log', false));
  const none = await APP.tmux.scroll('si-mw2', -6); await w(600);
  ok('fullscreen-no-mouse', none && none.none === true && (await read(H + '/.mw2.log')) === '', [none, await read(H + '/.mw2.log')]);

  // a shell with history: tmux's own history view, as before
  await start('mw3', ['sh', '-c', 'seq 1 300; sleep 60']);
  const hist = await APP.tmux.scroll('si-mw3', -6);
  ok('history-scrolls', hist && hist.ok && !hist.wheel && !hist.none, hist);
  const back = await APP.tmux.scroll('si-mw3', 0);
  ok('history-leaves', back && back.ok, back);

  for (const id of ['mw1', 'mw2', 'mw3']) await APP.tmux.kill('si-' + id);
  return JSON.stringify(out);
})()
