/* SI's one clock for what moves by itself: the paint in the boxes, SI (the mascot), the rainbow rings, the flowing
   rainbow in the menu and the spinning dots. Left alone, each of these asks the browser for every screen refresh, and
   one that runs keeps the whole window drawing: on a 144 Hz display that's 144 frames a second while nothing changes,
   two busy CPU cores for a window you aren't using. Here they draw together, in one frame, only as often as they need:
   30 times a second while you use SI, 12 while it's on screen but you aren't (it isn't focused, or you haven't touched
   it for 20 seconds), and not at all while it can't be seen. Between frames SI does nothing. Something that has to be
   smooth for a moment, the paint while you push it or SI while it flies, asks for every frame until it settles.

   PACE.add(f) runs f(now) in the next frame. f returns how many ms until it wants to run again: PACE.rest() for its
   resting rate, 0 for the very next frame, or null to stop until it's added again. */
(() => {
  const due = new Map(), last = new Set();
  let timer = 0, raf = 0, hot = 0;
  const PACE = window.PACE = {
    // the buddy on the desktop is never the focused window, so there only recent movement counts
    focusless: false,
    fps: () => (PACE.focusless || document.hasFocus()) && performance.now() < hot ? 30 : 12,
    rest: () => 1000 / PACE.fps(),
    // someone is using SI: the resting rate goes up for a while
    poke(ms = 20000) { hot = Math.max(hot, performance.now() + ms) },
    add(f, ms = 0) { due.set(f, performance.now() + ms); plan() },
    // runs after the others in its frame: for what only writes styles, so nobody reads layout after it in the frame
    addLast(f, ms = 0) { last.add(f); PACE.add(f, ms) },
  };
  // wait with a timer, not with animation frames: an animation frame that draws nothing still costs a whole frame
  function plan() {
    if (raf) return;
    clearTimeout(timer); timer = 0;
    let next = Infinity; for (const t of due.values()) if (t < next) next = t;
    if (next === Infinity) return;
    const wait = next - performance.now() - 2;
    if (wait <= 0) raf = requestAnimationFrame(run);
    else timer = setTimeout(() => { timer = 0; raf = requestAnimationFrame(run) }, wait);
  }
  // a resting frame lands on a grid of its interval, the same for everyone, so things at rest all draw in one frame
  // instead of each in its own, a few ms apart
  const snap = (now, ms) => ms < 30 ? now + ms : Math.ceil((now + ms / 2) / ms) * ms;
  function run(now) {
    raf = 0;
    // whatever is due within the next few ms draws in this frame as well
    const all = [...due].sort((a, b) => last.has(a[0]) - last.has(b[0]));
    for (const [f, t] of all) {
      if (t > now + 8) continue;
      let next = null; try { next = f(now) } catch (e) { console.error(e) }
      if (next == null) due.delete(f); else due.set(f, snap(now, next));
    }
    plan();
  }
  for (const e of ['pointermove', 'pointerdown', 'keydown', 'wheel']) addEventListener(e, () => PACE.poke(), { passive: true, capture: true });

  /* the CSS loops (the rings' spin, the menu's flowing rainbow, the dots that show a session is working) and the SVG one
     (the menu icon's rainbow): paused, and moved on by hand in the clock's frames. They look the same; they just stop
     asking for frames of their own */
  const svgs = new WeakSet();
  PACE.addLast(function loops(now) {
    // read everything first, then write: a read after a write would work out the page's styles again, once per loop
    const list = document.getAnimations ? document.getAnimations().filter(a => a.effect && a.effect.getTiming().iterations === Infinity) : [];
    const state = list.map(a => a.playState);
    list.forEach((a, i) => { if (state[i] === 'running') a.pause(); if (state[i] !== 'finished' && state[i] !== 'idle') a.currentTime = now });
    for (const s of new Set([...document.querySelectorAll('svg animate, svg animateTransform')].map(x => x.ownerSVGElement))) {
      if (!s) continue;
      if (!svgs.has(s)) { s.pauseAnimations(); svgs.add(s) }
      s.setCurrentTime(now / 1000);
    }
    return PACE.rest();
  });
})();
