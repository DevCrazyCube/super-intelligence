// SI's window on another device: the phone app runs `si rpc` over SSH, which joins this process through the control
// socket. It then makes the same calls the window makes over ipc, served by the same handlers, and gets the same
// events. Each line is one JSON message:
//   in:  {"i":7,"c":"fs:list","a":["/home/sam"]}   a call, answered as {"i":7,"r":...}
//        {"s":"pty:write","a":["s1","ls\r"]}         a one-way message, like ipcRenderer.send
//   out: {"e":"pty:data","a":["s1","..."]}            an event, like webContents.send
// Bytes travel as {"$b":"<base64>"}.
const H = new Map(), ON = new Map();

// main.js calls this before it registers anything, so every handler is also known here by its channel
function capture(ipcMain) {
  const h = ipcMain.handle.bind(ipcMain), o = ipcMain.on.bind(ipcMain);
  ipcMain.handle = (c, f) => { H.set(c, f); return h(c, f) };
  ipcMain.on = (c, f) => { ON.set(c, f); return o(c, f) };
}

// What a phone may not ask for: what only makes sense at the computer itself. Opening a file in a desktop app, the
// folder picker, SI out on the desktop and its popup, the compositor's look, the window's control replies, pairing
// phones and their pings, signing a connector in (its sign-in page opens in the computer's browser and answers
// there), adding, changing or removing an AI's key, looking for model servers and opening a key page (a phone may
// list AIs and start a session on one), SI's first look (installing the starter pack and listing the computer), the
// Browser tab's pages, which are views in the computer's window, and updating SI: looking for a new version,
// downloading and installing it (a password prompt on the computer's screen) and opening its release page. A phone
// may read whether there is one (update:get), and nothing else of update:*. Everything else the window can call, a
// phone can too, so new features work on it at once. Agents asking each other (si ask --to and --agent, si answer)
// aren't calls at all: they're commands on the control socket, which a phone's line never reaches (the window's
// control requests, ctl:req, don't go to phones either).
const DESK = /^(fs:open|pickFolder|buddy|look:theme|pointer:out|ctl:res|si:info|(b|spot):.*|phone:(get|set|pair|stop|remove|test|ping)|conn:(signin|cancel|gemini|open)|ai:(add|key|remove|local|probe|open)|setup:(install|scan|record|ai)|web:.*|pages:watch|update:(?!get$).*)$/;
// the same test for calls and for one-way messages; a phone's terminals (pty:*) and watch list are its own
const allowed = c => typeof c === 'string' && !DESK.test(c);
// What the window is told, every phone is told too, but for what's the window's own: its control requests, the
// compositor's look, the cursor, SI on the desktop and its popup, pairing, a connector's sign-in, a click on one of
// the computer's notifications, and what its Browser tab's views are showing. A page an agent opened (web:found) goes
// to phones too. Terminal output goes only to the phone whose terminal it is (emit), and a save of the sessions to the
// others but its saver (main.js)
const DESK_EV = /^(ctl:req|look|cursor|buddy:back|pty:data|pty:exit|sessions:changed|phone:paired|auto:open|conn:signin|web:state|(b|spot):.*)$/;
function tap(wc) { const send = wc.send.bind(wc); wc.send = (ev, ...a) => { send(ev, ...a); if (clients.size && !DESK_EV.test(ev)) broadcast(ev, a) } }

const clients = new Map();
let seq = 0, ctx = null, ever = false;
const SEP = '~';

const revive = v => Array.isArray(v) ? v.map(revive) : v && typeof v === 'object' ? (typeof v.$b === 'string' && Object.keys(v).length === 1 ? new Uint8Array(Buffer.from(v.$b, 'base64')) : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, revive(x)]))) : v;
const pack = v => v instanceof Uint8Array ? { $b: Buffer.from(v).toString('base64') } : Array.isArray(v) ? v.map(pack) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, pack(x)])) : v;

function setup(c) { ctx = c }

// a phone's terminals get ids of their own, so they never take over the laptop's terminal for the same session
const own = (cl, id) => typeof id === 'string' && id && !id.includes(SEP) ? cl.id + SEP + id : null;

function join(sock, rest, listen) {
  const cl = { id: 'p' + (++seq), sock, watch: [], ptys: new Set(), open: true, listen: !!listen };
  clients.set(cl.id, cl); if (!listen) ever = true;
  const out = o => { if (!cl.open) return; try { sock.write(JSON.stringify(o) + '\n') } catch { } };
  cl.out = out;
  out({ e: 'hello', a: [{ ...ctx.info(), phone: cl.id }] });
  let buf = rest || '';
  const take = () => { let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); if (l.trim()) msg(cl, l).catch(() => { }) } };
  sock.setEncoding('utf8');
  sock.on('data', d => { buf += d; if (buf.length > 64 << 20) { sock.destroy(); return } take() });
  const bye = () => {
    if (!cl.open) return; cl.open = false; clients.delete(cl.id);
    for (const id of cl.ptys) ctx.ptyKill(id);
    if (cl.watch.length) ctx.watchChanged();
  };
  sock.on('close', bye); sock.on('error', bye);
  take();
}

async function msg(cl, line) {
  let m; try { m = JSON.parse(line) } catch { return }
  if (cl.listen) return;
  const a = revive(Array.isArray(m.a) ? m.a : []);
  if (typeof m.s === 'string') {
    if (!allowed(m.s) || !ON.has(m.s)) return;
    if (m.s === 'tmux:watch') { cl.watch = Array.isArray(a[0]) ? a[0] : []; ctx.watchChanged(cl.watch.map(x => x && x.id)); return }
    if (m.s.startsWith('pty:')) { const id = own(cl, a[0]); if (!id || !cl.ptys.has(id)) return; ON.get(m.s)({ remote: cl.id }, id, ...a.slice(1)); return }
    try { ON.get(m.s)({ remote: cl.id }, ...a) } catch { }
    return;
  }
  if (typeof m.c !== 'string') return;
  const reply = r => cl.out({ i: m.i, r: pack(r === undefined ? null : r) });
  try {
    if (m.c === 'si:info') return reply(ctx.info());
    if (m.c === 'look') return reply({ compositor: null, blur: false });
    if (m.c === 'prefs') return reply(await ctx.prefs(typeof a[0] === 'string' ? a[0] : null));
    if (m.c === 'pty:spawn') {
      const o = a[0] && typeof a[0] === 'object' ? a[0] : {}, id = own(cl, o.id); if (!id) return reply({ error: 'Bad session' });
      // the terminal belongs to this phone from here on: when the phone goes away, so does its view into tmux
      cl.ptys.add(id); const r = await H.get('pty:spawn')({ remote: cl.id }, { ...o, id }); if (r && r.error) cl.ptys.delete(id); return reply(r);
    }
    if (m.c === 'pty:kill') { const id = own(cl, a[0]); if (!id || !cl.ptys.has(id)) return reply({ ok: true }); cl.ptys.delete(id); return reply(await H.get('pty:kill')({ remote: cl.id }, id, !!a[1])) }
    if (!allowed(m.c)) return reply({ error: 'That can only be done on the computer itself.' });
    if (!H.has(m.c)) return reply({ error: `SI on the computer doesn't know ${m.c}. Update it.` });
    reply(await H.get(m.c)({ remote: cl.id }, ...a));
  } catch (e) { reply({ error: String(e && e.message || e) }) }
}

// main.js routes a terminal's output here first; true when it belonged to a phone
function emit(ev, id, ...rest) {
  if (typeof id !== 'string' || !id.includes(SEP)) return false;
  const [cid, sid] = [id.slice(0, id.indexOf(SEP)), id.slice(id.indexOf(SEP) + 1)];
  const cl = clients.get(cid); if (cl) { if (ev === 'pty:exit') cl.ptys.delete(id); cl.out({ e: ev, a: pack([sid, ...rest]) }) }
  return true;
}
function broadcast(ev, args = [], except) { for (const cl of clients.values()) if (cl.id !== except) cl.out({ e: ev, a: pack(args) }) }
const watches = () => [...clients.values()].flatMap(c => c.watch);
const handler = c => H.get(c);
// whether a phone has looked in since SI started: until then the window saves its sessions exactly as it always has
const seen = () => ever;
// phones, and `si watch`, which only listens
const count = () => clients.size;

module.exports = { capture, tap, setup, join, emit, broadcast, watches, count, handler, seen, allowed };
