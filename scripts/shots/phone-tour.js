#!/usr/bin/env node
/* The phone's side of phone.sh: drives the phone's page in headless Chrome at a phone's size (390×844), through
   relay.js to the computer's SI in the test world, takes its pictures and checks that each step really happened on
   the computer (in its tmux sessions and its window).

     node scripts/shots/phone-tour.js <devtools port> <page url> <shots dir> <world dir> */
const fs = require('fs'), path = require('path');
const { execFileSync } = require('child_process');
const [PORT, URL_, OUT, W] = process.argv.slice(2);
const w = ms => new Promise(r => setTimeout(r, ms));
// a small PNG (a gradient), for the picture the phone picks
function picture(wd, ht) {
  const z = require('zlib'), crc = b => { let c, t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0 } c = ~0; for (const x of b) c = t[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0 };
  const chunk = (k, d) => { const l = Buffer.alloc(4), r = Buffer.alloc(4), b = Buffer.concat([Buffer.from(k), d]); l.writeUInt32BE(d.length); r.writeUInt32BE(crc(b)); return Buffer.concat([l, b, r]) };
  const h = Buffer.alloc(13); h.writeUInt32BE(wd, 0); h.writeUInt32BE(ht, 4); h[8] = 8; h[9] = 2;
  const raw = Buffer.alloc((wd * 3 + 1) * ht); for (let y = 0; y < ht; y++) for (let x = 0; x < wd; x++) { const o = y * (wd * 3 + 1) + 1 + x * 3; raw[o] = 120 + x; raw[o + 1] = 90 + y; raw[o + 2] = 230 }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', h), chunk('IDAT', z.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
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
  // the window writes the link in one go but not atomically, so wait until the whole of it is there, not only the file
  const linked = () => { try { return /\S{20}/.test(fs.readFileSync(W + '/home/.pairlink', 'utf8')) } catch { return false } };
  check('the computer showed a pairing code', await (async () => { for (let i = 0; i < 200; i++) { if (linked()) { await w(300); return true } await w(200) } return false })());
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
  await ev(`document.querySelector('#top [data-a=nav]').click()`);
  // the drawer slides in; on a busy computer that takes longer than its animation says
  check('the menu button opens the sidebar as a drawer', await until(`document.body.classList.contains('nav') && getComputedStyle(document.getElementById('side')).transform==='none'`, 5000));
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

  // the paperclip opens the phone's own picker (the app answers the page's file input with it; here the test answers
  // Chrome's), and a photo and a file go to the computer, next to pasted screenshots, not into the computer's Files
  const orb = await ev(`S.find(s=>s.t==='Add a dark mode to Settings')?.id`);
  const png = path.join(W, 'from-the-phone.png'); fs.writeFileSync(png, picture(96, 72));
  const doc = path.join(W, 'Notes from the phone (v2).pdf'); fs.writeFileSync(doc, Buffer.concat([Buffer.from('%PDF-1.4\n'), require('crypto').randomBytes(3 << 20)]));
  const pastes = path.join(W, 'home/.agents/si/pastes'), had = new Set(fs.existsSync(pastes) ? fs.readdirSync(pastes) : []);
  await ev(`go('session-${orb}')`); await w(900);
  await c.send('DOM.enable'); await c.send('DOM.getDocument', { depth: 0 });
  await c.send('Page.setInterceptFileChooserDialog', { enabled: true });
  const chooser = new Promise(r => c.on(m => { if (m.method === 'Page.fileChooserOpened') r(m.params) }));
  const clip = await ev(`(()=>{const b=document.querySelector('.pane.on .comp [data-a=attach]');if(!b)return null;const r=b.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,label:b.getAttribute('aria-label')}})()`);
  if (clip) await touch([['touchStart', clip.x, clip.y], ['touchEnd', clip.x, clip.y]]);
  const fc = await Promise.race([chooser, w(5000).then(() => null)]);
  check("the paperclip opens the phone's picker, for any file, and leaves the chat where it is", !!fc && fc.mode === 'selectMultiple' && await ev(`PICK.accept`) === '' && await ev(`location.hash`) === '#session-' + orb && clip.label === 'Attach photos or files from this phone', { fc: fc && fc.mode, clip, hash: await ev(`location.hash`) });
  if (fc) await c.send('DOM.setFileInputFiles', { files: [png, doc], backendNodeId: fc.backendNodeId });
  await c.send('Page.setInterceptFileChooserDialog', { enabled: false });
  const att = async () => ev(`(()=>{const a=SS['${orb}'].att,i=document.querySelector('.pane.on .comp .att img');return {a:a.map(x=>({n:x.n,p:x.p,img:x.img,up:!!x.up})),src:i&&i.src.slice(0,5)}})()`);
  const landed = await until(`SS['${orb}'].att.length===2&&!SS['${orb}'].att.some(x=>x.up)`, 30000), a1 = await att();
  const fresh = fs.existsSync(pastes) ? fs.readdirSync(pastes).filter(f => !had.has(f)).sort() : [];
  const [pic, file] = a1.a;
  check('the photo shows in the box and is saved on the computer, as it was picked', landed && a1.src === 'blob:' && pic.img === 1 && path.dirname(pic.p) === pastes && fs.readFileSync(pic.p).equals(fs.readFileSync(png)), { a1, fresh });
  check('the file goes next to it under its own name, whole', landed && file && file.img === 0 && file.n === 'Notes from the phone (v2).pdf' && path.basename(file.p) === 'Notes from the phone (v2).pdf' && path.dirname(path.dirname(file.p)) === pastes && fs.readFileSync(file.p).equals(fs.readFileSync(doc)) && fresh.length === 2, { a1, fresh });
  await w(300); await shot('phone-3-attach');
  await ev(`(()=>{const c=document.querySelector('.pane.on .comp .ci');c.value='What is in this picture?';document.querySelector('.pane.on .comp [data-a=send]').click()})()`);
  const sent = await until(`SS['${orb}'].msgs.some(m=>m.r==='u'&&m.x.includes(${JSON.stringify(pic && pic.p || '-')})&&m.x.includes(${JSON.stringify(file ? '@"' + file.p + '"' : '-')})&&m.x.startsWith('What is in this picture?'))`, 30000);
  check('sent, the message points the agent at both on the computer', sent && await until(`SS['${orb}'].att.length===0`), await ev(`SS['${orb}'].msgs.filter(m=>m.r==='u').map(m=>m.x).slice(-2)`));
  check('the chat shows the photo in the message', await until(`[...document.querySelectorAll('.pane.on .mu .mimg img')].some(i=>i.src.startsWith('blob:')&&i.complete&&i.naturalWidth===96)`, 10000));
  // a picture the phone hasn't got (sent from the computer, or before the page reloaded) comes over the line from it
  check('a picture on the computer comes to the phone to be shown', await ev(`(async()=>{PIMG.clear();const p=${JSON.stringify(pic && pic.p || '-')};document.body.insertAdjacentHTML('beforeend',imgTag(phoneImg(p),'test'));const i=document.body.lastElementChild;for(let k=0;k<60&&!(i.src&&i.complete&&i.naturalWidth);k++)await new Promise(r=>setTimeout(r,100));const ok=i.naturalWidth===96&&i.src.startsWith('blob:');i.remove();return ok})()`));
  const refused = await ev(`APP.readImage('/etc/passwd')`);
  check("but only images: the phone can't read other files that way", !!(refused && refused.error), refused);
  await ev(`go('home')`); await w(600);

  // pings: the app asked SI where they come from when it reached it (relay.js writes down what the app tells Android)
  const rl = () => fs.readFileSync(W + '/relay.log', 'utf8');
  const lastPing = () => (rl().match(/relay> pings \S+/g) || []).pop() || '';
  const soon = async (ok, ms = 15000) => { for (const t0 = Date.now(); Date.now() - t0 < ms; await w(200)) if (ok()) return true; return ok() };
  check('the phone learned where its pings come from', /^relay> pings http:\/\/127\.0\.0\.1:\d+\/si-test-topic$/.test(lastPing()), lastPing());
  // turned off and on again on the computer (phone-desk.js), while the phone looks in: it hears both at once
  si('notify', '§pingsoff');
  check('pings turned off on the computer: the phone stops listening', await soon(() => lastPing() === 'relay> pings off'), lastPing());
  si('notify', '§pingson');
  check('and on again: it listens again', await soon(() => /si-test-topic$/.test(lastPing())), lastPing());
  // Settings on the phone: Android hasn't let SI show notifications yet (relay.js stands in for it); Allow asks it
  await ev(`openSettings()`); await until(`!!document.querySelector('#phs [data-a=phallow]')`, 6000);
  check("the phone's Settings say Android isn't letting SI show pings, with Allow", /isn't letting SI show notifications/.test(await ev(`document.querySelector('#phs').textContent`)));
  await ev(`document.querySelector('#phs [data-a=phallow]').click()`);
  check('Allow asks Android, and once it allows, Settings say this phone shows pings', await until(`/shows a ping when a session needs you, even with SI closed/.test(document.querySelector('#phs').textContent) && !document.querySelector('#phs [data-a=phallow]')`, 6000) && /relay> allow/.test(rl()));
  check('nothing tells the phone to install ntfy', !/ntfy/i.test(await ev(`document.querySelector('#phs').textContent`)));
  // the app's own update (relay.js stands in for Android, with a newer app out): under This phone, with What's new and
  // Update, and in the sidebar's version line
  const upRow = `[...document.querySelectorAll('#phs .set')].find(x=>/SI on your phone/.test(x.querySelector('b')?.textContent||''))`;
  const upd = await ev(`(()=>{const r=${upRow};return r?{b:r.querySelector('b').textContent,s:r.querySelector('small').textContent,btns:[...r.querySelectorAll('button')].map(x=>x.textContent)}:null})()`);
  check("the phone's Settings say a newer app is out, with What's new and Update", !!upd && /^SI on your phone \d+\.\d+\.\d+ is out$/.test(upd.b) && /^You have \d+\.\d+\.\d+\. Android asks you to confirm, and this phone stays paired\.$/.test(upd.s) && upd.btns.join() === 'What’s new,Update', upd);
  check("the sidebar's version line says so too", /· Phone app \d+\.\d+\.\d+ is out$/.test(await ev(`document.querySelector('#sver')?.textContent||''`)), await ev(`document.querySelector('#sver')?.textContent||''`));
  // Settings is a page like the others: every row fits the width, a choice fills it under its row, nothing runs off
  const sl = await ev(`(()=>{const m=document.querySelector('#main'),rows=[...m.querySelectorAll('.set')].filter(r=>r.offsetParent),segs=[...m.querySelectorAll('.set>.seg')];return {rows:rows.length,fit:rows.every(r=>{const b=r.getBoundingClientRect();return b.left>=0&&b.right<=innerWidth}),wide:m.scrollWidth<=m.clientWidth,segs:segs.length,full:segs.every(s=>Math.abs(s.offsetWidth-s.parentElement.offsetWidth)<1),under:segs.every(s=>s.getBoundingClientRect().top>=s.previousElementSibling.getBoundingClientRect().bottom)}})()`);
  check('Settings fits the phone, each choice under its row and the full width', sl.rows >= 4 && sl.fit && sl.wide && sl.segs >= 2 && sl.full && sl.under, sl);
  await ev(`document.querySelector('#phs').scrollIntoView({block:'end'})`); await w(700); await shot('phone-5-settings');
  // Update: the app downloads it and Android asks to confirm (relay.js stops there); What's new asks the app too
  await ev(`[...${upRow}.querySelectorAll('button')].find(x=>x.textContent==='What’s new').click()`);
  await ev(`[...${upRow}.querySelectorAll('button')].find(x=>x.textContent==='Update').click()`);
  check('Update goes to the app, and Settings follow it to Android’s dialog to confirm', await until(`/Android asks you to confirm it/.test(${upRow}?.textContent||'')`, 6000) && /relay> update install/.test(rl()) && /relay> update open/.test(rl()));
  // Android doesn't show its dialog to an app in the background: Confirm asks for it again
  check('while Android waits, Confirm brings its dialog back', await ev(`[...${upRow}.querySelectorAll('button')].map(x=>x.textContent).join()`) === 'Confirm');
  await w(300); await shot('phone-5-update');
  await ev(`location.hash='home'`); await w(300);

  // the views at a small and a large phone's width: Home with SI's conversation behind it (all four links), SI's
  // conversation, a session's chat, terminal and changes, and the pages with a header of their own
  for (const [wd, ht] of [[360, 780], [412, 915]]) {
    await c.send('Emulation.setDeviceMetricsOverride', { width: wd, height: ht, deviceScaleFactor: 3, mobile: true }); await w(300);
    await ev(`MAIN.msgs=[{r:'u',x:'What needs me?'},{r:'a',x:'One session is waiting on you: **Fix the collision bug** wants to run \\\`cargo test --release physics\\\`. You can answer it from its chat.'}];MAIN.shown=false;location.hash='home';view()`); await w(900);
    check(`${wd} px: SI's box keeps its suggestions on one line`, await ev(`(()=>{const c=document.querySelector('#mchips'),b=[...c.children].map(x=>x.getBoundingClientRect().top);return b.length>2&&Math.max(...b)-Math.min(...b)<2})()`));
    const lk = await ev(`(()=>{const l=document.querySelector('.lunder'),b=[...l.children].map(x=>x.getBoundingClientRect());return {n:b.length,rows:new Set(b.map(r=>Math.round(r.top))).size,fits:b.every(r=>r.left>=0&&r.right<=innerWidth)}})()`);
    check(`${wd} px: the four links under it sit in two even lines`, lk.n === 4 && lk.rows === 2 && lk.fits, lk);
    await shot(`w${wd}-home`);
    await ev(`MAIN.shown=true;view()`); await w(900); await shot(`w${wd}-si`);
    const tab = async (t, k) => { await ev(`(()=>{const s=S.find(x=>x.t===${JSON.stringify(t)});location.hash='session-'+s.id;view();s.tab='${k}';setTab(s)})()`); await w(1200) };
    await tab('Fix the collision bug', 'chat');
    const hd = await ev(`(()=>{const p=document.querySelector('.pane.on .shd'),seg=p.querySelector('.seg');return {title:document.querySelector('#ttl').textContent,own:getComputedStyle(p.querySelector('.tt')).display,labels:[...seg.querySelectorAll('.tl')].map(x=>x.offsetWidth>0?x.textContent:''),fits:seg.scrollWidth<=seg.clientWidth+1,menu:!document.querySelector('#tmenu').hidden,sub:document.querySelector('#tsub').hidden?null:document.querySelector('#tsub').textContent}})()`);
    check(`${wd} px: a session has one header, its tabs named`, hd.title === 'Fix the collision bug' && hd.own === 'none' && hd.labels.join() === 'Chat,Terminal,Browser,Changes' && hd.fits && hd.menu, hd);
    await shot(`w${wd}-chat`);
    await ev(`document.querySelector('#tmenu').click()`); await w(400);
    check(`${wd} px: its menu opens from the top bar`, await ev(`!!document.querySelector('.pane.on .shd .menu [data-a=end]')`)); await shot(`w${wd}-menu`);
    await ev(`document.body.click()`); await w(300);
    await tab('Shell in dotfiles', 'term'); await shot(`w${wd}-terminal`);
    await tab('Add a dark mode to Settings', 'changes'); await shot(`w${wd}-changes`);
    // a page an agent opened: a View row in its chat, which opens it in the phone's browser, and the Browser tab says
    // what it is (the phone has no view of its own). A page on the computer's own server says so instead
    if (wd === 360) {
      await ev(`(()=>{const s=S.find(x=>x.t==='Fix the collision bug');s.tx=s.tx||s.msgs;s.tx.push({r:'w',k:'artifact',u:'https://claude.ai/artifact/PhoneDemo01',t:'Collision notes',v:'1'},{r:'a',x:'The notes are in an artifact, and the test page runs on the computer.'},{r:'w',k:'local',u:'http://127.0.0.1:5173/',t:'127.0.0.1:5173',v:''});s.msgs=s.tx})()`);
      await tab('Fix the collision bug', 'chat'); await ev(`document.querySelector('.pane.on .log').scrollTop=1e6`); await w(500);
      const rw = await ev(`[...document.querySelectorAll('.pane.on .wrow')].map(r=>r.querySelector('b').textContent+'|'+(r.querySelector('[data-a=wview]')?'View':r.querySelector('p+.wk')?.textContent||''))`);
      check('360 px: the chat shows the pages an agent opened, with View', rw.join() === 'Collision notes|View,127.0.0.1:5173|On the computer', rw);
      await shot('w360-pages');
      await ev(`document.querySelector('.pane.on .wrow [data-a=wview]').click()`); await w(1000);
      check("360 px: View opens the page in the phone's browser", /relay> open https:\/\/claude\.ai\/artifact\/PhoneDemo01/.test(fs.readFileSync(W + '/relay.log', 'utf8')));
      await tab('Fix the collision bug', 'web'); await shot('w360-browser');
      check('360 px: the Browser tab says what the page is, with Open', await ev(`document.querySelector('.pane.on .wph b')?.textContent==='Collision notes'&&!!document.querySelector('.pane.on .wph [data-a=wopen]')&&!document.querySelector('.pane.on .wv')`));
    }
    for (const [h, n] of [['files', 'files'], ['agents', 'agents'], ['connectors', 'connectors'], ['auto-check-the-open-pull-requests', 'scheduled'], ['settings', 'settings']]) {
      await ev(`location.hash='${h}'`); await w(1300);
      const t = await ev(`({top:getComputedStyle(document.querySelector('#ttl')).visibility==='visible'?document.querySelector('#ttl').textContent:'',h1:document.querySelector('#main .ph h1')?.textContent||''})`);
      check(`${wd} px: ${n} says its name once`, !(t.top && t.h1 && t.top === t.h1), t);
      await shot(`w${wd}-${n}`);
    }
    await ev(`MAIN.msgs=[];MAIN.shown=false;location.hash='home'`); await w(500);
  }
  await c.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 3, mobile: true }); await w(300);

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
