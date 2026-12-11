// What an agent opens, for the Browser tab: claude.ai artifacts and Claude Docs it publishes, local pages it prints
// (http://localhost:PORT), and .html files it writes in its project. No Electron in here, so it runs under plain node
// for its checks (scripts/shots/pages_unit.mjs).
//
// see() reads one parsed transcript line, Claude Code's or Codex's, and hands each page it finds to push() as a chat
// message {r:'w', k, u, t, v}: k is artifact, doc, local or file; u the address; t a title; v the version, so a new
// version of the same page can be told from a repeat. main.js calls it from the chat's own parser, so a View row sits
// where the page happened, and from watch(), which follows every session's transcript as it grows, so a page made in a
// session you aren't looking at still marks its Browser tab.
'use strict';
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const { pathToFileURL } = require('url');

// the claude.ai artifact server's tools that make or change one, and the Claude Docs connector's; Claude Code names an
// MCP tool mcp__<server>__<tool>, and other agents spell the separators their own way
const ART = /(?:^|[._])claude[-_]artifacts(?:__|\.|\/)(publish_version|publish_files|edit_version|create_from_type)$/;
const DOCS = /(?:^|[._])claude_ai_Claude_Docs(?:__|\.|\/)(batch|update|create)$/i;
// their other tools (read, list, guide, comments) only look: a link in what they return isn't something being made
const QUIET = /(?:^|[._])(claude[-_]artifacts|claude_ai_Claude_Docs)(?:__|\.|\/)/i;
// tools that write a file, and commands whose output can carry a server's address
const WRITE = /^(Write|Edit|MultiEdit|NotebookEdit|write_file|replace|edit_file|create_file)$/;
const SHELL = /^(Bash|BashOutput|shell|exec_command|local_shell|write_stdin|container\.exec|run_shell_command)$/;
const CLAUDE_URL = /https:\/\/claude\.ai\/artifact\/[A-Za-z0-9_-]{6,}/g;
const LOCAL = /\bhttps?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(?::\d{2,5})?(?:\/[^\s"'`<>()[\]{}\\|^]*)?/gi;
const HTML = /\.html?$/i;

const ctx = () => ({ ids: new Map(), docs: new Map(), titles: new Map(), seen: new Set(), lastDoc: null, cwd: null });
const str = v => typeof v === 'string' && v.trim() ? v.trim().slice(0, 140) : '';
const resText = c => typeof c === 'string' ? c : Array.isArray(c) ? c.map(b => b && b.type === 'text' ? b.text : '').join('\n') : '';

// a JSON object in a tool's result, after any notice the server put in front of it
function jsonIn(text) {
  const t = String(text || ''), i = t.indexOf('{');
  if (i < 0) return null;
  try { const j = JSON.parse(t.slice(i)); return j && typeof j === 'object' ? j : null } catch { return null }
}
const httpOk = u => { try { const x = new URL(u); return x.protocol === 'https:' || x.protocol === 'http:' } catch { return false } };
// the page's address in a result: its "url", at the top or inside (a Docs container's), else a claude.ai link in the text
function urlIn(j, t, d = 0) {
  if (d === 0) { const u = urlIn(j, t, 1); return u || (String(t).match(CLAUDE_URL) || [])[0] || '' }
  if (!j || typeof j !== 'object' || d > 4) return '';
  if (typeof j.url === 'string' && httpOk(j.url)) return j.url;
  for (const v of Object.values(j)) if (v && typeof v === 'object') { const u = urlIn(v, t, d + 1); if (u) return u }
  return '';
}

// a local address as a browser can open it: 0.0.0.0 means every interface, which Chromium won't load; trailing
// punctuation belongs to the sentence
function localOf(raw) {
  let u = raw.replace(/[.,;:!?'"]+$/, '');
  try {
    const x = new URL(u);
    if (x.hostname === '0.0.0.0') x.hostname = '127.0.0.1';
    return x.href;
  } catch { return null }
}
function localTitle(u) { try { const x = new URL(u); return x.host + (x.pathname !== '/' ? x.pathname : '') } catch { return u } }

function locals(text, c, push) {
  const t = String(text || ''); if (!/localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]/i.test(t)) return;
  for (const m of t.matchAll(LOCAL)) {
    const u = localOf(m[0]); if (!u || c.seen.has(u)) continue;
    c.seen.add(u); push({ r: 'w', k: 'local', u, t: localTitle(u) });
  }
}

function filePage(f, c) {
  if (typeof f !== 'string' || !HTML.test(f)) return null;
  const abs = path.isAbsolute(f) ? f : c.cwd ? path.resolve(c.cwd, f) : null;
  return abs ? { k: 'file', f: path.normalize(abs) } : null;
}
// Codex writes files with a patch: its added and changed .html files
function patched(text) {
  const out = []; for (const m of String(text || '').matchAll(/^\*\*\* (?:Add|Update) File: (.+?)\s*$/gm)) if (HTML.test(m[1])) out.push(m[1]);
  return out;
}

function use(id, name, input, c, cwd) {
  if (!id || typeof name !== 'string') return;
  input = input && typeof input === 'object' ? input : {};
  let info = null;
  if (ART.test(name)) info = { k: 'artifact', t: str(input.title), slug: str(input.slug) };
  else if (DOCS.test(name)) {
    const k = input.container && typeof input.container === 'object' ? input.container : {};
    info = { k: 'doc', t: str(k.create && (k.create.name || k.create.title)) || str(input.title) || str(input.name), cid: str(k.id) };
  } else if (QUIET.test(name)) info = { quiet: 1 };
  else if (WRITE.test(name)) { if (cwd && !c.cwd) c.cwd = cwd; info = filePage(input.file_path || input.path || input.notebook_path, c) }
  else if (name === 'apply_patch') {
    const raw = input.input || input.patch || (Array.isArray(input.command) ? input.command.join('\n') : input.command) || '';
    const f = patched(raw).map(x => filePage(x, c)).filter(Boolean)[0]; info = f || null;
  } else if (SHELL.test(name)) {
    // Codex's older way to patch: apply_patch run as a command
    const cmd = Array.isArray(input.command) ? input.command.join('\n') : String(input.command || input.cmd || '');
    const f = /\bapply_patch\b/.test(cmd) ? patched(cmd).map(x => filePage(x, c)).filter(Boolean)[0] : null;
    info = f || { sh: 1 };
  }
  if (!info) return;
  c.ids.set(id, info);
  // a tool that never answered: forget the oldest
  if (c.ids.size > 400) c.ids.delete(c.ids.keys().next().value);
}

function result(id, text, bad, c, push) {
  const info = c.ids.get(id); if (info) c.ids.delete(id);
  if (info && info.quiet) return;
  if (bad) return;
  const t = String(text || '');
  if (info && info.k === 'artifact') {
    const j = jsonIn(t) || {}, u = urlIn(j, t);
    if (!u) return;
    const title = info.t || c.titles.get(u) || 'Artifact'; c.titles.set(u, title);
    push({ r: 'w', k: 'artifact', u, t: title, v: String(j.version || j.seq || id) });
    return;
  }
  if (info && info.k === 'doc') {
    const j = jsonIn(t) || {};
    let u = urlIn(j, t);
    const known = (info.cid && c.docs.get(info.cid)) || c.lastDoc;
    if (!u && known) u = known.u;
    if (!u) return;
    const title = info.t || c.titles.get(u) || (known && known.u === u && known.t) || 'Claude Doc'; c.titles.set(u, title);
    const page = { u, t: title }; c.lastDoc = page;
    if (info.cid) c.docs.set(info.cid, page);
    // a new doc's id, which the edits that follow name it by
    for (const m of t.matchAll(/"(?:minted|id)"\s*:\s*"([\w-]{6,})"/g)) if (!c.docs.has(m[1])) c.docs.set(m[1], page);
    const rev = j.rev ?? (Array.isArray(j.acks) ? (j.acks.find(a => a && a.rev != null) || {}).rev : undefined);
    push({ r: 'w', k: 'doc', u, t: title, v: String(rev ?? id) });
    return;
  }
  if (info && info.k === 'file') { push({ r: 'w', k: 'file', u: pathToFileURL(info.f).href, t: path.basename(info.f), v: String(id) }); return }
  if (info && info.sh) locals(t, c, push);
  // any other tool that came back with one artifact's link
  if (!info) {
    const us = [...new Set(t.match(CLAUDE_URL) || [])];
    if (us.length === 1 && !c.seen.has(us[0])) { c.seen.add(us[0]); push({ r: 'w', k: 'artifact', u: us[0], t: c.titles.get(us[0]) || 'Artifact' }) }
  }
}

// one transcript line, already parsed
function see(agent, o, c, push) {
  if (!o || typeof o !== 'object') return;
  if (agent === 'claude') {
    if (o.isMeta || o.isSidechain) return;
    const cont = o.message && o.message.content;
    if (!Array.isArray(cont)) return;
    if (o.type === 'assistant') {
      for (const b of cont) {
        if (!b) continue;
        if (b.type === 'text') locals(b.text, c, push);
        else if (b.type === 'tool_use') use(b.id, b.name, b.input, c, o.cwd);
      }
    } else if (o.type === 'user') {
      for (const b of cont) if (b && b.type === 'tool_result') result(b.tool_use_id, resText(b.content), !!b.is_error, c, push);
    }
    return;
  }
  if (agent !== 'codex') return;
  const p = o.payload || {};
  if ((o.type === 'session_meta' || o.type === 'turn_context') && typeof p.cwd === 'string') { c.cwd = p.cwd; return }
  if (o.type !== 'response_item') return;
  if (p.type === 'message') { if (p.role === 'assistant') locals((p.content || []).map(b => (b && b.text) || '').join('\n'), c, push); return }
  if (p.type === 'function_call' || p.type === 'custom_tool_call' || p.type === 'local_shell_call') {
    const raw = p.arguments || p.input || '';
    let input; try { input = JSON.parse(raw || '{}') } catch { input = { command: raw } }
    if (p.action && p.action.command) input = { command: p.action.command };
    use(p.call_id, p.name || 'shell', input, c);
    return;
  }
  if (p.type === 'function_call_output' || p.type === 'custom_tool_call_output') {
    let out = p.output, code = 0;
    if (out && typeof out === 'object') out = out.content || out.output || '';
    try { const j = JSON.parse(out); if (j && typeof j === 'object' && 'output' in j) { out = j.output; code = j.metadata ? j.metadata.exit_code : 0 } } catch { }
    result(p.call_id, String(out ?? ''), !!code, c, push);
  }
}

// local addresses on a terminal's screen (any agent, Gemini included, and shells)
function screenUrls(text) {
  const out = [], t = String(text || '');
  if (!/localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]/i.test(t)) return out;
  for (const m of t.matchAll(LOCAL)) { const u = localOf(m[0]); if (u && !out.includes(u)) out.push(u) }
  return out.slice(-8);
}

/* the watcher: every session's transcript, followed from where it ended when SI first saw it (a session SI has just
   started, from its first line), reading only what was appended, and keeping nothing of it but the tools it waits on. */
function watcher({ resolve, send, every = 2000 }) {
  const W = new Map(); let timer = null, busy = false;
  const KEY = /claude[-_]artifacts|Claude_Docs|claude\.ai\/|localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]|\.html?\b/i, RID = /"(?:tool_use_id|call_id)":"([^"]{4,80})"/g;
  function set(list) {
    const want = new Map();
    for (const x of Array.isArray(list) ? list.slice(0, 80) : []) {
      if (!x || typeof x.id !== 'string' || !/^[\w.-]{1,64}$/.test(x.id) || (x.agent !== 'claude' && x.agent !== 'codex') || typeof x.cwd !== 'string' || !path.isAbsolute(x.cwd)) continue;
      want.set(x.id, { agent: x.agent, cwd: x.cwd, since: +x.since || 0, sid: typeof x.sid === 'string' && /^[\w-]{8,}$/.test(x.sid) ? x.sid : null });
    }
    for (const id of [...W.keys()]) if (!want.has(id)) W.delete(id);
    for (const [id, o] of want) {
      const w = W.get(id);
      if (!w || w.agent !== o.agent || w.cwd !== o.cwd) W.set(id, { ...o, file: null, off: 0, rest: '', c: ctx(), tries: 0 });
      else if (o.sid && o.sid !== w.sid) { Object.assign(w, o, { file: null, off: 0, rest: '', c: ctx(), tries: 0 }) }
    }
    kick(W.size ? 300 : -1);
  }
  function kick(ms) { clearTimeout(timer); timer = ms < 0 ? null : setTimeout(poll, ms) }
  async function poll() {
    timer = null; if (busy) return kick(every); busy = true;
    try { for (const [id, w] of W) { try { await follow(id, w) } catch { } } } finally { busy = false }
    if (W.size) kick(every);
  }
  async function follow(id, w) {
    if (!w.file) {
      const f = await resolve(w.agent, w.cwd, w.since, w.sid); w.tries++;
      if (!f) return;
      // there before SI looked: what's in it already happened; found later: all of it is new
      const st = await fsp.stat(f).catch(() => null); if (!st) return;
      w.file = f; w.off = w.tries === 1 ? st.size : 0; w.c.cwd = w.agent === 'claude' ? w.cwd : null;
      if (w.tries === 1) return;
    }
    const st = await fsp.stat(w.file).catch(() => null); if (!st) { w.file = null; return }
    if (st.size < w.off) { w.off = 0; w.rest = '' }
    if (st.size === w.off) return;
    const fh = await fsp.open(w.file, 'r');
    try {
      const want = Math.min(st.size - w.off, 4 << 20), buf = Buffer.allocUnsafe(want);
      const { bytesRead } = await fh.read(buf, 0, want, w.off); w.off += bytesRead;
      const parts = (w.rest + buf.subarray(0, bytesRead).toString('utf8')).split('\n'); w.rest = parts.pop();
      if (w.rest.length > 8 << 20) w.rest = '';
      for (let l of parts) {
        if (!l) continue;
        // a long line is a tool's big answer or an image: read only one that names a page, or answers a tool it waits on
        if (l.length > 65536) {
          const h = l.slice(0, 65536);
          if (!KEY.test(h) && ![...h.matchAll(RID)].some(m => w.c.ids.has(m[1]))) continue;
          l = l.replace(/"data":"[A-Za-z0-9+\/=]{4096,}"/g, '"data":""');
        }
        let o; try { o = JSON.parse(l) } catch { continue }
        see(w.agent, o, w.c, p => send(id, p));
      }
    } finally { await fh.close() }
    if (st.size > w.off) kick(50);
  }
  return { set, poll, size: () => W.size };
}

module.exports = { see, ctx, screenUrls, watcher, localOf };
