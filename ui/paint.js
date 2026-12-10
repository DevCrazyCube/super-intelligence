/* The paint in SI's box on Home: marbled colour, SI's rainbow, that you can drag through with the cursor like thick
   wet paint. A slow current carries the colour all the time, so the paint keeps flowing by itself. The cursor adds
   a small fluid simulation in WebGL2 on top: it pushes the velocity field, swirls are kept alive, pressure keeps it
   flowing like a liquid, and the colour is carried along. The colour slowly settles back into the marble so the box
   never washes out. One canvas, kept across page changes and moved into whichever box is on screen:
   SI's on Home, or the reply box in a session's chat. It draws on SI's one clock (pace.js), with everything else that
   moves by itself.
   Without WebGL2 the box keeps its CSS rainbow; with reduced motion the marble is still and the cursor leaves it alone. */
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const cv = document.createElement('canvas'); cv.className = 'paint'; cv.setAttribute('aria-hidden', 'true');
const gl = cv.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
const ok = gl && gl.getExtension('EXT_color_buffer_float');
if (ok) start();

function start() {
  document.documentElement.classList.add('has-paint');
  const VS = `#version 300 es
in vec2 p; out vec2 uv; void main(){ uv = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }`;
  const HEAD = `#version 300 es
precision highp float; precision highp sampler2D; in vec2 uv; out vec4 o;
`;
  // SI's colours, pink to light blue, and the marble they're swirled into
  const MARBLE = `
uniform float t, asp; uniform vec2 seed;
vec3 pal(float x) {
  vec3 a = vec3(.957, .447, .714), b = vec3(.753, .518, .988), c = vec3(.545, .486, .965), d = vec3(.376, .647, .980), e = vec3(.490, .827, .988);
  x = clamp(x, 0., 1.);
  return x < .25 ? mix(a, b, x * 4.) : x < .5 ? mix(b, c, x * 4. - 1.) : x < .75 ? mix(c, d, x * 4. - 2.) : mix(d, e, x * 4. - 3.);
}
float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p), u = f * f * (3. - 2. * f);
  return mix(mix(h(i), h(i + vec2(1, 0)), u.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), u.x), u.y); }
float fbm(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * n(p); p = p * 2.03 + vec2(1.7, 9.2); a *= .5; } return s; }
vec3 marble(vec2 uv) {
  // long, stretched swirls like poured paint: wide along the box, folded by two rounds of warping
  vec2 p = uv * vec2(asp * .5, 1.) * .9 + seed;
  vec2 q = vec2(fbm(p + .025 * t), fbm(p + vec2(5.2, 1.3) - .02 * t));
  vec2 r = vec2(fbm(p + 4. * q + vec2(1.7, 9.2) + .03 * t), fbm(p + 4. * q + vec2(8.3, 2.8)));
  float f = fbm(p + 4. * r);
  vec3 col = pal(smoothstep(.25, .75, f + .3 * (q.y - .5)));
  // pale veins where the folds meet, and a darker seam beside them, as in marbled paper
  float k = r.x - .5, vein = 1. - smoothstep(0., .03, abs(k)), seam = 1. - smoothstep(.02, .07, abs(k - .05));
  col = mix(col, col * .72, .35 * seam);
  return mix(col, vec3(1., .95, 1.), .5 * vein);
}
`;
  const FS = {
    // add the cursor's push, a soft round dab of force
    splat: `uniform sampler2D V; uniform vec2 pt, f, px; uniform float r;
void main() { vec2 d = (uv - pt) * px; o = vec4(texture(V, uv).xy + f * exp(-dot(d, d) / (r * r)), 0., 1.); }`,
    // carry a field along the velocity (semi-Lagrangian), losing a little each step
    advect: `uniform sampler2D V, S; uniform vec2 vt; uniform float dt, keep;
void main() { o = keep * texture(S, uv - dt * texture(V, uv).xy * vt); }`,
    // the colour is carried by the fluid and by the current, and drifts back toward the marble. The current is the
    // curl of a slowly changing noise: smooth, and it swirls without piling the paint up anywhere
    dye: `uniform sampler2D V, S; uniform vec2 vt, px; uniform float dt, back, amb;` + MARBLE + `
float psi(vec2 p) { return n(p + vec2(.11, -.07) * t) + .5 * n(p * 2.1 + vec2(-.06, .09) * t + 3.7); }
vec2 cur(vec2 uv) { vec2 p = uv * vec2(asp, 1.) * 1.3 + seed; float e = .05;
  return vec2(psi(p + vec2(0, e)) - psi(p - vec2(0, e)), psi(p - vec2(e, 0)) - psi(p + vec2(e, 0))) / (2. * e); }
void main() { vec2 d = dt * (texture(V, uv).xy * vt + amb * cur(uv) / px);
  vec3 a = texture(S, uv - d).rgb; o = vec4(mix(a, marble(uv), back), 1.); }`,
    base: MARBLE + `void main() { o = vec4(marble(uv), 1.); }`,
    curl: `uniform sampler2D V; uniform vec2 vt;
void main() { float L = texture(V, uv - vec2(vt.x, 0)).y, R = texture(V, uv + vec2(vt.x, 0)).y, B = texture(V, uv - vec2(0, vt.y)).x, T = texture(V, uv + vec2(0, vt.y)).x;
  o = vec4(.5 * (R - L - T + B), 0., 0., 1.); }`,
    // keeps the swirls from smoothing out, which is what makes it read as slime rather than smoke
    vort: `uniform sampler2D V, C; uniform vec2 vt; uniform float dt, k;
void main() { float L = texture(C, uv - vec2(vt.x, 0)).x, R = texture(C, uv + vec2(vt.x, 0)).x, B = texture(C, uv - vec2(0, vt.y)).x, T = texture(C, uv + vec2(0, vt.y)).x, c = texture(C, uv).x;
  vec2 f = .5 * vec2(abs(T) - abs(B), abs(R) - abs(L)); f /= length(f) + 1e-4; f *= k * c; f.y = -f.y;
  o = vec4(texture(V, uv).xy + f * dt, 0., 1.); }`,
    div: `uniform sampler2D V; uniform vec2 vt;
void main() { vec2 c = texture(V, uv).xy; float L = texture(V, uv - vec2(vt.x, 0)).x, R = texture(V, uv + vec2(vt.x, 0)).x, B = texture(V, uv - vec2(0, vt.y)).y, T = texture(V, uv + vec2(0, vt.y)).y;
  if (uv.x - vt.x < 0.) L = -c.x; if (uv.x + vt.x > 1.) R = -c.x; if (uv.y - vt.y < 0.) B = -c.y; if (uv.y + vt.y > 1.) T = -c.y;
  o = vec4(.5 * (R - L + T - B), 0., 0., 1.); }`,
    press: `uniform sampler2D P, D; uniform vec2 vt;
void main() { float L = texture(P, uv - vec2(vt.x, 0)).x, R = texture(P, uv + vec2(vt.x, 0)).x, B = texture(P, uv - vec2(0, vt.y)).x, T = texture(P, uv + vec2(0, vt.y)).x;
  o = vec4((L + R + B + T - texture(D, uv).x) * .25, 0., 0., 1.); }`,
    grad: `uniform sampler2D P, V; uniform vec2 vt;
void main() { float L = texture(P, uv - vec2(vt.x, 0)).x, R = texture(P, uv + vec2(vt.x, 0)).x, B = texture(P, uv - vec2(0, vt.y)).x, T = texture(P, uv + vec2(0, vt.y)).x;
  o = vec4(texture(V, uv).xy - .5 * vec2(R - L, T - B), 0., 1.); }`,
    // the paint on screen, with a faint wet sheen where it folds
    show: `uniform sampler2D S; uniform vec2 st;
float l(vec2 o) { return dot(texture(S, uv + o).rgb, vec3(.3, .59, .11)); }
void main() { vec3 c = texture(S, uv).rgb; vec2 g = vec2(l(vec2(st.x, 0)) - l(-vec2(st.x, 0)), l(vec2(0, st.y)) - l(-vec2(0, st.y)));
  float s = pow(max(dot(normalize(vec3(-g * 5., 1.)), normalize(vec3(-.35, .55, 1.))), 0.), 28.);
  o = vec4(c + .22 * s, 1.); }`,
  };
  function compile(src) {
    const sh = (type, s) => { const x = gl.createShader(type); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x };
    const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, HEAD + src));
    gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name) }
    return { p, u };
  }
  let PG;
  try { PG = Object.fromEntries(Object.entries(FS).map(([k, s]) => [k, compile(s)])) }
  catch (e) { document.documentElement.classList.remove('has-paint'); console.warn('SI paint:', e.message); return }
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  function target(w, h, fmt) {
    const [ifmt, f, ty] = fmt === 1 ? [gl.R16F, gl.RED, gl.HALF_FLOAT] : fmt === 2 ? [gl.RG16F, gl.RG, gl.HALF_FLOAT] : [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT];
    const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, w, h, 0, f, ty, null);
    const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    return { tex, fb, w, h, free() { gl.deleteTexture(tex); gl.deleteFramebuffer(fb) } };
  }
  const pair = (w, h, fmt) => { let a = target(w, h, fmt), b = target(w, h, fmt); return { get r() { return a }, get w() { return b }, swap() { [a, b] = [b, a] }, free() { a.free(); b.free() } } };
  function run(prog, out, uni = {}) {
    const P = PG[prog]; gl.useProgram(P.p); let unit = 0;
    for (const [k, v] of Object.entries(uni)) {
      const loc = P.u[k]; if (loc == null) continue;
      if (v && v.tex) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v.tex); gl.uniform1i(loc, unit++) }
      else if (Array.isArray(v)) gl['uniform' + v.length + 'f'](loc, ...v); else gl.uniform1f(loc, v);
    }
    if (out) { gl.bindFramebuffer(gl.FRAMEBUFFER, out.fb); gl.viewport(0, 0, out.w, out.h) } else { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cv.width, cv.height) }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  const seed = [Math.random() * 40, Math.random() * 40], AMB = 22;  // how fast the current carries the paint, about px a second
  let W = 0, H = 0, quiet = 0, vel, dye, prs, dv, crl, cell = 6, t = Math.random() * 100, last = 0, splats = [], prev = null, still = true;
  function size() {
    const r = cv.getBoundingClientRect(), w = Math.round(r.width), h = Math.round(r.height);
    if (!w || !h || (w === W && h === H)) return false;
    W = w; H = h; const k = Math.min(devicePixelRatio || 1, 2) * .75;
    cv.width = Math.max(8, Math.round(w * k)); cv.height = Math.max(8, Math.round(h * k));
    for (const x of [vel, dye, prs, dv, crl]) if (x) x.free();
    const gw = Math.max(8, Math.round(w / cell)), gh = Math.max(4, Math.round(h / cell));
    vel = pair(gw, gh, 2); prs = pair(gw, gh, 1); dv = target(gw, gh, 1); crl = target(gw, gh, 1); dye = pair(cv.width, cv.height, 4);
    run('base', dye.r, { t, asp: w / h, seed }); still = true;
    return true;
  }
  // the cursor, in the canvas's own pixels; only moves over the box (and a little around it) push the paint
  addEventListener('pointermove', e => {
    if (RM || !cv.isConnected) { prev = null; return }
    const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, m = 12;
    if (x < -m || y < -m || x > r.width + m || y > r.height + m) { prev = null; return }
    if (prev) { splats.push([x, y, x - prev[0], y - prev[1]]); if (still) PACE.add(frame) }
    prev = [x, y];
  }, { passive: true });
  addEventListener('pointerleave', () => { prev = null });

  function step(dt) {
    const vt = [1 / vel.r.w, 1 / vel.r.h], asp = W / H;
    for (const [x, y, dx, dy] of splats.splice(0)) {
      // the push, in grid cells per second, follows the cursor's own speed
      run('splat', vel.w, { V: vel.r, pt: [x / W, 1 - y / H], f: [dx / cell * 9, -dy / cell * 9], px: [W, H], r: 26 }); vel.swap(); still = false; quiet = 0;
    }
    if (still) return false;
    run('curl', crl, { V: vel.r, vt });
    run('vort', vel.w, { V: vel.r, C: crl, vt, dt, k: 22 }); vel.swap();
    run('div', dv, { V: vel.r, vt });
    for (let i = 0; i < 18; i++) { run('press', prs.w, { P: prs.r, D: dv, vt }); prs.swap() }
    run('grad', vel.w, { P: prs.r, V: vel.r, vt }); vel.swap();
    run('advect', vel.w, { V: vel.r, S: vel.r, vt, dt, keep: Math.exp(-dt * 1.4) }); vel.swap();
    run('dye', dye.w, { V: vel.r, S: dye.r, vt, px: [W, H], amb: AMB, dt, back: 1 - Math.exp(-dt * .3), t, asp, seed }); dye.swap();
    return true;
  }
  // drawn on SI's one clock (pace.js): at rest only the current moves the paint, which is smooth enough at the clock's
  // resting rate; once pushed, the fluid runs about 60 times a second until it settles. Without a box on the page it
  // only looks again now and then
  function frame(now) {
    const host = document.getElementById('mf') || document.querySelector('.pane.on .cbox') || document.querySelector('.cbox');
    if (!host) { prev = null; last = now; return 100 }
    if (cv.parentNode !== host) host.prepend(cv);
    const fresh = size();
    if (RM) { if (fresh) run('show', null, { S: dye.r, st: [1 / cv.width, 1 / cv.height] }); return 100 }
    const pushed = !still || splats.length;
    const dt = Math.min(pushed ? .033 : .1, (now - last) / 1000 || .016); last = now;
    t += dt;
    if (!step(dt)) run('dye', dye.w, { V: vel.r, S: dye.r, vt: [0, 0], px: [W, H], amb: AMB, dt, back: 1 - Math.exp(-dt * .3), t, asp: W / H, seed }), dye.swap();
    run('show', null, { S: dye.r, st: [1 / cv.width, 1 / cv.height] });
    settle(dt);
    return still ? PACE.rest() : 15;
  }
  // stop simulating a while after the last push, when the paint has stopped moving
  function settle(dt) { if (still) return; quiet += dt; if (quiet > 6) { still = true; quiet = 0; run('advect', vel.w, { V: vel.r, S: vel.r, vt: [0, 0], dt: 0, keep: 0 }); vel.swap() } }
  PACE.add(frame);
}
