/* SI, the mascot: a glossy ball with a ring of particles around it, drawn with three.js.
   In the app it is one layer above everything that is never rebuilt when you change pages. app.js says where
   there is room for it (window.buddySpot) and it flies there. It only ever idles: it floats, blinks, follows the
   cursor and dozes off when you're still; it doesn't react to what the agents are doing.
   buddy.html uses the same character for the copy that follows your cursor around the desktop. */
import * as THREE from './vendor/three.module.min.js';

const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const TAU = Math.PI * 2, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const ease = t => 1 - Math.pow(1 - clamp(t, 0, 1), 3), damp = (r, dt) => 1 - Math.exp(-r * dt);
const STOPS = [[0, 0xf472b6], [.36, 0xc084fc], [.62, 0x8b7cf6], [.86, 0x60a5fa], [1, 0x7dd3fc]].map(([a, h]) => [a, new THREE.Color(h)]);
function rainbow(u, o = new THREE.Color()) { u = clamp(u, 0, 1); let k = 0; while (k < STOPS.length - 2 && u > STOPS[k + 1][0]) k++; const [a, ca] = STOPS[k], [b, cb] = STOPS[k + 1]; return o.copy(ca).lerp(cb, (u - a) / (b - a)) }

/* a soft studio for reflections: a white softbox above, pink and blue panels behind */
function studio(R) {
  const s = new THREE.Scene();
  s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 p;float lamp(vec3 d,float a,float b){return smoothstep(a,b,dot(p,normalize(d)));}
    void main(){vec3 c=mix(vec3(.02,.015,.035),vec3(.3,.26,.4),smoothstep(-.3,1.,p.y));
    c+=vec3(4.)*lamp(vec3(.35,1.,.55),.9,.97);c+=vec3(1.,.32,.68)*2.4*lamp(vec3(-1.,.3,-.25),.78,.94);
    c+=vec3(.28,.6,1.)*2.4*lamp(vec3(1.,.2,-.3),.78,.94);c+=vec3(.85,.8,1.)*.9*lamp(vec3(0.,.15,1.),.6,.95);gl_FragColor=vec4(c,1.);}`,
  })));
  const pm = new THREE.PMREMGenerator(R), t = pm.fromScene(s, .035).texture; pm.dispose(); return t;
}
function grad(geo) {
  const dir = new THREE.Vector3(.75, -.6, .3).normalize(), p = geo.attributes.position, n = p.count, a = new Float32Array(n * 3), v = new THREE.Vector3(), c = new THREE.Color();
  let lo = 1e9, hi = -1e9;
  for (let i = 0; i < n; i++) { const d = v.fromBufferAttribute(p, i).dot(dir); lo = Math.min(lo, d); hi = Math.max(hi, d) }
  for (let i = 0; i < n; i++) { rainbow((v.fromBufferAttribute(p, i).dot(dir) - lo) / (hi - lo), c); a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); return geo;
}
function glowTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.3, 'rgba(255,255,255,.35)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/* the character, drawn into a square canvas of px css pixels */
export function character(canvas, px) {
  const R = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  R.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); R.setSize(px, px, false);
  R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.NeutralToneMapping; R.toneMappingExposure = 1.05; R.setClearColor(0, 0);
  const scene = new THREE.Scene(); scene.environment = studio(R);
  const cam = new THREE.PerspectiveCamera(24, 1, .1, 40), dist = 1.24 / Math.tan(THREE.MathUtils.degToRad(12));
  cam.position.set(0, .3, dist); cam.lookAt(0, 0, 0);
  scene.add(new THREE.HemisphereLight(0xf2eeff, 0x2a2236, .55));
  const key = new THREE.DirectionalLight(0xffffff, 1.5); key.position.set(2.5, 4, 4); scene.add(key);
  for (const [c, x, y] of [[0xf472b6, -2.6, 1.2], [0x7dd3fc, 2.6, .6]]) { const l = new THREE.PointLight(c, 8, 12); l.position.set(x, y, -1.2); scene.add(l) }

  const root = new THREE.Group(); scene.add(root);      // floats and leans
  const head = new THREE.Group(); root.add(head);       // turns toward the cursor
  const bm = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .16, clearcoat: 1, clearcoatRoughness: .05, iridescence: .25, iridescenceIOR: 1.25 });
  const ball = new THREE.Mesh(grad(new THREE.SphereGeometry(.5, 96, 64)), bm); head.add(ball);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xb08cff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, opacity: .22 }));
  glow.scale.setScalar(1.9); glow.position.z = -.4; root.add(glow);
  const EYE = new THREE.MeshPhysicalMaterial({ color: 0x16111f, roughness: .12, clearcoat: 1, clearcoatRoughness: .05 });
  const PILL = new THREE.CapsuleGeometry(.05, .1, 8, 16), ARC = new THREE.TorusGeometry(.06, .021, 10, 28, Math.PI);
  const eyes = [-1, 1].map(s => { const g = new THREE.Group(); head.add(g); const p = new THREE.Mesh(PILL, EYE); p.scale.z = .5; g.add(p); const a = new THREE.Mesh(ARC, EYE); a.position.y = -.025; a.scale.setScalar(1e-4); g.add(a); return { g, p, a, s } });

  /* the ring: three bands of particles on a tilted plane, inner ones orbiting faster, like Saturn's */
  const ring = new THREE.Group(); root.add(ring);
  const N = 110, dots = [], col = new THREE.Color();
  const im = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshBasicMaterial({ toneMapped: false }), N); im.frustumCulled = false; ring.add(im);
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < N; i++) {
    const band = i < 34 ? 0 : i < 84 ? 1 : 2, r = [.76, .87, .99][band] + (rnd() - .5) * .05, a = rnd() * TAU;
    dots.push({ a, r, w: [1.3, 1, .78][band] * (.9 + rnd() * .2), y: (rnd() - .5) * .03, sz: .016 + rnd() * .02 * (band === 1 ? 1.15 : .85), base: rainbow(((a / TAU) + band * .12) % 1).clone(), tw: rnd() * TAU });
  }
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), Sc = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1);

  const S = { lookT: new THREE.Vector2(), lookE: new THREE.Vector2(), lookH: new THREE.Vector2(), vel: new THREE.Vector2(), lean: new THREE.Vector2(),
    poke: 0, blink: 0, bt: 9, nb: 2, phase: 0, t: 0, still: 0 };

  function update(dt) {
    S.t += dt * (RM ? .4 : 1); const t = S.t;
    S.poke *= Math.exp(-dt * 2.8); S.still += dt;
    S.nb -= dt; if (S.nb <= 0) { S.bt = 0; S.nb = Math.random() < .2 ? .3 : 2 + Math.random() * 4 } S.bt += dt; S.blink = S.bt < .16 ? Math.sin(Math.PI * S.bt / .16) : 0;
    const sleepy = clamp((S.still - 40) / 6, 0, 1);
    S.lookE.x += (S.lookT.x - S.lookE.x) * damp(16, dt); S.lookE.y += (S.lookT.y - S.lookE.y) * damp(16, dt);
    S.lookH.x += (S.lookT.x - S.lookH.x) * damp(4.5, dt); S.lookH.y += (S.lookT.y - S.lookH.y) * damp(4.5, dt);
    S.lean.x += (clamp(S.vel.x * .0008, -.4, .4) - S.lean.x) * damp(8, dt); S.lean.y += (clamp(S.vel.y * .0005, -.25, .25) - S.lean.y) * damp(8, dt);

    // a slow float and breath; a click gives a little squish
    const pk = S.poke * Math.sin(t * 28), sy = (1 + .08 * pk) * (1 + .012 * Math.sin(t * 2.2)), sx = 1 - .05 * pk;
    root.position.y = (RM ? 0 : Math.sin(t * 1.6) * .035) - (1 - sy) * .5 - sleepy * .04;
    root.rotation.set(S.lean.y, 0, -S.lean.x);
    ball.scale.set(sx, sy, sx); ball.rotation.y += dt * .3;
    head.rotation.set(-S.lookH.y * .38, S.lookH.x * .55, 0);

    const hap = ease((S.poke - .3) / .4), open = 1 - hap;
    for (const e of eyes) {
      const yaw = e.s * .27 + S.lookE.x * .3, pitch = .1 + S.lookE.y * .24;
      V.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
      e.g.position.copy(V).multiplyScalar(.49); e.g.quaternion.setFromUnitVectors(Z, V);
      const h = Math.max(.06, (1 - S.blink) * (1 - .62 * sleepy));
      e.p.scale.set(Math.max(1e-4, open), Math.max(1e-4, h * open), Math.max(1e-4, .5 * open));
      e.a.scale.setScalar(Math.max(1e-4, hap));
    }

    // the ring orbits slowly, inner bands faster, and twinkles
    S.phase += dt * .22;
    ring.rotation.set(.34 - S.lookH.y * .12 + S.lean.y * .5, 0, -.3 + S.lookH.x * .1 + Math.sin(S.poke * 9) * S.poke * .2);
    for (let i = 0; i < N; i++) {
      const d = dots[i], a = d.a + S.phase * d.w;
      V.set(Math.cos(a) * d.r, d.y + .02 * S.poke * Math.sin(a * 4 + t * 20), Math.sin(a) * d.r);
      M4.compose(V, Q, Sc.setScalar(d.sz * (.75 + .25 * Math.sin(t * 2 + d.tw))));
      im.setMatrixAt(i, M4);
    }
    im.instanceMatrix.needsUpdate = true;
  }
  for (let i = 0; i < N; i++) im.setColorAt(i, dots[i].base);
  im.instanceColor.needsUpdate = true;
  return {
    look(x, y) { S.lookT.set(clamp(x, -1, 1), clamp(y, -1, 1)) },
    moved() { S.still = 0 },
    vel(x, y) { S.vel.set(x, y) },
    poke() { S.poke = 1; S.bt = 0; S.still = 0 },
    update, render() { R.render(scene, cam) },
  };
}

/* without WebGL: the same character as a flat drawing whose eyes still follow you */
function flat(host, px) {
  host.classList.add('flat');
  const dots = [...Array(26)].map((_, i) => { const a = i / 26 * TAU; return [Math.cos(a) * 80, Math.sin(a) * 24, i] });
  const dot = ([x, y, i]) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(2.2 + (i % 3) * .7).toFixed(1)}" fill="${['#f472b6', '#c084fc', '#8b7cf6', '#60a5fa', '#7dd3fc'][i % 5]}"/>`;
  const svg = `<svg viewBox="-100 -100 200 200" width="${px}" height="${px}" aria-hidden="true"><defs><linearGradient id="bgr" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f472b6"/><stop offset=".36" stop-color="#c084fc"/><stop offset=".62" stop-color="#8b7cf6"/><stop offset=".86" stop-color="#60a5fa"/><stop offset="1" stop-color="#7dd3fc"/></linearGradient></defs>
  <g transform="rotate(-16)">${dots.filter(d => d[1] < 0).map(dot).join('')}</g><circle r="41" fill="url(#bgr)"/><g class="eyes"><rect x="-15" y="-14" width="8" height="18" rx="4" fill="#16111f"/><rect x="7" y="-14" width="8" height="18" rx="4" fill="#16111f"/></g><g transform="rotate(-16)">${dots.filter(d => d[1] >= 0).map(dot).join('')}</g></svg>`;
  host.querySelector('canvas').outerHTML = svg; const eyes = host.querySelector('.eyes');
  return { moved() {}, vel() {}, poke() {}, update() {}, render() {}, look(x, y) { eyes.setAttribute('transform', `translate(${(x * 9).toFixed(1)} ${(-y * 7).toFixed(1)})`) } };
}

/* in the app: one copy on top of every page */
function mount() {
  const BOX = 200, el = document.createElement('div'); el.id = 'buddy';
  el.innerHTML = `<canvas width="${BOX}" height="${BOX}"></canvas><button class="bhit" type="button" aria-label="SI. Click to talk to SI, drag to move, right-click for options"></button>`;
  const say = document.createElement('div'); say.className = 'bsay'; say.setAttribute('role', 'status'); say.setAttribute('aria-live', 'polite');
  document.body.append(el, say);
  let C; try { C = character(el.querySelector('canvas'), BOX) } catch { C = flat(el, BOX) }
  const P = { x: innerWidth / 2, y: innerHeight * .28, vx: 0, vy: 0, s: .02 }, T = { x: P.x, y: P.y };
  let zone = null, zkey = '', manual = null, next = 0, drag = null, hidden = false, cur = null, sayT = 0, last = performance.now();
  const keyOf = () => location.hash + (document.querySelector('#modal.on') ? '|m' : '') + (document.querySelector('#pal.on') ? '|p' : '');
  function rezone() {
    const z = window.buddySpot && window.buddySpot(); if (!z) return;
    const k = keyOf(); if (k !== zkey) { manual = null; next = 0; zkey = k }
    zone = z; if (!z.w && !z.h) { if (T.x !== z.x || T.y !== z.y) { T.x = z.x; T.y = z.y; if (!hidden) PACE.add(frame) } }
    else if (T.x < z.x || T.x > z.x + z.w || T.y < z.y || T.y > z.y + z.h) next = 0;
  }
  function roam(now) {
    if (!zone || !(zone.w || zone.h) || now < next) return;
    // a new spot every few seconds while you use SI; while you don't, now and then
    T.x = zone.x + Math.random() * zone.w; T.y = zone.y + Math.random() * zone.h; next = now + (PACE.fps() >= 30 ? 4000 + Math.random() * 5000 : 20000 + Math.random() * 20000);
  }
  setInterval(rezone, 300); addEventListener('hashchange', () => setTimeout(rezone, 60)); addEventListener('resize', rezone); addEventListener('buddy:layout', rezone);
  addEventListener('pointermove', e => { cur = { x: e.clientX, y: e.clientY }; C.moved() }, { passive: true });
  const hit = el.querySelector('.bhit');
  hit.addEventListener('pointerdown', e => { if (e.button !== 0) return; drag = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: P.x - e.clientX, dy: P.y - e.clientY, moved: false }; hit.setPointerCapture(e.pointerId); if (!hidden) PACE.add(frame) });
  hit.addEventListener('pointermove', e => { if (!drag) return; if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 5) { drag.moved = true; el.classList.add('drag') } if (drag.moved) { T.x = e.clientX + drag.dx; T.y = e.clientY + drag.dy } });
  hit.addEventListener('pointerup', () => { if (!drag) return; const d = drag; drag = null; el.classList.remove('drag'); if (d.moved) { manual = { x: T.x, y: T.y }; zkey = keyOf() } else { C.poke(); window.buddyClick && window.buddyClick() } });
  hit.addEventListener('pointercancel', () => { drag = null; el.classList.remove('drag') });
  hit.addEventListener('contextmenu', e => { e.preventDefault(); window.buddyMenu && window.buddyMenu(e.clientX, e.clientY) });
  hit.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); C.poke(); window.buddyClick && window.buddyClick() } });

  // drawn on SI's one clock (pace.js): every frame while you drag SI, 60 times a second while it flies somewhere, and
  // floating in place at the clock's resting rate. Hidden (out on the desktop), it doesn't draw at all
  let tf = '';
  function frame(now) {
    if (hidden) { last = now; return null }
    const busy = drag || Math.abs(P.vx) + Math.abs(P.vy) > 15 || Math.abs(P.s - (zone ? zone.s : 1)) > .01;
    const dt = clamp((now - last) / 1000, 0, .1); last = now;
    roam(now);
    const goal = drag && drag.moved ? T : manual || T, s = zone ? zone.s : 1;
    const k = drag && drag.moved ? 160 : RM ? 60 : 24, c = 2 * Math.sqrt(k) * .82;
    // the spring in small steps, so a long gap between frames can't throw SI off
    for (let r = dt; r > 0; r -= .02) { const h = Math.min(r, .02); P.vx += ((goal.x - P.x) * k - P.vx * c) * h; P.vy += ((goal.y - P.y) * k - P.vy * c) * h; P.x += P.vx * h; P.y += P.vy * h }
    P.s += (s - P.s) * damp(5, dt);
    const tr = `translate(${(P.x - BOX / 2).toFixed(1)}px,${(P.y - BOX / 2).toFixed(1)}px) scale(${P.s.toFixed(3)})`;
    if (tr !== tf) el.style.transform = tf = tr;
    if (cur) { const dx = cur.x - P.x, dy = cur.y - P.y, d = Math.hypot(dx, dy) || 1, f = Math.min(1, d / (160 * Math.max(P.s, .4))); C.look(dx / d * f, -dy / d * f * .9) }
    C.vel(P.vx, P.vy); C.update(dt); C.render();
    if (sayT && now > sayT) { say.classList.remove('on'); sayT = 0 }
    if (say.classList.contains('on')) { const r = 52 * P.s, w = say.offsetWidth, h = say.offsetHeight, left = P.x + r + w + 12 > innerWidth; say.style.left = clamp(left ? P.x - r - w - 6 : P.x + r + 6, 8, innerWidth - w - 8) + 'px'; say.style.top = clamp(P.y - r - h * .6, 8, innerHeight - h - 8) + 'px' }
    return drag ? 0 : busy ? 16 : PACE.rest();
  }
  PACE.add(frame);
  const SIM = {
    poke() { C.poke(); if (!hidden) PACE.add(frame) },
    say(text, ms = 4500) { say.textContent = text; say.classList.add('on'); sayT = performance.now() + ms; if (!hidden) PACE.add(frame) },
    hide(h) { hidden = !!h; el.hidden = hidden; if (hidden) say.classList.remove('on'); else PACE.add(frame) },
    cursor(x, y) { cur = { x, y } },
    rezone, get hidden() { return hidden },
  };
  window.SIM = SIM; rezone();
  dispatchEvent(new Event('sim:ready'));
}

/* on the desktop: buddy.html, a small window that stays where you put it. Press and drag to move it (the app moves the
   window); a press that doesn't move is a click, which opens SI's popup in the middle of the screen. */
function desk() {
  const cv = document.querySelector('canvas'), px = Math.min(innerWidth, innerHeight);
  let C; try { C = character(cv, px) } catch { C = flat(document.body, px) }
  const B = window.buddy; let last = performance.now(), shown = true, held = false;
  const look = (dx, dy) => { const dd = Math.hypot(dx, dy) || 1, f = Math.min(1, dd / 140); C.look(dx / dd * f, -dy / dd * f * .9) };
  B.onFrame(d => { look(d.x - px / 2, d.y - px / 2); if (d.moved) C.moved() });
  B.onVis(v => { shown = !!v; document.body.style.visibility = shown ? '' : 'hidden' });
  const inBall = e => Math.hypot(e.clientX - px / 2, e.clientY - px / 2) < px * .3;
  addEventListener('pointerdown', e => { if (e.button !== 0 || !inBall(e)) return; held = true; document.body.setPointerCapture?.(e.pointerId); C.poke(); B.down() });
  addEventListener('pointerup', e => { if (e.button !== 0 || !held) return; held = false; B.up() });
  addEventListener('pointercancel', () => { if (held) { held = false; B.up() } });
  addEventListener('contextmenu', e => { e.preventDefault(); B.menu() });
  // on SI's one clock (pace.js): smoother while the cursor moves and SI follows it with its eyes, calmer when it's still
  PACE.focusless = true;
  B.onFrame(d => { if (d.moved) PACE.poke(2000) });
  PACE.add(function frame(now) { if (!shown) { last = now; return 250 } const dt = clamp((now - last) / 1000, 0, .1); last = now; C.update(dt); C.render(); return PACE.rest() });
}

/* in SI's popup on the desktop: SI above the box, looking at your cursor */
const MODE = document.documentElement.dataset.mode;
if (MODE === 'desk') desk(); else mount();
