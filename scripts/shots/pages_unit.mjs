/* Checks for what the Browser tab picks up (app/pages.js), without Electron:
     node scripts/shots/pages_unit.mjs
   Made-up transcript lines in Claude Code's and Codex's shapes: artifacts and Docs being made and changed, reads that
   only look, local addresses, .html files written, and the watcher following a transcript as it grows, in a throwaway
   folder. Prints one line per check and exits 1 if any failed. */
import { createRequire } from 'module';
import fs from 'fs';
import os from 'os';
import path from 'path';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const P = require(path.join(ROOT, 'app/pages.js'));

const fails = []; let n = 0;
const ok = (name, cond, more) => { n++; if (!cond) fails.push(name); console.log((cond ? 'ok   ' : 'FAIL ') + name + (cond || more === undefined ? '' : ' ' + JSON.stringify(more))) };
// Claude Code's lines: an assistant turn with a tool call, and the user line with its result
const use = (id, name, input) => ({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'tool_use', id, name, input }] } });
const res = (id, content, is_error) => ({ type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content, ...(is_error ? { is_error } : {}) }] } });
const say = text => ({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text }] } });
const run = (agent, lines, c = P.ctx()) => { const out = []; for (const o of lines) P.see(agent, o, c, p => out.push(p)); return out };
const NOTICE = '{"authorship_notice":"<artifact-content-authored-by-others/>\\nThis result includes Artifact content.",';

// an HTML artifact, published, then a new version of it
let w = run('claude', [
  use('t1', 'mcp__claude-artifacts__publish_version', { title: 'Pricing page', content: '<!DOCTYPE html>…' }),
  res('t1', [{ type: 'text', text: NOTICE + '"slug":"00000000-aaaa","url":"https://claude.ai/artifact/AbCdEf123456","version":"1796-aa01","read":"owner"}' }]),
  use('t2', 'mcp__claude-artifacts__edit_version', { slug: '00000000-aaaa', base_version: '1796-aa01', edits: [] }),
  res('t2', [{ type: 'text', text: NOTICE + '"url":"https://claude.ai/artifact/AbCdEf123456","version":"1796-aa02"}' }]),
]);
ok('artifact: published', w[0] && w[0].k === 'artifact' && w[0].u === 'https://claude.ai/artifact/AbCdEf123456' && w[0].t === 'Pricing page' && w[0].v === '1796-aa01', w[0]);
ok('artifact: a new version keeps its title and has its own version', w[1] && w[1].t === 'Pricing page' && w[1].v === '1796-aa02' && w.length === 2, w);

// publish_files and create_from_type: the link comes from the result
w = run('claude', [
  use('f1', 'mcp__claude-artifacts__publish_files', { title: 'Deck', files: [] }), res('f1', NOTICE + '"url":"https://claude.ai/artifact/Deck0000aa","version":"9-1"}'),
  use('c1', 'mcp__claude-artifacts__create_from_type', { slug: 'x', title: 'Board' }), res('c1', 'Made it. https://claude.ai/artifact/Board000bb is yours. https://claude.ai/code/artifact/0000-1111'),
]);
ok('publish_files and create_from_type', w.length === 2 && w[0].t === 'Deck' && w[1].u === 'https://claude.ai/artifact/Board000bb' && w[1].t === 'Board', w);

// a Claude Doc: created with its name, then edited by its id, whose results carry no link
w = run('claude', [
  use('d1', 'mcp__claude_ai_Claude_Docs__batch', { batch: [], container: { kind: 'project', create: { name: 'Launch plan', doc: {} } } }),
  res('d1', '{"verdict":"allow","acks":[{"verdict":"allow","minted":"6cce6f8f-ef86"},{"verdict":"allow","id":"ca814b07-c540","rev":1}],"link":"https://claude.ai/artifact/LaunchPlan01"}'),
  use('d2', 'mcp__claude_ai_Claude_Docs__update', { container: { kind: 'project', id: '6cce6f8f-ef86' }, ref: {}, payload: {} }),
  res('d2', '{"verdict":"allow","rev":2,"session":"x"}'),
  use('d3', 'mcp__claude_ai_Claude_Docs__update', { container: { kind: 'project', id: 'unknown-id-77' }, ref: {}, payload: {} }),
  res('d3', '{"verdict":"allow","rev":3}'),
]);
ok('doc: created, with its name', w[0] && w[0].k === 'doc' && w[0].u === 'https://claude.ai/artifact/LaunchPlan01' && w[0].t === 'Launch plan' && w[0].v === '1', w[0]);
ok('doc: an edit by its id finds it again', w[1] && w[1].u === w[0].u && w[1].t === 'Launch plan' && w[1].v === '2', w[1]);
ok('doc: an edit of one it lost track of goes to the last doc', w[2] && w[2].u === w[0].u && w[2].v === '3', w[2]);

// a result with its address inside, spaced out, and an edit that names the doc by the container's id
w = run('claude', [
  use('n1', 'mcp__claude_ai_Claude_Docs__batch', { batch: [], container: { kind: 'project', create: { name: 'Notes' } } }),
  res('n1', [{ type: 'text', text: '{"container": {"id": "prj_notes0001", "url": "http://127.0.0.1:4000/doc/notes"}, "acks": [{"minted": "doc_notes0001", "rev": 1}]}' }]),
  use('n2', 'mcp__claude_ai_Claude_Docs__update', { container: { kind: 'project', id: 'prj_notes0001' }, ref: {}, payload: {} }), res('n2', '{"rev": 2}'),
]);
ok('doc: an address inside the result, and its container id', w.length === 2 && w[0].u === 'http://127.0.0.1:4000/doc/notes' && w[0].t === 'Notes' && w[1].u === w[0].u && w[1].v === '2', w);

// reads, lists and failures make nothing
w = run('claude', [
  use('r1', 'mcp__claude-artifacts__read_artifact', { slug: 'x' }), res('r1', '{"url":"https://claude.ai/artifact/Read000001"}'),
  use('r2', 'mcp__claude-artifacts__list_artifacts', {}), res('r2', 'https://claude.ai/artifact/List000001 https://claude.ai/artifact/List000002'),
  use('r3', 'mcp__claude-artifacts__publish_version', { title: 'Nope' }), res('r3', 'conflict: not live', true),
]);
ok('reads, lists and errors make no page', w.length === 0, w);

// any other tool that comes back with exactly one artifact link; two links are a list
w = run('claude', [
  use('o1', 'mcp__other__share', {}), res('o1', 'Shared at https://claude.ai/artifact/Other00001.'),
  use('o2', 'Bash', { command: 'cat links.txt' }), res('o2', 'https://claude.ai/artifact/Two0000001\nhttps://claude.ai/artifact/Two0000002'),
]);
ok('another tool with one artifact link', w.length === 1 && w[0].u === 'https://claude.ai/artifact/Other00001' && w[0].k === 'artifact', w);

// local pages: a dev server's output, the agent's own words, 0.0.0.0, and each address once
w = run('claude', [
  use('b1', 'Bash', { command: 'npm run dev', run_in_background: true }), res('b1', '  VITE v6  ready in 300 ms\n  ➜  Local:   http://localhost:5173/\n  ➜  Network: http://192.168.1.4:5173/'),
  say('The preview runs at http://127.0.0.1:8000/index.html, and the API at http://0.0.0.0:3000.'),
  say('Same page again: http://localhost:5173/.'),
  use('rd', 'Read', { file_path: '/p/README.md' }), res('rd', 'Run it and open http://localhost:9999'),
]);
ok('local: from a command, the agent, and 0.0.0.0 as 127.0.0.1', w.map(p => p.u).join(' ') === 'http://localhost:5173/ http://127.0.0.1:8000/index.html http://127.0.0.1:3000/', w);
ok('local: titled by host and path', w[0].t === 'localhost:5173' && w[1].t === '127.0.0.1:8000/index.html', w.map(p => p.t));
ok('local: a file it only read is not a page it opened', !w.some(p => /9999/.test(p.u)));

// .html files it writes; a failed write and other files make nothing
w = run('claude', [
  use('w1', 'Write', { file_path: '/home/sam/orbit/preview.html', content: '<html>' }), res('w1', 'File created successfully at: /home/sam/orbit/preview.html'),
  use('w2', 'Edit', { file_path: '/home/sam/orbit/preview.html', old_string: 'a', new_string: 'b' }), res('w2', 'ok'),
  use('w3', 'Write', { file_path: '/home/sam/orbit/notes.md', content: '' }), res('w3', 'ok'),
  use('w4', 'Write', { file_path: '/home/sam/orbit/broken.html', content: '' }), res('w4', 'denied', true),
]);
ok('file: written and edited, each a version', w.length === 2 && w[0].k === 'file' && w[0].u === 'file:///home/sam/orbit/preview.html' && w[0].t === 'preview.html' && w[0].v !== w[1].v, w);

// sidechain lines are a subagent's, and meta lines aren't the conversation
w = run('claude', [{ ...say('http://localhost:4000'), isSidechain: true }, { ...say('http://localhost:4001'), isMeta: true }]);
ok('subagent and meta lines are skipped', w.length === 0, w);

// Codex: its working folder, a patch adding a page, a command's output and its own message
const ri = payload => ({ type: 'response_item', payload });
w = run('codex', [
  { type: 'session_meta', payload: { cwd: '/home/sam/fieldnotes' } },
  ri({ type: 'custom_tool_call', name: 'apply_patch', call_id: 'p1', input: '*** Begin Patch\n*** Add File: site/index.html\n+<html>\n*** End Patch' }),
  ri({ type: 'custom_tool_call_output', call_id: 'p1', output: '{"output":"Success. Updated the following files:\\nA site/index.html","metadata":{"exit_code":0}}' }),
  ri({ type: 'function_call', name: 'exec_command', call_id: 'e1', arguments: JSON.stringify({ cmd: 'python3 -m http.server 8123' }) }),
  ri({ type: 'function_call_output', call_id: 'e1', output: 'Serving HTTP on 0.0.0.0 port 8123 (http://0.0.0.0:8123/) ...' }),
  ri({ type: 'message', role: 'assistant', content: [{ type: 'output_text', text: 'Open http://localhost:8123/site/ to see it.' }] }),
  ri({ type: 'function_call', name: 'mcp__claude-artifacts__publish_version', call_id: 'a1', arguments: JSON.stringify({ title: 'Field guide' }) }),
  ri({ type: 'function_call_output', call_id: 'a1', output: '{"url":"https://claude.ai/artifact/Field00001","version":"v1"}' }),
]);
ok('codex: a patch adding a page, in its folder', w[0] && w[0].k === 'file' && w[0].u === 'file:///home/sam/fieldnotes/site/index.html', w[0]);
ok('codex: a server it started, and its own message', w[1] && w[1].u === 'http://127.0.0.1:8123/' && w[2] && w[2].u === 'http://localhost:8123/site/', w.slice(1, 3));
ok('codex: an artifact through MCP', w[3] && w[3].k === 'artifact' && w[3].t === 'Field guide' && w[3].v === 'v1', w[3]);

// what a terminal shows
ok('screen: local addresses, once each', JSON.stringify(P.screenUrls('Serving at http://localhost:8080/\n  Local: http://localhost:8080/\n  http://example.com:80\n  http://[::1]:9000/x')) === JSON.stringify(['http://localhost:8080/', 'http://[::1]:9000/x']), P.screenUrls('Serving at http://localhost:8080/ http://[::1]:9000/x'));
ok('screen: nothing local, nothing found', P.screenUrls('https://claude.ai/artifact/AbCdEf123456 and http://192.168.1.4:5173').length === 0);

// the watcher: an old transcript is followed from its end; one that appears later is read from its start
const T = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'si-pages-unit-'));
const old = path.join(T, 'old.jsonl'), late = path.join(T, 'late.jsonl');
const line = o => JSON.stringify(o) + '\n';
fs.writeFileSync(old, line(say('was here before: http://localhost:1111')));
const got = [];
const files = { a: old, b: late };
const wt = P.watcher({ resolve: async (_ag, cwd) => fs.existsSync(files[path.basename(cwd)]) ? files[path.basename(cwd)] : null, send: (id, p) => got.push([id, p]), every: 100000 });
wt.set([{ id: 'sa', agent: 'claude', cwd: path.join(T, 'a'), since: 0 }, { id: 'sb', agent: 'claude', cwd: path.join(T, 'b'), since: 0 }, { id: 'bad id!', agent: 'claude', cwd: T }, { id: 'sc', agent: 'gemini', cwd: T }]);
ok('watcher: takes only good entries', wt.size() === 2, wt.size());
await wt.poll();
fs.appendFileSync(old, line(say('new: http://localhost:2222')) + line(use('x1', 'mcp__claude-artifacts__publish_version', { title: 'Live one' })));
fs.writeFileSync(late, line(say('first line of a new session: http://localhost:3333')));
await wt.poll();
// a result split over two reads, and one with no address in it, waited for by its tool's id
fs.appendFileSync(old, JSON.stringify(res('x1', '{"url":"http://127.0.0.1:4444/artifact/live/","version":"v2"}')).slice(0, 40));
await wt.poll();
fs.appendFileSync(old, JSON.stringify(res('x1', '{"url":"http://127.0.0.1:4444/artifact/live/","version":"v2"}')).slice(40) + '\n');
await wt.poll();
const by = id => got.filter(g => g[0] === id).map(g => g[1].u);
ok('watcher: an old transcript from where it ended', by('sa').join(' ') === 'http://localhost:2222/ http://127.0.0.1:4444/artifact/live/', got);
ok('watcher: a new one from its start', by('sb').join(' ') === 'http://localhost:3333/', got);
ok('watcher: the artifact keeps its title across reads', (got.find(g => g[1].k === 'artifact') || [])[1]?.t === 'Live one', got);
wt.set([]); ok('watcher: an empty list stops it', wt.size() === 0);
fs.rmSync(T, { recursive: true, force: true });

console.log(`${n - fails.length} of ${n} passed${fails.length ? '; failed: ' + fails.join(', ') : ''}`);
process.exit(fails.length ? 1 : 0);
