// SI on your phone, this computer's side: pairing a phone with a code it scans, pings to it when something needs
// you, and keeping the computer awake while agents work so the phone can still reach it.
//
// Pairing: SI listens for a few minutes on this computer's Tailscale address only. The code it shows holds that
// address, the SSH host, user and host key, and a one-time secret. The phone sends its new public key with the
// secret; only then does SI add the key to ~/.ssh/authorized_keys, limited to SI's own commands, and stop listening.
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const os = require('os');
const http = require('http');
const crypto = require('crypto');
const { spawn } = require('child_process');

const PAIR_MS = 5 * 60 * 1000, TRIES = 5;
const KEY = /^(ssh-ed25519|ecdsa-sha2-nistp256|ecdsa-sha2-nistp384|ecdsa-sha2-nistp521|ssh-rsa) [A-Za-z0-9+/]+={0,3}$/;
const TAG = 'si-phone:';

module.exports = function phones({ HOME, STATE, run, win, sictl, idle = () => 'unknown' }) {
  const CONF = path.join(STATE, 'phone.json'), SSH = path.join(HOME, '.ssh'), AK = path.join(SSH, 'authorized_keys');
  const NTFY = (process.env.SI_NTFY || 'https://ntfy.sh').replace(/\/+$/, '');
  let conf = { pings: false, topic: null, awake: false };
  try { conf = { ...conf, ...JSON.parse(fs.readFileSync(CONF, 'utf8')) } } catch { }
  const save = () => fsp.mkdir(STATE, { recursive: true }).then(() => fsp.writeFile(CONF, JSON.stringify(conf, null, 2), { mode: 0o600 })).catch(() => { });
  const tell = (ev, ...a) => { const w = win(); if (w && !w.isDestroyed()) w.webContents.send(ev, ...a) };

  // the phones that can reach SI: the keys SI added, known by the comment it gave them
  async function list() {
    let txt = ''; try { txt = await fsp.readFile(AK, 'utf8') } catch { return [] }
    return txt.split('\n').map(l => { const i = l.indexOf(TAG); if (i < 0) return null; const [id, t, ...n] = l.slice(i + TAG.length).split(':'); return { id, added: +t || 0, name: n.join(':') || 'Phone' } }).filter(Boolean);
  }
  async function remove(id) {
    if (!/^[a-f0-9]{8}$/.test(id || '')) return { error: 'Bad phone' };
    try {
      const txt = await fsp.readFile(AK, 'utf8'), keep = txt.split('\n').filter(l => !l.includes(TAG + id + ':'));
      await fsp.writeFile(AK, keep.join('\n'), { mode: 0o600 }); return { ok: true, phones: await list() };
    } catch (e) { return { error: e.message } }
  }

  // where the phone finds this computer: its Tailscale name and address, and the SSH server's key
  async function where() {
    let addr = process.env.SI_PAIR_ADDR || '', host = process.env.SI_PAIR_HOST || '';
    if (!addr || !host) {
      const t = await run('tailscale', ['status', '--json'], { timeout: 5000 });
      let j = null; try { j = JSON.parse(t.out) } catch { }
      if (!j || !j.Self) return { error: "Tailscale isn't running on this computer. The phone reaches SI through it." };
      if (j.BackendState && j.BackendState !== 'Running') return { error: "Tailscale isn't connected on this computer. Connect it, then try again." };
      addr = addr || (j.Self.TailscaleIPs || []).find(x => /^\d+\.\d+\.\d+\.\d+$/.test(x)) || '';
      host = host || String(j.Self.DNSName || '').replace(/\.$/, '') || j.Self.HostName || '';
      if (!addr || !host) return { error: "Tailscale hasn't given this computer an address yet." };
    }
    const keyFile = process.env.SI_SSH_HOSTKEY || '/etc/ssh/ssh_host_ed25519_key.pub';
    let hk; try { hk = (await fsp.readFile(keyFile, 'utf8')).trim().split(/\s+/) } catch { return { error: "This computer has no SSH host key yet. Start the SSH server once (sudo systemctl enable --now sshd), then try again." } }
    const fp = 'SHA256:' + crypto.createHash('sha256').update(Buffer.from(hk[1] || '', 'base64')).digest('base64').replace(/=+$/, '');
    return { addr, host, port: +(process.env.SI_SSH_PORT || 22), user: process.env.USER || os.userInfo().username, fp, kt: hk[0] };
  }

  let pair = null;
  function stop() { if (!pair) return; clearTimeout(pair.timer); try { pair.srv.close() } catch { } pair = null }
  async function start() {
    stop();
    const w = await where(); if (w.error) return w;
    const code = crypto.randomBytes(16).toString('base64url');
    const srv = http.createServer((req, res) => {
      const done = (n, o) => { res.writeHead(n, { 'content-type': 'application/json', connection: 'close' }); res.end(JSON.stringify(o)) };
      if (req.method !== 'POST' || req.url !== '/pair') return done(404, { error: 'Not here' });
      let body = ''; req.setEncoding('utf8');
      req.on('data', d => { body += d; if (body.length > 8192) { req.destroy() } });
      req.on('end', async () => {
        if (!pair || pair.srv !== srv) return done(410, { error: 'This code has expired.' });
        let o; try { o = JSON.parse(body) } catch { return done(400, { error: 'Bad request' }) }
        const a = Buffer.from(String(o.code || '')), b = Buffer.from(code);
        if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
          if (++pair.tries >= TRIES) { stop(); tell('phone:paired', { error: 'Too many wrong codes. Pair again.' }) }
          return done(403, { error: "That code isn't right." });
        }
        const key = String(o.key || '').trim().split(/\s+/).slice(0, 2).join(' ');
        if (!KEY.test(key)) return done(400, { error: "That isn't a public key SI can use." });
        const name = String(o.name || 'Phone').replace(/[^\w .()-]/g, '').trim().slice(0, 40) || 'Phone';
        const id = crypto.randomBytes(4).toString('hex');
        stop();
        try {
          await fsp.mkdir(SSH, { recursive: true, mode: 0o700 });
          let had = ''; try { had = await fsp.readFile(AK, 'utf8') } catch { }
          // only SI's own commands, no port forwarding, no agent, no X11: the phone's key opens SI and nothing else
          const line = `restrict,command="python3 -I ${sictl} ssh" ${key} ${TAG}${id}:${Date.now()}:${name}`;
          await fsp.writeFile(AK, (had && !had.endsWith('\n') ? had + '\n' : had) + line + '\n', { mode: 0o600 });
          await fsp.chmod(AK, 0o600);
        } catch (e) { tell('phone:paired', { error: e.message }); return done(500, { error: "SI couldn't add the phone's key." }) }
        done(200, { ok: true, host: w.host, port: w.port, user: w.user, fp: w.fp, id });
        tell('phone:paired', { name, phones: await list() });
      });
    });
    const ok = await new Promise(r => { srv.once('error', e => r(e)); srv.listen(0, w.addr, () => r(null)) });
    if (ok) return { error: `SI couldn't listen on ${w.addr}: ${ok.message}` };
    const port = srv.address().port;
    pair = { srv, tries: 0, timer: setTimeout(() => { stop(); tell('phone:paired', { expired: true }) }, PAIR_MS) };
    const q = new URLSearchParams({ h: w.host, u: w.user, p: String(w.port), k: w.fp, a: `${w.addr}:${port}`, c: code });
    const link = 'si://pair?' + q;
    const svg = await run('qrencode', ['-t', 'SVG', '-m', '0', '-l', 'M', '--rle', '-o', '-', link], { timeout: 5000 });
    return { link, qr: svg.code ? null : 'data:image/svg+xml;base64,' + Buffer.from(svg.out).toString('base64'), host: w.host, user: w.user, port: w.port, until: Date.now() + PAIR_MS };
  }

  // pings: one generic line, so the phone's lock screen and ntfy.sh never see what an agent is doing. Not while you're
  // at SI's window: it's in front and the computer isn't idle or locked (you may have walked away with it in front)
  const last = new Map();
  const away = () => { try { return /^(idle|locked)$/.test(idle()) } catch { return false } };
  async function ping(id, force) {
    if (!conf.pings || !conf.topic) return { error: 'Pings are off.' };
    const w = win(); if (!force && w && !w.isDestroyed() && w.isFocused() && !away()) return { ok: false };
    const k = String(id || ''), t = last.get(k) || 0; if (!force && Date.now() - t < 60000) return { ok: false }; last.set(k, Date.now());
    const safe = /^[\w-]{1,64}$/.test(k) ? k : 'main';
    try {
      const r = await fetch(`${NTFY}/${conf.topic}`, { method: 'POST', body: force ? 'This is how SI lets you know.' : 'Something needs you in SI.', headers: { Title: 'SI', 'X-Click': `si://session/${safe}`, 'X-Tags': 'si' }, signal: AbortSignal.timeout(8000) });
      return r.ok ? { ok: true } : { error: `ntfy answered ${r.status}.` };
    } catch (e) { return { error: "SI couldn't reach ntfy.sh." } }
  }

  // awake: hold off sleep, and the lid switch, while an agent is working and the computer is on power. The lock lasts as
  // long as `cat` reads SI's end of a pipe, so it also ends when SI does, however SI ends
  let inhib = null;
  function onPower() {
    const d = process.env.SI_POWER_DIR || '/sys/class/power_supply';
    let mains = 0, on = 0;
    try { for (const n of fs.readdirSync(d)) { let t = ''; try { t = fs.readFileSync(path.join(d, n, 'type'), 'utf8').trim() } catch { continue } if (t !== 'Mains') continue; mains++; try { if (fs.readFileSync(path.join(d, n, 'online'), 'utf8').trim() === '1') on++ } catch { } } } catch { }
    return !mains || on > 0;
  }
  function hold(on) {
    if (on && !inhib) {
      try {
        const p = inhib = spawn('systemd-inhibit', ['--what=sleep:idle:handle-lid-switch', '--who=SI', '--why=Agents are working', '--mode=block', 'cat'], { stdio: ['pipe', 'ignore', 'ignore'] });
        p.on('exit', () => { if (inhib === p) inhib = null }); p.on('error', () => { if (inhib === p) inhib = null }); p.stdin.on('error', () => { });
      } catch { inhib = null }
    } else if (!on && inhib) { try { inhib.stdin.end() } catch { } inhib = null }
  }
  function work(busy) { hold(!!conf.awake && !!busy && onPower()) }

  function state() { return list().then(phones => ({ pings: !!conf.pings, topic: conf.pings ? conf.topic : null, awake: !!conf.awake, awake_now: !!inhib, phones, server: NTFY })) }
  async function set(o) {
    const had = conf.pings;
    if (o && typeof o.pings === 'boolean') { conf.pings = o.pings; if (o.pings && !conf.topic) conf.topic = 'si-' + crypto.randomBytes(15).toString('base64url').replace(/[^A-Za-z0-9]/g, 'x') }
    if (o && typeof o.awake === 'boolean') { conf.awake = o.awake; if (!o.awake) hold(false) }
    await save();
    // phones looking in hear it at once (remote.js passes the window's events on), and start or stop listening
    if (conf.pings !== had) tell('phone:topic', topic());
    return state();
  }
  // what a phone may know: where its pings come from, so the app can listen to them
  const topic = () => ({ pings: !!conf.pings, topic: conf.pings ? conf.topic : null, server: NTFY });

  return { list, remove, start, stop, ping, work, state, set, topic, quit: () => { stop(); hold(false) } };
};
