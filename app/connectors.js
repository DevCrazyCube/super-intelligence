// Connectors: MCP servers that SI adds to every agent at once. SI's own list is ~/.agents/connectors.json; each
// agent's settings are written with that agent's own command (claude mcp, codex mcp, gemini mcp) and read back from the
// files those commands write. SI never asks a server whether it's healthy (no `mcp list`, which starts them all), and
// never reads a token: for a sign-in it only checks that the agent keeps one under that server's name.
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');

// the official remote servers. Gmail, Calendar and Drive reach Claude Code through the Claude account instead
const KNOWN = {
  github: { n: 'GitHub', d: 'Issues, pull requests and CI runs', url: 'https://api.githubcopilot.com/mcp/' },
  sentry: { n: 'Sentry', d: 'Errors and slow spots in your apps', url: 'https://mcp.sentry.dev/mcp' },
  linear: { n: 'Linear', d: 'Issues, projects and cycles', url: 'https://mcp.linear.app/mcp' },
  slack: { n: 'Slack', d: 'Search and read messages and channels', url: 'https://mcp.slack.com/mcp' },
  supabase: { n: 'Supabase', d: 'Your databases, logs and functions', url: 'https://mcp.supabase.com/mcp' },
};
const ACCOUNT = [['gmail', 'Gmail', 'Search and read your mail, and write drafts'], ['gcal', 'Google Calendar', 'Your events and free time'], ['gdrive', 'Google Drive', 'Find and read your documents']];
const AGENTS = ['claude', 'codex', 'gemini'];
const NAME = /^[a-z0-9][a-z0-9_-]{0,39}$/;

// what each agent's command line looks like for adding, removing and signing in
const ARGS = {
  claude: { add: (n, c) => c.url ? ['mcp', 'add', '-s', 'user', '-t', 'http', n, c.url] : ['mcp', 'add', '-s', 'user', n, '--', ...c.cmd], remove: n => ['mcp', 'remove', '-s', 'user', n], login: n => ['mcp', 'login', n] },
  codex: { add: (n, c) => c.url ? ['mcp', 'add', n, '--url', c.url] : ['mcp', 'add', n, '--', ...c.cmd], remove: n => ['mcp', 'remove', n], login: n => ['mcp', 'login', n] },
  gemini: { add: (n, c) => c.url ? ['mcp', 'add', '-s', 'user', '-t', 'http', n, c.url] : ['mcp', 'add', '-s', 'user', n, c.cmd[0], ...(c.cmd.length > 1 ? ['--', ...c.cmd.slice(1)] : [])], remove: n => ['mcp', 'remove', '-s', 'user', n] },
};

const readJSON = async f => { try { return JSON.parse(await fsp.readFile(f, 'utf8')) } catch { return null } };
const keysOf = o => o && typeof o === 'object' && !Array.isArray(o) ? Object.keys(o) : [];

/* home: the folder the agents keep their settings in. exec(cmd, args): runs a command, resolving to {code, out, err}.
   which(cmd): whether it's on PATH. spawn: child_process.spawn, for the sign-ins that wait on a browser. */
function create({ home, exec, which, spawn }) {
  const LIST = path.join(home, '.agents', 'connectors.json');
  const F = {
    claude: path.join(home, '.claude.json'), claudeAuth: path.join(home, '.claude', '.credentials.json'),
    codex: path.join(home, '.codex', 'config.toml'), codexAuth: path.join(home, '.codex', '.credentials.json'),
    gemini: path.join(home, '.gemini', 'settings.json'), geminiAuth: path.join(home, '.gemini', 'mcp-oauth-tokens.json'),
  };
  // one command at a time per agent: two `claude mcp add` at once would both rewrite ~/.claude.json
  const q = {}; const queue = (ag, fn) => (q[ag] = (q[ag] || Promise.resolve()).then(fn, fn));

  async function listFile() { const j = await readJSON(LIST); return j && typeof j.connectors === 'object' ? j : { version: 1, connectors: {} } }
  async function saveList(j) { await fsp.mkdir(path.dirname(LIST), { recursive: true }); const t = LIST + '.tmp'; await fsp.writeFile(t, JSON.stringify(j, null, 2) + '\n'); await fsp.rename(t, LIST) }

  // the servers each agent has, by name, from its own settings file
  async function configured() {
    const c = await readJSON(F.claude), g = await readJSON(F.gemini);
    let toml = ''; try { toml = await fsp.readFile(F.codex, 'utf8') } catch {}
    const cx = [...toml.matchAll(/^\s*\[mcp_servers\.(?:"([^"]+)"|([A-Za-z0-9_-]+))\]\s*$/gm)].map(m => m[1] || m[2]);
    return { claude: new Set(keysOf(c && c.mcpServers)), codex: new Set(cx), gemini: new Set(keysOf(g && g.mcpServers)) };
  }
  // whether the agent keeps a sign-in under that server's name. Only names are looked at, never what's stored
  async function signedIn() {
    const out = { claude: new Set(), codex: new Set(), gemini: new Set() };
    const ca = await readJSON(F.claudeAuth);
    for (const k of keysOf(ca && ca.mcpOAuth)) { const v = ca.mcpOAuth[k]; if (v && typeof v === 'object' && v.accessToken) out.claude.add(k.split('|')[0]) }
    const xa = await readJSON(F.codexAuth); for (const k of keysOf(xa)) out.codex.add(k.split('|')[0]);
    const ga = await readJSON(F.geminiAuth);
    if (Array.isArray(ga)) for (const t of ga) { if (t && typeof t.serverName === 'string') out.gemini.add(t.serverName) } else for (const k of keysOf(ga)) out.gemini.add(k);
    return out;
  }

  async function list() {
    const [j, cf, si, tools] = await Promise.all([listFile(), configured(), signedIn(), Promise.all(AGENTS.map(a => which(a)))]);
    const have = Object.fromEntries(AGENTS.map((a, i) => [a, !!tools[i]]));
    const names = new Set([...Object.keys(j.connectors), ...AGENTS.flatMap(a => [...cf[a]]).filter(n => KNOWN[n])]);
    const items = [...names].map(n => {
      const e = j.connectors[n] || {}, k = KNOWN[n], spec = e.url || e.cmd ? e : k || {};
      const agents = {};
      for (const a of AGENTS) {
        if (!have[a]) { agents[a] = 'na'; continue }
        if (!cf[a].has(n)) { agents[a] = 'off'; continue }
        // a server started by a command needs no sign-in; a web one does, unless the agent keeps one or SI saw it succeed
        agents[a] = !spec.url || si[a].has(n) || (e.signed && e.signed[a]) ? 'on' : 'in';
      }
      const outside = !j.connectors[n] ? AGENTS.filter(a => cf[a].has(n)) : [];
      return { key: n, n: k ? k.n : e.title || n, d: k ? k.d : e.url || (e.cmd || []).join(' '), url: spec.url || null, cmd: spec.cmd || null, custom: !k, agents, outside };
    }).sort((a, b) => (KNOWN[a.key] ? 0 : 1) - (KNOWN[b.key] ? 0 : 1) || a.n.localeCompare(b.n));
    const more = Object.entries(KNOWN).filter(([n]) => !names.has(n)).map(([key, k]) => ({ key, n: k.n, d: k.d }));
    return { tools: have, items, more, account: ACCOUNT.map(([key, n, d]) => ({ key, n, d })) };
  }

  const runCli = (ag, args) => queue(ag, () => exec(ag, args, { timeout: 60000 }));
  const fail = (ag, r) => ((r.err || r.out || '').trim().split('\n').pop() || `${ag} mcp exited with ${r.code}`).slice(0, 300);

  // add a server to the agents given. spec: a known key, or {name, title, url} or {name, title, cmd: [...]}
  async function add(spec, agents) {
    let n, c;
    if (typeof spec === 'string') { if (!KNOWN[spec]) return { error: 'Unknown connector.' }; n = spec; c = { url: KNOWN[spec].url } }
    else {
      n = String(spec && spec.name || '').toLowerCase(); if (!NAME.test(n)) return { error: 'Give it a short name: letters, numbers and dashes.' };
      if (spec.url) { let u; try { u = new URL(spec.url) } catch { return { error: "That isn't a web address." } } if (!/^https?:$/.test(u.protocol)) return { error: 'The address has to start with https://.' }; c = { url: u.href } }
      else if (Array.isArray(spec.cmd) && spec.cmd.length && spec.cmd.every(x => typeof x === 'string' && x.length < 400)) c = { cmd: spec.cmd };
      else return { error: 'Give a web address or a command.' };
      c.title = String(spec.title || n).slice(0, 60);
    }
    const j = await listFile(), cf = await configured(), errs = [];
    for (const a of (agents || []).filter(x => AGENTS.includes(x))) {
      if (cf[a].has(n)) continue;
      if (!ARGS[a]) continue;
      const r = await runCli(a, ARGS[a].add(n, c)); if (r.code) errs.push(`${a}: ${fail(a, r)}`);
    }
    j.connectors[n] = { ...(j.connectors[n] || {}), ...c, added: (j.connectors[n] || {}).added || Date.now() };
    await saveList(j);
    return errs.length ? { error: errs.join('\n'), partial: true } : { ok: true };
  }

  // one agent on or off for a server SI knows
  async function set(n, ag, on) {
    if (!AGENTS.includes(ag) || !NAME.test(n || '')) return { error: 'Bad connector.' };
    const j = await listFile(), e = j.connectors[n] || (KNOWN[n] ? { url: KNOWN[n].url } : null);
    if (!e) return { error: 'SI doesn’t know that connector.' };
    if (on) { const r = await runCli(ag, ARGS[ag].add(n, e)); if (r.code) return { error: fail(ag, r) } }
    else { const r = await runCli(ag, ARGS[ag].remove(n)); if (r.code) return { error: fail(ag, r) }; if (e.signed) delete e.signed[ag] }
    j.connectors[n] = { ...e, added: e.added || Date.now() }; await saveList(j);
    return { ok: true };
  }

  // take a server away from every agent that has it, and off SI's list
  async function remove(n) {
    if (!NAME.test(n || '')) return { error: 'Bad connector.' };
    const cf = await configured(), errs = [];
    for (const a of AGENTS) if (cf[a].has(n)) { const r = await runCli(a, ARGS[a].remove(n)); if (r.code) errs.push(`${a}: ${fail(a, r)}`) }
    const j = await listFile(); delete j.connectors[n]; await saveList(j);
    return errs.length ? { error: errs.join('\n') } : { ok: true };
  }

  // sign-ins that wait on the browser: the agent's own command, started only when you click Sign in
  const LOGINS = new Map();
  function signIn(n, ag, onEvent) {
    if (!NAME.test(n || '') || !(ag === 'claude' || ag === 'codex')) return { error: 'Bad sign-in.' };
    const k = n + '/' + ag; if (LOGINS.has(k)) return { ok: true, already: true };
    let child; try { child = spawn(ag, ARGS[ag].login(n), { stdio: ['ignore', 'pipe', 'pipe'] }) } catch (e) { return { error: e.message } }
    let out = '', url = null, done = false;
    const look = b => { out = (out + b).slice(-20000); const m = !url && /https:\/\/[^\s"'<>]+/.exec(out); if (m) { url = m[0]; onEvent({ key: n, agent: ag, state: 'url', url }) } };
    child.stdout.on('data', look); child.stderr.on('data', look);
    const timer = setTimeout(() => { if (!done) child.kill('SIGTERM') }, 10 * 60000);
    const end = async (code, why) => {
      if (done) return; done = true; clearTimeout(timer); LOGINS.delete(k);
      if (code === 0) { const j = await listFile(); const e = j.connectors[n] || (KNOWN[n] ? { url: KNOWN[n].url } : {}); e.signed = { ...(e.signed || {}), [ag]: Date.now() }; j.connectors[n] = e; await saveList(j) }
      onEvent({ key: n, agent: ag, state: code === 0 ? 'done' : 'failed', why: code === 0 ? '' : why || (out.trim().split('\n').pop() || '').slice(0, 200) });
    };
    child.on('error', e => end(1, e.message)); child.on('close', c => end(c, ''));
    LOGINS.set(k, child); onEvent({ key: n, agent: ag, state: 'waiting' });
    return { ok: true };
  }
  function cancel(n, ag) { const c = LOGINS.get(n + '/' + ag); if (c) c.kill('SIGTERM'); return { ok: true } }
  // Gemini has no sign-in command: SI runs /mcp auth inside Gemini, and only marks it signed once Gemini keeps a token
  async function geminiSigned(n) { return (await signedIn()).gemini.has(n) }

  return { list, add, set, remove, signIn, cancel, geminiSigned, files: F, LIST };
}

module.exports = { create, KNOWN, AGENTS, ARGS };
