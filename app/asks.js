/* Agents asking each other: si ask --to <session> and si ask --agent claude|codex. An agent asks when it wants to,
   never as a routine step: SI only carries the question and brings back the answer.

   An ask to a running session goes in the way the chat's messages do (ui/pend.js and tmux:send in main.js): one at a
   time, queued behind the agent's work, never into a question it's showing. A fresh agent is a new session in SI,
   read-only, with the question as its first prompt. Either way the asked agent reads one framing line first, then the
   question; ui/ask.js reads the line back, so the chat shows who asked instead.

   The answer is what the asked agent writes after the question, until it goes quiet: no question on its screen, no
   "esc to interrupt" (Claude Code and Codex show it while they work), its conversation unwritten for a moment, and its
   last message one of its own.

   No Electron here, so it's checked in plain Node (scripts/shots/ask_unit.mjs); main.js passes what it needs:
   ui (the window's answer to a control request), transcript (a session's conversation: the file the window reads, or
   the one it would), capture (a tmux pane), mtime. */
const { askOf } = require('./input');

const HELPERS = 3;            // fresh helpers running at once, across SI
const STALE = 30 * 60e3;      // an ask open longer than this no longer counts as waiting
const SLACK = 1500;           // a copy written before the ask began is an earlier message with the same words
const QUIET = 2500;           // the conversation unwritten this long, and the agent idle on screen: it's done
const WAIT = 540;             // si ask --wait: at most nine minutes, under Claude Code's ten-minute Bash limit
const KEEP = 200;
const WORKING = /esc to interrupt/i;
const norm = t => String(t || '').replace(/\s+/g, ' ').trim();
// a helper in plan mode asking to leave it has finished its turn (ui/ask.js planEnd)
const planEnd = a => !!a && ((a.opts || []).some(o => /keep planning/i.test(o.label || '')) || /ready to code\?|exit plan mode/i.test(a.q || ''));
const clean = t => String(t || '').replace(/["\]\r\n]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);

// the line the asked agent reads before the question: who asked, that it's an agent and not the user, that the reply
// goes back by itself, and to answer rather than act. ui/ask.js parses it
function frame(from, q) {
  const who = from ? `: "${clean(from.title) || 'a session'}"${from.project ? ` in ${clean(from.project)}` : ''} (SI session ${from.id})` : ', in a terminal';
  return `[Question from another agent, not the user${who}. Your reply goes back to it automatically. Answer it; don't change files or run things for it unless your own task needs that.]\n${String(q).trim()}`;
}

function create({ ui, transcript, capture, mtime, now = Date.now, test = false }) {
  const ASKS = new Map();
  const newId = () => { for (;;) { const id = 'a' + Math.random().toString(36).slice(2, 6); if (id.length === 5 && !ASKS.has(id)) return id } };
  const keep = a => { ASKS.set(a.id, a); if (ASKS.size > KEEP) for (const [k, x] of ASKS) { if (x.done || now() - x.at > STALE) { ASKS.delete(k); if (ASKS.size <= KEEP) break } } };
  // how long si ask --wait waits; a test run may say (SI_SHOT), so a check can see it run out
  const waitFor = req => test && +req.wait_s > 0 ? +req.wait_s : WAIT;

  // the asker: the session the command ran in (SI_SESSION), by its id only; anything else is a terminal
  async function asker(id) {
    if (!id) return null;
    const i = await ui({ cmd: 'info', id: String(id), exact: true });
    return i && !i.error ? { id: i.id, title: i.title, project: i.project || '', cwd: i.cwd || '', helper: !!i.askedBy } : null;
  }

  // is x waiting on y, directly or through others? Only asks still open count; each is looked at again first
  async function waits(x, y) {
    for (const a of [...ASKS.values()]) if (!a.done && now() - a.at < STALE) await status(a.id).catch(() => null);
    const open = [...ASKS.values()].filter(a => !a.done && a.from && now() - a.at < STALE), seen = new Set([x]);
    for (let cur = [x]; cur.length;) {
      const next = [];
      for (const n of cur) for (const a of open) if (a.from.id === n && !seen.has(a.to.id)) { if (a.to.id === y) return true; seen.add(a.to.id); next.push(a.to.id) }
      cur = next;
    }
    return false;
  }

  async function start(req) {
    const q = String(req.text || '').trim();
    if (!q) return { error: 'si ask: give the question.' };
    if (q.length > 20000) return { error: 'That question is too long to send. Keep it under 20,000 characters.' };
    const from = await asker(req.from);
    return req.agent ? fresh(req, q, from) : toSession(req, q, from);
  }

  async function toSession(req, q, from) {
    const t = await ui({ cmd: 'info', id: String(req.to) });
    if (!t || t.error) return { error: `No session matches ${req.to}. See them with si status.` };
    if (from && t.id === from.id) return { error: "You can't ask yourself." };
    if (t.id === 'main') return { error: "That's SI itself. Ask it with si ask <question>, without --to." };
    if (t.ag === 'shell') return { error: `${t.title} is a shell, so it can't answer. See what it shows with si peek ${t.id}.` };
    if (t.ag !== 'claude' && t.ag !== 'codex') return { error: `${t.title} runs an agent whose answers SI can't read. See what it shows with si peek ${t.id}.` };
    if (t.ended) return { error: `${t.title} has ended. Ask a running session, or a fresh agent with --agent.` };
    if (from && await waits(t.id, from.id)) return { error: `${t.title} is waiting on your answer; answer it first.` };
    const id = newId(), text = frame(from, q), at = now();
    const r = await ui({ cmd: 'asksend', id: t.id, text, ask: id });
    if (!r || r.error) return r || { error: "SI couldn't send it." };
    keep({ id, at, from, to: { id: t.id, title: t.title }, fresh: false, q, text, done: false });
    return { ok: true, ask: id, to: t.title, session: t.id, wait: waitFor(req) };
  }

  async function fresh(req, q, from) {
    const ag = String(req.agent).toLowerCase();
    // Gemini CLI has a read-only mode (--approval-mode plan), but SI can't read its conversation, so no answer would come back
    if (ag === 'gemini') return { error: "SI can't read Gemini CLI's answers, so it can't start one to ask. Use --agent claude or --agent codex." };
    if (ag !== 'claude' && ag !== 'codex') return { error: 'si ask: --agent is claude or codex.' };
    if (from && from.helper) return { error: "You're a helper another agent started, so you can't start helpers of your own. You can still ask a running session with --to." };
    const st = await ui({ cmd: 'status' }); if (!st || st.error) return st || { error: "SI didn't answer." };
    const live = (st.sessions || []).filter(s => s.asked_by && s.state !== 'Done');
    if (live.length >= HELPERS) return { error: `${live.length} helpers are running already: ${live.map(s => s.title).join(', ')}. Ask one of them with --to, or ask the user to end one.` };
    const id = newId(), text = frame(from, q), at = now();
    // in the asker's folder unless it said another; SI's own agent works in a folder of its own, so its helpers start home
    const where = String(req.project || (from ? (from.id === 'main' ? '' : from.cwd) : req.cwd) || '');
    // like: the asker's own project and folder, when it gave none (a worktree's folder, say)
    const like = !req.project && from && from.id !== 'main' ? from.id : null;
    const r = await ui({ cmd: 'askstart', agent: ag, where, like, text, question: q, from: from ? { id: from.id, title: from.title } : null, ask: id });
    if (!r || r.error) return r || { error: "SI couldn't start it." };
    keep({ id, at, from, to: { id: r.id, title: r.title }, fresh: true, q, text, done: false });
    return { ok: true, ask: id, to: r.title, session: r.id, project: r.project, agent: ag, fresh: true, wait: waitFor(req) };
  }

  // the question's copy in the asked agent's conversation, written after the ask began
  function copyAt(msgs, a) {
    const k = norm(a.text), head = k.slice(0, 160), tail = norm(a.q).slice(-60);
    return msgs.findIndex(m => m.r === 'u' && (!m.t || m.t >= a.at - SLACK) && (norm(m.x) === k || (norm(m.x).startsWith(head) && norm(m.x).endsWith(tail))));
  }

  // where an ask is: on its way (sending, held behind a question, queued, unsent in the input line), asked, being
  // answered, waiting on the user, answered (messages) or failed (error)
  async function status(id, req = {}) {
    const a = ASKS.get(id);
    if (!a) return { error: `There's no ask ${id}. SI forgets asks when it restarts; read the reply with si transcript <session>.` };
    if (a.done) return { ...a.res, wait: waitFor(req) };
    const t = await ui({ cmd: 'info', id: a.to.id, exact: true, ask: a.id });
    const base = { ask: a.id, to: (t && t.title) || a.to.title, session: a.to.id, wait: waitFor(req) };
    const end = res => { a.done = true; a.res = { ...base, ...res }; delete a.res.wait; return { ...a.res, wait: base.wait } };
    if (!t || t.error) return end({ state: 'failed', error: `${a.to.title} isn't in SI any more, so it can't answer.` });
    const r = await transcript(t);
    const msgs = (r && r.msgs) || [], k = copyAt(msgs, a);
    if (k < 0) {
      const p = t.pend;
      if (p && p.state === 'notsent') return end({ state: 'failed', error: `It didn't reach ${t.title}. ${p.err || ''}`.trim() });
      if (t.ended) return end({ state: 'failed', error: `${t.title} ended before it got the question.` });
      const s = !p ? 'sending' : p.state === 'held' ? 'held' : p.state === 'queued' ? 'queued' : /back|left/.test(p.state) ? 'unsent' : 'sending';
      return { ...base, state: s };
    }
    const after = msgs.slice(k + 1).filter(m => m.r !== 'w'), said = after.map(m => m.r === 'a' ? m.x : null).filter(Boolean), last = after[after.length - 1];
    if (t.ended) return said.length ? end({ state: 'answered', messages: said }) : end({ state: 'failed', error: `${t.title} ended before it answered.` });
    const scr = t.tmux ? await capture(t.tmux) : null, m = scr ? askOf(scr) : null, menu = m && !(t.askedBy && planEnd(m)) ? m : null;
    const busy = scr != null && WORKING.test(String(scr).split('\n').filter(l => l.trim()).slice(-8).join('\n'));
    const quiet = r && r.file ? now() - (await mtime(r.file)) >= QUIET : true;
    if (said.length && last && (last.r === 'a' || last.r === 'n') && !menu && !busy && quiet) return end({ state: 'answered', messages: said });
    return { ...base, state: menu ? 'waiting' : said.length ? 'answering' : 'asked', messages: said };
  }

  return { start, status, waits, list: () => [...ASKS.values()] };
}

module.exports = { create, frame, planEnd, HELPERS, WAIT };
