#!/usr/bin/env node
/* The phone's side of phone.sh: drives the phone's page in headless Chrome at a phone's size (390×844), through
   relay.js to the computer's SI in the test world, takes its pictures and checks that each step really happened on
   the computer (in its tmux sessions and its window).

     node scripts/shots/phone-tour.js <devtools port> <page url> <shots dir> <world dir> */
const fs = require('fs'), path = require('path');
const { execFileSync } = require('child_process');
const [PORT, URL_, OUT, W] = process.argv.slice(2);
const w = ms => new Promise(r => setTimeout(r, ms));
const R = [];
const check = (name, ok, more) => { R.push({ name, ok: !!ok, ...(more ? { more } : {}) }); console.log((ok ? 'ok   ' : 'FAIL ') + name + (more ? ' ' + JSON.stringify(more) : '')) };
const tmux = (...a) => execFileSync('tmux', a, { env: { HOME: W + '/home', PATH: '/usr/bin', TMUX_TMPDIR: W + '/tmux', LANG: 'en_US.UTF-8' }, encoding: 'utf8' });
const si = (...a) => { try { return execFileSync('python3', ['-I', path.join(__dirname, '../../app/sictl.py'), ...a], { env: { SI_CTL: W + '/ctl.sock', PATH: '/usr/bin', HOME: W + '/home' }, encoding: 'utf8' }) } catch (e) { return 'ERR ' + (e.stderr || e.message) } };

async function cdp(url) {
  const ws = new WebSocket(url); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j });
  let id = 0; const pend = new Map(), evs = [];
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) { const f = pend.get(m.id); pend.delete(m.id); f && f(m) } else evs.forEach(f => f(m)) };
  return { send: (method, params = {}) => new Promise((res, rej) => { const i = ++id; pend.set(i, m => m.error ? rej(new Error(method + ': ' + m.error.message)) : res(m.result)); ws.send(JSON.stringify({ id: i, method, params })) }), on: f => evs.push(f), close: () => ws.close() };
}

(async () => {
  const t = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
  const c = await cdp(t.webSocketDebuggerUrl);
  const logs = [];
  c.on(m => { if (m.method === 'Runtime.exceptionThrown') logs.push('exception ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text)); if (m.method === 'Runtime.consoleAPICalled' && /error|warning/.test(m.params.type)) logs.push(m.params.type + ' ' + m.params.args.map(a => a.value ?? a.description).join(' ')) });
  await c.send('Runtime.enable'); await c.send('Page.enable');
  await c.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 3, mobile: true });
  await c.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await c.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
  const ev = async (expr) => { const r = await c.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(expr.slice(0, 60) + ': ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text)); return r.result.value };
  const until = async (expr, ms = 15000) => { for (const t0 = Date.now(); Date.now() - t0 < ms; await w(150)) { try { if (await ev(expr)) return true } catch { } } return false };
  const shot = async name => { await ev(`document.querySelectorAll('.toast').forEach(e=>e.remove())`).catch(() => { }); await w(250); const r = await c.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(r.data, 'base64')); console.log('shot', name) };
  const touch = async (pts) => { for (const [type, x, y] of pts) { await c.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] }); await w(30) } };

  await c.send('Page.navigate', { url: URL_ });
  check('the page shows the pairing screen before it is paired', await until(`document.querySelector('#gate h1')?.textContent==='SI on your phone'`));
  await w(400); await shot('phone-0-pair');

  // pair: the computer's window wrote its pairing link for us (phone-desk.js); "scanning" hands it to the relay
  check('the computer showed a pairing code', await (async () => { for (let i = 0; i < 200; i++) { if (fs.existsSync(W + '/home/.pairlink')) return true; await w(200) } return false })());
  await ev(`document.querySelector('[data-g=scan]').click()`);
  check('paired, and SI opened on the phone', await until(`!!window.si && document.querySelector('#gate')?.hidden && document.querySelectorAll('#slist .nr').length>2`, 40000));
  const ak = fs.readFileSync(W + '/home/.ssh/authorized_keys', 'utf8');
  check('the key on the computer is limited to SI', /^restrict,command="python3 -I [^"]+sictl\.py ssh" ssh-ed25519 \S+ si-phone:[0-9a-f]{8}:\d+:Test phone$/m.test(ak));
  check('the window reached the phone through the computer', await ev(`APP.host`) === 'workstation', { host: await ev(`APP.host`) });
  await w(2500); await shot('phone-1-home');

  // sessions on a schedule and connectors, made on the computer's SI from the phone: the drawer lists them under Scheduled
  const au = await ev(`si.auto.save({title:'Check the open pull requests',agent:'claude',cwd:APP.home+'/orbit',prompt:'Check the open pull requests and tell me which need me',schedule:{at:'09:00',days:[1,2,3,4,5]},on:true})`);
  check('a session scheduled from the phone is saved on the computer', au && (!au.error || au.saved), au);
  check('the sidebar lists it under Scheduled', await until(`/Scheduled/.test(document.querySelector('#sched')?.textContent||'') && /open pull requests/.test(document.querySelector('#sched').textContent)`, 15000));
  const cl = await ev(`si.conn.list()`), cs = await ev(`si.conn.signIn('github','claude')`);
  check('connectors are listed from the computer', cl && !cl.error, Object.keys(cl || {}));
  check('signing a connector in is left to the computer', /only be done on the computer/.test(cs && cs.error || ''), cs);
  // the drawer: by its button, and by a swipe in from the left edge
  await ev(`document.querySelector('#top [data-a=nav]').click()`); await w(500);
  check('the menu button opens the sidebar as a drawer', await ev(`document.body.classList.contains('nav') && getComputedStyle(document.getElementById('side')).transform==='none'`));
  await shot('phone-2-drawer');
  await touch([['touchStart', 300, 400], ['touchMove', 220, 402], ['touchMove', 150, 404], ['touchEnd']]); await w(400);
  check('swiping left closes it', !(await ev(`document.body.classList.contains('nav')`)));
  await touch([['touchStart', 6, 420], ['touchMove', 40, 421], ['touchMove', 90, 422], ['touchEnd']]); await w(400);
  check('swiping in from the left edge opens it', await ev(`document.body.classList.contains('nav')`));
  await ev(`document.body.classList.remove('nav')`);

  // a chat with the question a session is asking
  const pix = await ev(`S.find(s=>s.t==='Fix the collision bug')?.id`);
  await ev(`go('session-${pix}')`);
  check('the question shows as a card in the chat', await until(`!!SS['${pix}'].ask && !!document.querySelector('.pane.on [data-a=choose], .pane [data-a=choose], [data-a=choose]')`, 20000));
  await w(800); await shot('phone-3-chat-question');
  const st = JSON.parse(si('status', '--json'));
  const ask = (st.sessions || []).find(s => s.id === pix)?.ask;
  check('si status gives the question and its options', ask && ask.options && ask.options.length >= 2, ask);

  // the terminal, with its key row: type, then Ctrl (held for one key) + L to clear the screen
  const dot = await ev(`S.find(s=>s.t==='Shell in dotfiles')?.id`);
  await ev(`go('session-${dot}')`); await w(300); await ev(`(()=>{const s=SS['${dot}'];if(s.tab!=='term'){s.tab='term';setTab(s)}})()`);
  check('the terminal opens with the key row', await until(`!!SS['${dot}'].xt && !!document.querySelector('.term .keys [data-v=ctrl]')`, 15000));
  await until(`SS['${dot}'].xt.buffer.active.length>3`, 8000); await w(1500);
  await ev(`SS['${dot}'].xt.focus()`);
  await c.send('Input.insertText', { text: 'echo from-the-phone' });
  await c.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
  await c.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  await w(1200);
  check('typing on the phone reaches the shell on the computer', /^from-the-phone$/m.test(tmux('capture-pane', '-p', '-t', '=si-dot1:')));
  await ev(`document.querySelector('.keys [data-v=ctrl]').click()`); await w(150);
  check('Ctrl holds for the next key', await ev(`document.querySelector('.keys [data-v=ctrl]').getAttribute('aria-pressed')==='true'`));
  await shot('phone-4-terminal-keys');
  await c.send('Input.insertText', { text: 'l' }); await w(1200);
  const pane = tmux('capture-pane', '-p', '-t', '=si-dot1:').split('\n').filter(l => l.trim());
  check('Ctrl then L cleared the screen on the computer', pane.length <= 2 && /❯/.test(pane[0] || ''), { pane: pane.slice(0, 3) });
  check('and Ctrl let go after one key', await ev(`document.querySelector('.keys [data-v=ctrl]').getAttribute('aria-pressed')==='false'`));
  await ev(`document.querySelector('.keys [data-v=up]').click()`); await w(800);
  check('the arrow keys reach it too (↑ brings back the last command)', /echo from-the-phone/.test(tmux('capture-pane', '-p', '-t', '=si-dot1:')));
  await ev(`document.querySelector('.keys [data-v=ctrl]').click()`); await ev(`document.querySelector('.keys [data-v=ctrl]').click()`);
  await c.send('Input.insertText', { text: 'u' }); await w(600);
  check('Ctrl tapped twice stays held', await ev(`document.querySelector('.keys [data-v=ctrl]').classList.contains('lock')`));
  await ev(`document.querySelector('.keys [data-v=ctrl]').click()`);

  // answer the question from its card; the stand-in agent carries on
  await ev(`go('session-${pix}')`); await w(800);
  const opt = await ev(`(()=>{const b=document.querySelector('[data-a=choose]');if(!b)return null;const t=b.textContent.trim();b.click();return t})()`);
  check('answering the card answers the agent on the computer', opt && await (async () => { for (let i = 0; i < 40; i++) { await w(250); if (!(JSON.parse(si('status', '--json')).sessions || []).find(s => s.id === pix)?.ask) return true } return false })(), { opt });
  check('si choose says when nothing is being asked', /isn't asking anything/.test(si('choose', pix, '1')));

  // a session started on the phone shows up in the computer's window
  const sid = await ev(`startSession({ag:'shell',pid:P.find(p=>p.n==='orbit').id,q:'',quiet:true})`);
  check('a session started on the phone runs on the computer', sid && await (async () => { for (let i = 0; i < 40; i++) { await w(250); if (/si-/.test(tmux('ls'))) { if ((JSON.parse(si('status', '--json')).sessions || []).some(s => s.id === sid)) return true } } return false })(), { sid });
  await ev(`go('home')`); await w(600);

  // settings on the phone: where its pings come from
  await ev(`openSettings()`); await until(`!!document.querySelector('#phs [data-a=phsub]')`, 6000);
  await ev(`document.querySelector('#phs').scrollIntoView({block:'end'})`); await w(700); await shot('phone-5-settings');
  await ev(`document.querySelector('#phs [data-a=phsub]').click()`); await w(300);
  await ev(`closeModal()`);

  check('no errors on the page', !logs.length, logs.slice(0, 8));
  fs.writeFileSync(path.join(OUT, 'phone-tour.json'), JSON.stringify(R, null, 2));
  // what's left is up to phone.sh: it closes SI on the computer and checks the phone shows that
  fs.writeFileSync(W + '/phone-step1', String(sid || ''));
  // every screen the page shows from here on, for when this goes wrong
  await ev(`window.__gates=[];new MutationObserver(()=>{const g=document.querySelector('#gate');window.__gates.push((performance.now()|0)+' '+(g&&!g.hidden?g.querySelector('h1')?.textContent:'(page)'))}).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden']})`);
  for (let i = 0; i < 600 && !fs.existsSync(W + '/phone-step2'); i++) await w(200);
  const down = `/isn.t open/.test(document.querySelector('#gate h1')?.textContent||'') && !document.querySelector('#gate').hidden && !!document.querySelector('[data-g=launch]')`;
  // it can say so for a moment while the line drops, before the phone looks again: wait until it stays
  let still = false; for (let i = 0; i < 30 && !still; i++) { if (await until(down, 30000)) { await w(2500); still = await ev(down) } }
  check('the phone says SI isn\'t open when the app on the computer quits', still, await ev(`(window.__gates||["(reloaded)"]).slice(-12)`));
  await shot('phone-6-down');
  await ev(`document.querySelector('[data-g=launch]').click()`);
  check('Open SI opens it on the computer, and the phone reconnects', await until(`!!window.si && document.querySelector('#gate')?.hidden && document.querySelectorAll('#slist .nr').length>2`, 60000));
  check('no errors after reconnecting', !logs.length, logs.slice(0, 8));
  fs.writeFileSync(path.join(OUT, 'phone-tour.json'), JSON.stringify(R, null, 2));
  c.close(); process.exit(R.every(r => r.ok) ? 0 : 1);
})().catch(e => { console.log('FAIL tour', e.message); fs.writeFileSync(path.join(OUT, 'phone-tour.json'), JSON.stringify([...R, { name: 'tour', ok: false, more: e.message }], null, 2)); process.exit(1) });
