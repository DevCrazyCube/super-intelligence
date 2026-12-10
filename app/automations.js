// Automations: sessions on a schedule. Each one is ~/.agents/si/automations/<name>.json, with <name>.runs.jsonl beside
// it, one line for each thing that happened to a run. A systemd user timer per automation calls `si run <name>`
// (app/sirun.py), so they run while SI is closed; one that was due while the laptop slept runs when it wakes, inside
// its catch-up window. Each run is a normal SI session.
//
// The parts that touch the system are passed in, so a test can stand them in: the scheduler (systemd), the notifier
// (the desktop's notifications) and the run starter (si run).
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');

const NAME = /^[a-z0-9][a-z0-9-]{0,47}$/;
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const EVERY = [15, 30, 60, 120, 180, 240, 360, 720];
const DAYN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// the ready-made one: off until you turn it on. Its prompt is yours to change; how it answers (one line per thing,
// what needs you first, a tag where there's something to do) is added by si run, so the buttons keep working
const BRIEFING = {
  name: 'morning-briefing', title: 'Morning briefing', kind: 'briefing', agent: 'si',
  schedule: { at: '08:30', days: [1, 2, 3, 4, 5] }, until: '11:00', on: false, notify: true, message: true,
  prompt: `Write my morning briefing, as a short message to me.

1. Run si status. The sessions waiting on me, then the ones ready for review.
2. Sentry: new issues in my projects since the last briefing, worst first.
3. GitHub: failed CI on main, and pull requests waiting for my review.
4. Calendar: today's events.
5. Gmail: mail from the last day that needs a reply from me. Skip newsletters and receipts.

What needs me goes first. One line per thing, the way a colleague would write it. Say what you couldn't check.`,
};

const slug = t => String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'scheduled';

// a time of day on the given weekdays, or every N minutes
function onCalendar(s) {
  if (s.every) { const n = s.every; return n % 60 ? `*-*-* *:00/${n}:00` : n === 60 ? '*-*-* *:00:00' : `*-*-* 00/${n / 60}:00:00` }
  const d = [...new Set(s.days || [])].sort(), all = d.length === 7 || !d.length;
  const run = d.length && d.every((x, i) => i === 0 || x === d[i - 1] + 1) && d.length > 2 ? `${DAYN[d[0]]}..${DAYN[d[d.length - 1]]}` : d.map(x => DAYN[x]).join(',');
  return `${all ? '' : run + ' '}*-*-* ${s.at}:00`;
}
// when it runs next, after `from` (local time)
function nextRun(a, from = new Date()) {
  const s = a.schedule; if (!s) return null;
  if (s.every) { const t = new Date(from); t.setSeconds(0, 0); const m = t.getHours() * 60 + t.getMinutes(); t.setHours(0, m - (m % s.every) + s.every, 0, 0); return t.getTime() }
  const [h, mi] = s.at.split(':').map(Number), days = s.days && s.days.length ? s.days : [0, 1, 2, 3, 4, 5, 6];
  for (let i = 0; i < 8; i++) { const t = new Date(from); t.setDate(t.getDate() + i); t.setHours(h, mi, 0, 0); if (t > from && days.includes(t.getDay())) return t.getTime() }
  return null;
}

// what may be saved: anything else in the request is dropped
function clean(o, old) {
  const a = { ...(old || {}) };
  const title = String(o.title ?? a.title ?? '').trim().slice(0, 80); if (!title) return { error: 'Give it a name.' };
  a.title = title;
  const prompt = String(o.prompt ?? a.prompt ?? '').trim(); if (!prompt) return { error: 'Say what it should do.' }; if (prompt.length > 8000) return { error: 'That prompt is too long.' };
  a.prompt = prompt;
  const ag = o.agent ?? a.agent ?? 'claude'; if (!['si', 'claude', 'codex', 'gemini', 'shell'].includes(ag)) return { error: 'Unknown agent.' }; a.agent = ag;
  if (ag !== 'si') { const c = o.cwd ?? a.cwd; if (typeof c !== 'string' || !path.isAbsolute(c)) return { error: 'Pick a project.' }; a.cwd = c } else delete a.cwd;
  const s = o.schedule ?? a.schedule;
  if (!s || typeof s !== 'object') return { error: 'Say when it runs.' };
  if (s.every != null) { if (!EVERY.includes(+s.every)) return { error: 'Pick how often it runs.' }; a.schedule = { every: +s.every } }
  else { if (!HHMM.test(s.at || '')) return { error: 'Give a time like 08:30.' }; const d = Array.isArray(s.days) ? [...new Set(s.days.map(Number).filter(x => x >= 0 && x <= 6))].sort() : [0, 1, 2, 3, 4, 5, 6]; if (!d.length) return { error: 'Pick at least one day.' }; a.schedule = { at: s.at, days: d } }
  const u = o.until !== undefined ? o.until : a.until;
  a.until = a.schedule.at && u && HHMM.test(u) && u > a.schedule.at ? u : a.schedule.at ? null : null;
  for (const k of ['on', 'notify', 'message']) if (o[k] !== undefined) a[k] = !!o[k];
  if (a.on === undefined) a.on = true;
  if (a.kind !== 'briefing') { delete a.message; if (a.notify === undefined) a.notify = false }
  return { a };
}

/* home: whose ~/.agents to use. scheduler: {apply(a), remove(name)}. notifier(title, body, key). startRun(name): starts
   `si run <name> --now` in the background. */
function create({ home, scheduler, notifier, startRun }) {
  const DIR = path.join(home, '.agents', 'si', 'automations');
  const F = n => path.join(DIR, n + '.json'), L = n => path.join(DIR, n + '.runs.jsonl');
  const readJSON = async f => { try { return JSON.parse(await fsp.readFile(f, 'utf8')) } catch { return null } };
  async function write(a) { await fsp.mkdir(DIR, { recursive: true }); const f = F(a.name), t = f + '.tmp'; await fsp.writeFile(t, JSON.stringify(a, null, 2) + '\n'); await fsp.rename(t, f) }
  async function runs(n, max = 40) {
    let txt = ''; try { txt = await fsp.readFile(L(n), 'utf8') } catch { return [] }
    // one line per event; a run is the last word about its slot
    const by = new Map(); for (const l of txt.split('\n')) { if (!l.trim()) continue; let e; try { e = JSON.parse(l) } catch { continue } if (!e.slot) continue; by.set(e.slot, { ...(by.get(e.slot) || {}), ...e }) }
    return [...by.values()].sort((x, y) => (y.t0 || y.t || 0) - (x.t0 || x.t || 0)).slice(0, max);
  }
  async function get(n) { if (!NAME.test(n || '')) return null; const a = await readJSON(F(n)); if (a) return { ...a, name: n }; return n === BRIEFING.name ? { ...BRIEFING, builtin: true } : null }
  async function list() {
    let names = []; try { names = (await fsp.readdir(DIR)).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5)).filter(n => NAME.test(n)) } catch {}
    if (!names.includes(BRIEFING.name)) names.unshift(BRIEFING.name);
    const items = [];
    for (const n of names) { const a = await get(n); if (!a) continue; items.push({ ...a, next: a.on ? nextRun(a) : null, runs: await runs(n) }) }
    return { items, dir: DIR };
  }
  async function save(o) {
    const old = o.name ? await get(o.name) : null;
    if (o.name && !old) return { error: 'No such automation.' };
    const r = clean(o, old); if (r.error) return r;
    const a = r.a; delete a.builtin; delete a.runs; delete a.next;
    if (!old) { let n = slug(a.title), i = 2; while (await readJSON(F(n)) || n === BRIEFING.name && !(o.template === 'briefing')) n = `${slug(a.title)}-${i++}`; a.name = n; a.created = Date.now() }
    if (o.template === 'briefing' && !old) { const b = await get(BRIEFING.name); Object.assign(a, { name: BRIEFING.name, kind: 'briefing', agent: 'si', created: b.created || Date.now() }); delete a.cwd }
    a.changed = Date.now();
    await write(a);
    const s = await scheduler.apply(a);
    return s && s.error ? { error: s.error, saved: a.name } : { ok: true, name: a.name };
  }
  async function setOn(n, on) { const a = await get(n); if (!a) return { error: 'No such automation.' }; a.on = !!on; delete a.builtin; a.changed = Date.now(); await write(a); const s = await scheduler.apply(a); return s && s.error ? s : { ok: true } }
  async function del(n) {
    const a = await get(n); if (!a) return { error: 'No such automation.' };
    const s = await scheduler.remove(n); if (s && s.error) return s;
    await fsp.rm(F(n), { force: true }); await fsp.rm(L(n), { force: true }); await fsp.rm(path.join(DIR, n + '.lock'), { force: true });
    return { ok: true };
  }
  async function runNow(n) { const a = await get(n); if (!a) return { error: 'No such automation.' }; if (a.builtin) { delete a.builtin; await write(a) } return startRun(n) }
  // a run finished: tell the desktop, if this automation should
  async function done(n, slot) {
    const a = await get(n); if (!a || !a.notify) return { ok: true };
    const r = (await runs(n)).find(x => x.slot === slot); if (!r) return { ok: true };
    if (r.st === 'done') notifier(a.kind === 'briefing' ? 'Your morning briefing is ready' : `${a.title} is done`, r.gist || '', `${n}|${slot}`);
    else if (r.st === 'ask') notifier(`${a.title} is waiting on you`, 'It stopped to ask before doing something. Open its session to answer.', `${n}|${slot}`);
    return { ok: true };
  }
  return { list, get, save, setOn, del, runNow, done, runs, DIR };
}

/* the systemd user timers. unitDir: where user units live. systemctl(args): runs `systemctl --user <args>`.
   execStart: the command line that runs si (si run <name> is appended). */
function systemd({ unitDir, systemctl, execStart }) {
  const unit = n => `si-auto-${n}`;
  // systemd reads % and $ in unit files itself, and splits on spaces: quote every word
  const word = w => `"${String(w).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/%/g, '%%').replace(/\$/g, '$$$$')}"`;
  const one = s => String(s).replace(/[\r\n]+/g, ' ').replace(/%/g, '%%');
  async function apply(a) {
    if (!a.on) { if (await fsp.access(path.join(unitDir, unit(a.name) + '.timer')).then(() => 1, () => 0)) { const r = await systemctl(['disable', '--now', unit(a.name) + '.timer']); if (r.code) return { error: `systemd: ${(r.err || r.out).trim()}` } } return { ok: true } }
    await fsp.mkdir(unitDir, { recursive: true });
    await fsp.writeFile(path.join(unitDir, unit(a.name) + '.service'), `# Written by SI for ${one(a.title)}. SI rewrites or removes it; change the automation in SI instead.
[Unit]
Description=SI: ${one(a.title)}

[Service]
Type=oneshot
ExecStart=${[...execStart, 'run', a.name].map(word).join(' ')}
# the run's session lives on in tmux after si run is done with it
KillMode=process
TimeoutStartSec=50min
`);
    await fsp.writeFile(path.join(unitDir, unit(a.name) + '.timer'), `# Written by SI for ${one(a.title)}.
[Unit]
Description=SI: ${one(a.title)}

[Timer]
OnCalendar=${onCalendar(a.schedule)}
# missed while the laptop was off: run at the next start, and si run decides whether it's still in time
Persistent=true

[Install]
WantedBy=timers.target
`);
    for (const args of [['daemon-reload'], ['enable', '--now', unit(a.name) + '.timer']]) { const r = await systemctl(args); if (r.code) return { error: `systemd: ${(r.err || r.out).trim() || 'systemctl failed'}` } }
    return { ok: true };
  }
  async function remove(n) {
    const t = path.join(unitDir, unit(n) + '.timer');
    if (await fsp.access(t).then(() => 1, () => 0)) await systemctl(['disable', '--now', unit(n) + '.timer']);
    await fsp.rm(t, { force: true }); await fsp.rm(path.join(unitDir, unit(n) + '.service'), { force: true });
    await systemctl(['daemon-reload']);
    return { ok: true };
  }
  return { apply, remove, unit };
}

module.exports = { create, systemd, onCalendar, nextRun, clean, BRIEFING, NAME };
