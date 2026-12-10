/* The README's two short recordings, run by take.sh at 1x:
   paint   a pointer drags through SI's box on Home and the marbled paint follows it; SI's eyes follow too
   answer  Claude Code asks before running the physics tests and the answer is picked from the chat
   Each is "si:rec <name> x y w h" … "si:rec": every frame in between is saved, cut to that box, with its time. */
(async () => {
  const w = ms => new Promise(r => setTimeout(r, ms));
  const until = async (ok, ms = 8000) => { for (const t0 = Date.now(); !ok() && Date.now() - t0 < ms;) await w(100) };
  const quiet = () => document.querySelectorAll('.toast,.bsay').forEach(e => e.remove());
  const move = (x, y) => dispatchEvent(new PointerEvent('pointermove', { clientX: x, clientY: y, bubbles: true, pointerType: 'mouse' }));
  const box = (r, pad) => [r.left - pad, r.top - pad, r.width + 2 * pad, r.height + 2 * pad].map(Math.round).join(' ');
  const union = (a, b) => { const l = Math.min(a.left, b.left), t = Math.min(a.top, b.top); return { left: l, top: t, width: Math.max(a.right, b.right) - l, height: Math.max(a.bottom, b.bottom) - t } };

  await w(3500);
  PREF.theme = 'dark'; applyLook(); await w(500);

  // paint: a figure of eight through the box, a quick swipe back, then the paint settles
  MAIN.shown = false; go('home'); await w(2200); quiet();
  const mf = $('#mf').getBoundingClientRect(), hb = ($('.hb') || $('#mf')).getBoundingClientRect();
  const area = union(mf, hb);
  move(mf.left - 60, mf.top + mf.height / 2); await w(300);
  console.log(`si:rec paint-dark ${box(area, 28)}`); await w(500);
  const t0 = performance.now(), T = 3400;
  for (let t = 0; t < T; t = performance.now() - t0) {
    const a = t / T * Math.PI * 2;
    move(mf.left + mf.width * (.5 + .42 * Math.sin(a)), mf.top + mf.height * (.5 + .32 * Math.sin(2 * a)));  // a figure of eight
    await w(16);
  }
  for (let i = 0; i <= 30; i++) { move(mf.right - 40 - (mf.width - 80) * i / 30, mf.top + mf.height * (.35 + .3 * i / 30)); await w(16) }
  move(mf.left - 80, mf.bottom + 60); await w(1600);
  console.log('si:rec'); await w(400);

  // answer: the question card in the collision session, then the pick
  const s = S.find(x => x.t === 'Fix the collision bug');
  go('session-' + s.id); await w(300); if (s.tab !== 'chat') { s.tab = 'chat'; setTab(s) }
  await until(() => $('.ask .aopt')); await w(1500); quiet();
  const card = $('.ask').getBoundingClientRect(), comp = $('.cbox').getBoundingClientRect();
  const r = { left: card.left, top: card.top - 150, width: card.width, height: comp.bottom - card.top + 150 };
  console.log(`si:rec answer-dark ${box(r, 24)}`); await w(1400);
  $('.ask .aopt').click();
  await until(() => !$('.ask .aopt'), 6000);
  await until(() => /12 physics tests pass/.test($('#main .col').textContent), 9000); await w(1600);
  console.log('si:rec'); await w(400);
  return 'done';
})()
