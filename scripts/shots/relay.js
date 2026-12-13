#!/usr/bin/env node
/* A stand-in for the phone app's shell (phone/lib/shell.dart), for testing SI on a phone in a desktop browser. It does
   what the phone app does, with OpenSSH in place of dartssh2: serves the phone's page (phone/assets/ui), and relays the
   page's /rpc WebSocket to `si rpc` over SSH. Pairing reads the link the computer showed from a file instead of the
   camera. Everything it keeps (the phone's key, the computer it's paired with) is in STATE. Like the app, it asks the
   computer where pings come from and writes that down (relay> pings <server>/<topic>, or off), and stands in for
   Android: it says notifications aren't allowed until the page asks to allow them, and that a newer app is out (one
   after phone/pubspec.yaml's version), whose Update goes as far as Android's dialog to confirm (relay> update …).

     UI=phone/assets/ui STATE=<dir> PAIR_LINK=<file> PORT=<port> TOKEN=<secret> node scripts/shots/relay.js
   Test overrides: SSH_HOST and SSH_USER replace the host and user in the pairing link. */
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const { spawn, execFileSync } = require('child_process');
const UI = path.resolve(process.env.UI || 'phone/assets/ui'), STATE = path.resolve(process.env.STATE || '.phone');
const PORT = +process.env.PORT || 8790, TOKEN = process.env.TOKEN || crypto.randomBytes(16).toString('hex');
const PAIRF = path.join(STATE, 'pair.json'), KEY = path.join(STATE, 'id_ed25519'), KH = path.join(STATE, 'known_hosts');
fs.mkdirSync(STATE, { recursive: true, mode: 0o700 });
const log = (...a) => console.log('relay>', ...a);
let allowed = false;
// the app's own update, as Android would tell it (Updater.kt): a made-up newer version, never downloaded
const appV = (fs.readFileSync(path.join(__dirname, '..', '..', 'phone', 'pubspec.yaml'), 'utf8').match(/^version: (\d+)\.(\d+)\.(\d+)/m) || [0, 0, 1, 0]).slice(1).map(Number);
let update = { current: appV.join('.'), state: 'idle', checked: Date.now(), newer: true, latest: [appV[0], appV[1], appV[2] + 1].join('.'), error: null, progress: null };
const pages = new Set();
const updated = o => { update = { ...update, ...o }; for (const p of pages) p({ $: 'update', a: update }) };

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png', '.json': 'application/json' };
const srv = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x'); let p = decodeURIComponent(u.pathname); if (p === '/') p = '/index.html';
  const f = path.join(UI, path.normalize(p).replace(/^(\.\.[/\\])+/, ''));
  if (!f.startsWith(UI + path.sep)) { res.writeHead(403); return res.end() }
  fs.readFile(f, (e, b) => { if (e) { res.writeHead(404); return res.end() } res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); res.end(b) });
});

// the smallest WebSocket server that does: text frames, ping, close
function ws(req, sock) {
  const k = req.headers['sec-websocket-key'];
  sock.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${crypto.createHash('sha1').update(k + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')}\r\n\r\n`);
  let buf = Buffer.alloc(0), parts = [];
  const c = { onmsg: () => { }, onclose: () => { }, open: true };
  const frame = (op, data) => { const n = data.length, h = n < 126 ? Buffer.from([0x80 | op, n]) : n < 65536 ? Buffer.from([0x80 | op, 126, n >> 8, n & 255]) : Buffer.concat([Buffer.from([0x80 | op, 127]), (() => { const b = Buffer.alloc(8); b.writeBigUInt64BE(BigInt(n)); return b })()]); if (c.open) sock.write(Buffer.concat([h, data])) };
  c.send = t => frame(1, Buffer.from(t));
  c.close = () => { if (!c.open) return; frame(8, Buffer.alloc(0)); c.open = false; sock.end(); c.onclose() };
  sock.on('data', d => {
    buf = Buffer.concat([buf, d]);
    for (;;) {
      if (buf.length < 2) return;
      const fin = buf[0] & 0x80, op = buf[0] & 15; let n = buf[1] & 127, o = 2;
      if (n === 126) { if (buf.length < 4) return; n = buf.readUInt16BE(2); o = 4 } else if (n === 127) { if (buf.length < 10) return; n = Number(buf.readBigUInt64BE(2)); o = 10 }
      const masked = buf[1] & 0x80; if (buf.length < o + (masked ? 4 : 0) + n) return;
      const m = masked ? buf.subarray(o, o + 4) : null; o += masked ? 4 : 0;
      const p = Buffer.from(buf.subarray(o, o + n)); if (m) for (let i = 0; i < p.length; i++) p[i] ^= m[i & 3];
      buf = buf.subarray(o + n);
      if (op === 8) { c.close(); return }
      if (op === 9) { frame(10, p); continue }
      if (op === 1 || op === 0) { parts.push(p); if (fin) { const t = Buffer.concat(parts).toString('utf8'); parts = []; c.onmsg(t) } }
    }
  });
  sock.on('close', () => { if (c.open) { c.open = false; c.onclose() } }); sock.on('error', () => { });
  return c;
}

const paired = () => { try { return JSON.parse(fs.readFileSync(PAIRF, 'utf8')) } catch { return null } };
const sshArgs = p => ['-F', '/dev/null', '-p', String(p.port), '-i', KEY, '-o', 'IdentitiesOnly=yes', '-o', `UserKnownHostsFile=${KH}`, '-o', 'StrictHostKeyChecking=yes', '-o', 'BatchMode=yes', '-o', 'ServerAliveInterval=10', '-o', 'ConnectTimeout=5', `${p.user}@${p.addr}`];

// pairing as the phone does it: check the computer's host key against the one in the code, make a key, send it
async function pair(linkText, page) {
  const u = new URL(linkText.trim()); if (u.protocol !== 'si:' || u.host !== 'pair') throw new Error("That isn't an SI pairing link.");
  const q = Object.fromEntries(u.searchParams), host = q.h, addr = process.env.SSH_HOST || host, port = +q.p || 22, user = process.env.SSH_USER || q.u;
  page({ $: 'state', a: { s: 'pairing', host } });
  const scan = execFileSync('ssh-keyscan', ['-p', String(port), '-t', 'ed25519', addr], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim().split('\n').find(l => / ssh-ed25519 /.test(l));
  if (!scan) throw new Error(`${host} doesn't answer on SSH.`);
  const blob = scan.split(/\s+/)[2], fp = 'SHA256:' + crypto.createHash('sha256').update(Buffer.from(blob, 'base64')).digest('base64').replace(/=+$/, '');
  if (fp !== q.k) throw new Error(`${host}'s SSH key isn't the one in the code. Pair again on the computer.`);
  fs.writeFileSync(KH, (port === 22 ? addr : `[${addr}]:${port}`) + ' ssh-ed25519 ' + blob + '\n');
  try { fs.unlinkSync(KEY) } catch { } try { fs.unlinkSync(KEY + '.pub') } catch { }
  execFileSync('ssh-keygen', ['-q', '-t', 'ed25519', '-N', '', '-C', 'si-phone', '-f', KEY]);
  const pub = fs.readFileSync(KEY + '.pub', 'utf8').trim();
  const r = await fetch(`http://${q.a}/pair`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: q.c, key: pub, name: 'Test phone' }) });
  const o = await r.json().catch(() => ({}));
  if (!r.ok || !o.ok) throw new Error(o.error || `Pairing failed (${r.status}).`);
  fs.writeFileSync(PAIRF, JSON.stringify({ host, addr, port, user, fp }));
  log('paired with', host);
}

srv.on('upgrade', (req, sock) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname !== '/rpc' || u.searchParams.get('t') !== TOKEN || req.headers.origin !== `http://127.0.0.1:${PORT}`) { sock.end('HTTP/1.1 403 Forbidden\r\n\r\n'); return }
  const c = ws(req, sock); let ch = null, up = false, retry = null, bye = false;
  // the app's side of pings: Android hasn't allowed notifications, until Allow
  const pingState = () => page({ $: 'pings', a: { allowed: allowed ? 'yes' : 'no' } });
  // phone:topic's answer, asked under an id the page never uses, and the computer saying pings were turned on or off
  const pings = l => {
    const mine = l.startsWith('{"i":"si-pings"'); if (!mine && !l.startsWith('{"e":"phone:topic"')) return false;
    try { const o = JSON.parse(l), r = mine ? o.r : o.a[0]; log('pings', r && r.pings && r.topic ? `${r.server}/${r.topic}` : 'off') } catch { }
    return mine;
  };
  // si rpc's first line: SI's hello, or that SI isn't running
  const isDown = l => { try { return JSON.parse(l).e === 'down' } catch { return false } };
  const page = o => { if (o.$ === 'state') console.log('relay> state', o.a.s); c.send(JSON.stringify(o)) };
  pages.add(page); page({ $: 'update', a: update });
  const stop = () => { clearTimeout(retry); if (ch) { const x = ch; ch = null; x.kill() } };
  function link() {
    stop(); const p = paired(); if (!p) return page({ $: 'state', a: { s: 'unpaired' } });
    page({ $: 'state', a: { s: 'connecting', host: p.host } });
    const x = ch = spawn('ssh', [...sshArgs(p), 'si', 'rpc'], { stdio: ['pipe', 'pipe', 'pipe'] }); let out = '', err = '', first = true, down = false;
    x.stdout.setEncoding('utf8'); x.stderr.setEncoding('utf8');
    x.stdout.on('data', d => {
      out += d; let i;
      while ((i = out.indexOf('\n')) >= 0) {
        const l = out.slice(0, i); out = out.slice(i + 1);
        if (first) {
          first = false; if (isDown(l)) { down = true; page({ $: 'state', a: { s: 'down', host: p.host } }); continue }
          up = true; page({ $: 'state', a: { s: 'up', host: p.host } }); c.send(l); pingState();
          x.stdin.write('{"i":"si-pings","c":"phone:topic","a":[]}\n'); continue;
        }
        if (!pings(l)) c.send(l);
      }
    });
    x.stderr.on('data', d => { err += d });
    x.on('exit', code => {
      if (ch !== x || bye) return; ch = null;
      // SI isn't open: wait for Open SI or Try again
      if (down) return;
      if (first) { if (code !== 3) page({ $: 'state', a: { s: 'off', host: p.host, why: /Permission denied/.test(err) ? "The computer doesn't know this phone any more. Pair again." : '' } }); return }
      page({ $: 'state', a: { s: 'connecting', host: p.host } }); up = false; retry = setTimeout(link, 2000);
    });
  }
  c.onmsg = t => {
    let m; try { m = JSON.parse(t) } catch { return }
    if (m.$) {
      const p = paired();
      if (m.$ === 'scan' || m.$ === 'paste') pair(fs.readFileSync(process.env.PAIR_LINK, 'utf8'), page).then(link, e => page({ $: 'state', a: { s: 'error', why: e.message } }));
      else if (m.$ === 'retry') link();
      else if (m.$ === 'forget') { stop(); try { fs.unlinkSync(PAIRF) } catch { } page({ $: 'state', a: { s: 'unpaired' } }) }
      else if (m.$ === 'launch' && p) {
        page({ $: 'state', a: { s: 'launching', host: p.host } });
        const x = spawn('ssh', [...sshArgs(p), 'si', 'launch']); let o = ''; x.stdout.on('data', d => o += d);
        x.on('exit', () => { let r = {}; try { r = JSON.parse(o) } catch { } if (r.running) link(); else page({ $: 'state', a: { s: 'error', host: p.host, why: r.error || "SI didn't open." } }) });
      } else if (m.$ === 'open') log('open', m.a && m.a.url);
      else if (m.$ === 'allow') { log('allow'); allowed = true; pingState() }
      else if (m.$ === 'update' && m.a && ['check', 'install', 'open'].includes(m.a.do)) {
        log('update', m.a.do);
        if (m.a.do === 'check') updated({ checked: Date.now() });
        // as Android goes: the download, then its dialog to confirm, where this stops
        if (m.a.do === 'install' && update.state === 'idle') { updated({ state: 'downloading', progress: 0.4 }); setTimeout(() => updated({ state: 'installing', progress: null, confirm: true }), 600) }
      }
      return;
    }
    if (ch && up) ch.stdin.write(t + '\n');
  };
  c.onclose = () => { bye = true; pages.delete(page); stop() };
  link();
});
srv.listen(PORT, '127.0.0.1', () => log(`http://127.0.0.1:${PORT}/index.html?t=${TOKEN}`));
process.on('SIGTERM', () => process.exit(0));
