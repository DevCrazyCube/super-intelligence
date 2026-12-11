/* Checks for AIs (app/ais.js, app/airun.py, the phone's refusals in app/remote.js), without Electron:
     node scripts/shots/ai_unit.mjs
   Everything happens in a throwaway folder. The network is a function that answers like the providers and servers
   would and writes down what it was asked; the agents' sign-in commands are the stand-ins in clis.py; the keyring is
   a stand-in that scrambles. The keys are made up. Prints one line per check and exits 1 if any failed. */
import { createRequire } from 'module';
import { execFile } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const A = require(path.join(ROOT, 'app/ais.js'));
const CLIS = path.join(ROOT, 'scripts/shots/clis.py');
const AIRUN = path.join(ROOT, 'app/airun.py');

const T = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'si-ai-unit-'));
const HOME = path.join(T, 'home'), DIR = path.join(T, 'userdata'), RUN = path.join(T, 'run');
fs.mkdirSync(HOME);
const KEY = 'sk-test-si-0000', BAD = 'sk-test-si-bad1', KEY2 = 'sk-test-si-2222';
const fails = []; let n = 0;
const ok = (k, v, seen) => { n++; if (v) console.log('ok  ', k); else { fails.push(k); console.log('FAIL', k, seen === undefined ? '' : JSON.stringify(seen)) } };
const has = (o, s) => JSON.stringify(o).includes(s);

/* the launch plans: one per way in the table */
const ctx = { geminiHome: '/x/gemini' };
const claudeArgs = ['claude', '--session-id', '1b0c6a2e-0000-4000-8000-000000000000', 'hi'];
for (const p of A.PROVIDERS) for (const ag of Object.keys(p.run)) {
  const w = p.run[ag], ai = { kind: 'key', provider: p.id, agent: ag, model: w.model || (w.need ? w.models[0] : ''), n: p.n };
  const args = ag === 'claude' ? claudeArgs : [ag, 'hi'];
  const r = A.plan(ai, KEY, args, '', ctx);
  ok(`plan-${p.id}-${ag}-ok`, !r.error && Array.isArray(r.argv), r);
  if (r.error) continue;
  ok(`plan-${p.id}-${ag}-no-key-in-argv`, !has(r.argv, KEY), r.argv);
  ok(`plan-${p.id}-${ag}-agent-first`, r.argv[0] === ag && r.argv.at(-1) === 'hi', r.argv);
  if (w.kind === 'anthropic') {
    ok(`plan-${p.id}-token`, r.env.ANTHROPIC_AUTH_TOKEN === KEY && r.env.ANTHROPIC_API_KEY === '' && r.env.CLAUDE_CODE_SUBPROCESS_ENV_SCRUB === '1', r.env);
    ok(`plan-${p.id}-base`, w.base ? r.env.ANTHROPIC_BASE_URL === w.base : r.unset.includes('ANTHROPIC_BASE_URL') && !('ANTHROPIC_BASE_URL' in r.env), r);
    ok(`plan-${p.id}-clouds-off`, ['CLAUDE_CODE_USE_BEDROCK', 'CLAUDE_CODE_USE_VERTEX', 'CLAUDE_CODE_USE_FOUNDRY'].every(k => r.unset.includes(k)), r.unset);
    ok(`plan-${p.id}-argv-untouched`, JSON.stringify(r.argv) === JSON.stringify(claudeArgs), r.argv);
    if (ai.model && !w.one) ok(`plan-${p.id}-tiers`, ['ANTHROPIC_MODEL', 'ANTHROPIC_DEFAULT_OPUS_MODEL', 'ANTHROPIC_DEFAULT_SONNET_MODEL', 'ANTHROPIC_DEFAULT_FABLE_MODEL'].every(k => r.env[k] === ai.model) && r.env.ANTHROPIC_DEFAULT_HAIKU_MODEL === (w.small || ai.model) && r.env.CLAUDE_CODE_SUBAGENT_MODEL, r.env);
  }
  if (w.kind === 'responses') {
    const id = `si-${p.id}`;
    ok(`plan-${p.id}-provider`, r.argv[1] === '-c' && r.argv[2] === `model_providers.${id}={name=${JSON.stringify(p.n)}, base_url=${JSON.stringify(w.base)}, env_key="SI_AI_KEY", wire_api="responses"}` && r.argv[3] === '-c' && r.argv[4] === `model_provider="${id}"`, r.argv);
    ok(`plan-${p.id}-key-var`, r.env.SI_AI_KEY === KEY && r.argv.includes('shell_environment_policy.filters.SI_AI_KEY="exclude"'), r);
    if (ai.model) ok(`plan-${p.id}-model`, r.argv[r.argv.indexOf('-m') + 1] === ai.model, r.argv);
    ok(`plan-${p.id}-no-dot-in-id`, !id.includes('.') && !['openai', 'ollama', 'lmstudio'].includes(id), id);
  }
  if (w.kind === 'gemini') ok(`plan-${p.id}-gemini`, r.env.GEMINI_API_KEY === KEY && r.env.GEMINI_CLI_HOME === '/x/gemini' && r.unset.includes('GOOGLE_API_KEY'), r);
}
// models you have to name; the model of a session on a server
let r = A.plan({ kind: 'key', provider: 'openrouter', agent: 'claude', model: '' }, KEY, claudeArgs, '', ctx);
ok('plan-needs-model', !!r.error, r);
r = A.plan({ kind: 'key', provider: 'anthropic', agent: 'claude', model: '' }, KEY, claudeArgs, '', ctx);
ok('plan-anthropic-own-models', !r.error && !('ANTHROPIC_MODEL' in r.env) && r.unset.includes('ANTHROPIC_MODEL'), r);
r = A.plan({ kind: 'key', provider: 'anthropic', agent: 'claude', model: 'claude-opus-5-5' }, KEY, claudeArgs, '', ctx);
ok('plan-anthropic-one-model', r.env.ANTHROPIC_MODEL === 'claude-opus-5-5' && !('ANTHROPIC_DEFAULT_HAIKU_MODEL' in r.env), r.env);
r = A.plan({ kind: 'key', provider: 'deepseek', agent: 'claude', model: 'deepseek-flash[1m]' }, KEY, claudeArgs, '', ctx);
ok('plan-deepseek-small', r.env.ANTHROPIC_DEFAULT_HAIKU_MODEL === 'deepseek-flash' && r.env.CLAUDE_CODE_SUBAGENT_MODEL === 'deepseek-flash', r.env);
r = A.plan({ kind: 'key', provider: 'openrouter', agent: 'codex', model: 'm' }, KEY, ['codex', 'resume', '019a-0000'], '', ctx);
ok('plan-codex-resume', r.argv[0] === 'codex' && r.argv[1] === 'resume' && r.argv[2] === '-c' && r.argv.at(-1) === '019a-0000', r.argv);
r = A.plan({ kind: 'key', provider: 'openrouter', agent: 'codex', model: 'm' }, KEY, ['claude', 'hi'], '', ctx);
ok('plan-wrong-agent', !!r.error, r);
r = A.plan({ kind: 'key', provider: 'openrouter', agent: 'claude', model: 'x;rm -rf /' }, KEY, claudeArgs, '', ctx);
ok('plan-model-chars', !!r.error, r);
r = A.plan({ kind: 'key', provider: 'openrouter', agent: 'claude', model: 'a' }, '', claudeArgs, '', ctx);
ok('plan-no-key', !!r.error, r);
r = A.plan({ kind: 'local', server: 'ollama', agent: 'codex' }, null, ['codex', 'hi'], 'gpt-oss:20b', ctx);
ok('plan-ollama-codex', JSON.stringify(r.argv) === JSON.stringify(['codex', '--oss', '--local-provider', 'ollama', '-m', 'gpt-oss:20b', 'hi']) && Object.keys(r.env).length === 0, r);
r = A.plan({ kind: 'local', server: 'ollama', agent: 'claude' }, null, claudeArgs, 'qwen3-coder:30b', ctx);
ok('plan-ollama-claude', r.env.ANTHROPIC_BASE_URL === 'http://localhost:11434' && r.env.ANTHROPIC_AUTH_TOKEN === 'ollama' && r.env.ANTHROPIC_API_KEY === '' && r.env.ANTHROPIC_MODEL === 'qwen3-coder:30b' && !r.env.CLAUDE_CODE_SUBPROCESS_ENV_SCRUB, r.env);
r = A.plan({ kind: 'local', server: 'lmstudio', agent: 'claude' }, null, claudeArgs, 'openai/gpt-oss-20b', ctx);
ok('plan-lmstudio-claude', r.env.ANTHROPIC_BASE_URL === 'http://localhost:1234' && r.env.ANTHROPIC_AUTH_TOKEN === 'lmstudio' && r.env.CLAUDE_CODE_ATTRIBUTION_HEADER === '0', r.env);
r = A.plan({ kind: 'local', server: 'ollama', agent: 'codex' }, null, ['codex'], '', ctx);
ok('plan-local-needs-model', !!r.error, r);
r = A.plan({ kind: 'local', server: 'other', agent: 'codex', base: 'http://localhost:8000', n: 'Server at localhost:8000' }, null, ['codex'], 'local-coder', ctx);
ok('plan-other-local', r.argv[2] === 'model_providers.si-local={name="Server at localhost:8000", base_url="http://localhost:8000/v1", wire_api="responses"}' && !r.env.SI_AI_KEY, r);
r = A.plan({ kind: 'local', server: 'other', agent: 'codex', base: 'http://example.com:8000' }, null, ['codex'], 'm', ctx);
ok('plan-other-not-local', !!r.error, r);
r = A.plan({ kind: 'key', provider: 'custom', agent: 'claude', base: 'https://gw.example.com', model: '', n: 'gw.example.com' }, KEY, claudeArgs, '', ctx);
ok('plan-custom-claude', r.env.ANTHROPIC_BASE_URL === 'https://gw.example.com' && r.env.ANTHROPIC_AUTH_TOKEN === KEY, r.env);
r = A.plan({ kind: 'key', provider: 'custom', agent: 'codex', base: 'http://gw.example.com/v1', model: 'm' }, KEY, ['codex'], '', ctx);
ok('plan-custom-no-plain-http', !!r.error, r);
r = A.plan({ kind: 'key', provider: 'google', agent: 'gemini', model: '' }, KEY, ['gemini'], '', {});
ok('plan-gemini-needs-home', !!r.error, r);
ok('local-only', A.isLocal('http://127.0.0.1:11434') && A.isLocal('http://localhost:1') && A.isLocal('http://[::1]:8000') && !A.isLocal('http://127.0.0.2') && !A.isLocal('http://localhost.example.com') && !A.isLocal('http://u:p@localhost') && !A.isLocal('file:///x'), 0);
ok('versions', A.older('0.12.9', '0.14.0') && A.older('0.13.3', '0.13.4') && !A.older('0.13.4', '0.13.4') && !A.older('0.14.2', '0.13.4') && !A.older('1.0.0-rc1', '0.14.0'), 0);
ok('table-docs', A.PROVIDERS.every(p => /^https:\/\//.test(p.key) && Object.keys(p.run).length && (!p.check || /^https:\/\//.test(p.check.url))), 0);

/* the store: a keyring scrambles, Electron's fallback is plain text in a 0600 file */
const scramble = s => Buffer.from([...Buffer.from(s)].map(b => b ^ 0x5a).reverse());
const ring = { available: () => true, backend: () => 'gnome_libsecret', encrypt: s => scramble(s), decrypt: b => scramble(Buffer.from(b).toString('latin1')).toString() };
const plain = { available: () => true, backend: () => 'basic_text', encrypt: () => { throw new Error('not used') }, decrypt: () => { throw new Error('not used') } };
let st = A.store({ dir: path.join(T, 'k1'), safe: ring });
await st.setKey('ai-00000001', KEY);
const raw1 = fs.readFileSync(st.files.KEYS, 'utf8');
ok('keyring-encrypted', !raw1.includes(KEY) && JSON.parse(raw1).keys['ai-00000001'].k === 'keyring', raw1.length);
ok('keyring-reads-back', (await st.key('ai-00000001')) === KEY, 0);
ok('keyring-mode', (fs.statSync(st.files.KEYS).mode & 0o777) === 0o600, (fs.statSync(st.files.KEYS).mode & 0o777).toString(8));
st = A.store({ dir: path.join(T, 'k2'), safe: plain });
await st.setKey('ai-00000002', KEY);
ok('fallback-plain-0600', JSON.parse(fs.readFileSync(st.files.KEYS, 'utf8')).keys['ai-00000002'].k === 'file' && (fs.statSync(st.files.KEYS).mode & 0o777) === 0o600 && !st.keyring(), 0);
await st.dropKey('ai-00000002');
ok('drop-key', !fs.readFileSync(st.files.KEYS, 'utf8').includes(KEY), 0);
// a key kept in the keyring, read while the keyring is closed: nothing, not an exception
st = A.store({ dir: path.join(T, 'k1'), safe: { ...ring, available: () => false } });
ok('keyring-closed', (await st.key('ai-00000001')) === null, 0);

/* the handover: the wrapper reads the file, deletes it and starts the agent with those variables */
const ho = A.handoff({ runDir: RUN, airun: AIRUN, python: 'python3' });
const runPy = (argv, env = {}) => new Promise(res => execFile(argv[0], argv.slice(1), { env: { PATH: '/usr/bin:/bin', HOME, KEEP: 'yes', ANTHROPIC_BASE_URL: 'https://yours.example', ...env }, timeout: 15000 }, (e, out, err) => res({ code: e ? (e.code ?? 1) : 0, out: String(out), err: String(err) })));
const show = ['python3', '-I', '-c', 'import os,json;print(json.dumps({k:os.environ.get(k) for k in ["ANTHROPIC_AUTH_TOKEN","ANTHROPIC_BASE_URL","KEEP"]}))'];
let g = ho.give({ argv: show, env: { ANTHROPIC_AUTH_TOKEN: KEY }, unset: ['ANTHROPIC_BASE_URL'] });
const file = g.argv[3];
ok('handover-argv', g.argv[0] === 'python3' && g.argv[2] === AIRUN && g.argv[4] === '--' && !has(g.argv, KEY), g.argv);
ok('handover-modes', (fs.statSync(RUN).mode & 0o777) === 0o700 && (fs.statSync(file).mode & 0o777) === 0o600, 0);
let out = await runPy(g.argv);
let seen = {}; try { seen = JSON.parse(out.out) } catch { }
ok('wrapper-env', out.code === 0 && seen.ANTHROPIC_AUTH_TOKEN === KEY && seen.ANTHROPIC_BASE_URL === null && seen.KEEP === 'yes', { code: out.code, err: out.err });
ok('wrapper-deletes', !fs.existsSync(file), 0);
out = await runPy(g.argv);
ok('wrapper-once', out.code === 1 && /used already/.test(out.err) && !out.err.includes(KEY), out.err);
g = ho.give({ argv: show, env: { X: KEY }, unset: [] }); fs.chmodSync(g.argv[3], 0o644); out = await runPy(g.argv);
ok('wrapper-refuses-open-file', out.code === 1 && /open to others/.test(out.err) && !out.err.includes(KEY), out.err); g.drop();
g = ho.give({ argv: show, env: { X: KEY }, unset: [] }); fs.writeFileSync(g.argv[3], 'not json'); out = await runPy(g.argv);
ok('wrapper-refuses-junk', out.code === 1 && /not what SI writes/.test(out.err), out.err);
g = ho.give({ argv: ['no-such-agent-si'], env: { X: KEY }, unset: [] }); out = await runPy(g.argv);
ok('wrapper-missing-agent', out.code === 1 && /could not be started/.test(out.err) && !out.err.includes(KEY), out.err);
g = ho.give({ argv: show, env: {}, unset: [] }); ho.clear();
ok('handover-clear', !fs.existsSync(g.argv[3]), 0);

/* the whole module, with a network that answers like the providers and servers */
const asked = [];
let ollamaV = '0.12.9', lmOn = false;
const fake = async (url, o) => {
  const u = new URL(url), h = o.headers || {}, auth = h.Authorization || h['x-goog-api-key'] || '';
  asked.push({ host: u.host, path: u.pathname, key: auth.includes(KEY) ? 'good' : auth ? 'other' : 'none', redirect: o.redirect });
  const res = (status, body) => ({ status, text: async () => typeof body === 'string' ? body : JSON.stringify(body) });
  if (u.host === '127.0.0.1:11434') return u.pathname === '/' ? res(200, 'Ollama is running') : u.pathname === '/api/version' ? res(200, { version: ollamaV }) : res(200, { models: [{ name: 'gpt-oss:20b' }, { name: 'qwen3-coder:30b' }, { name: 'bad name;' }] });
  if (u.host === '127.0.0.1:1234') { if (!lmOn) throw new Error('refused'); return res(200, { models: [{ type: 'llm', key: 'openai/gpt-oss-20b' }, { type: 'embedding', key: 'emb' }] }) }
  if (u.host === '127.0.0.1:8000' || u.host === 'localhost:8000') return res(200, { data: [{ id: 'local-coder' }] });
  if (u.host === 'api.deepseek.com') return res(500, 'down');
  return auth.includes(KEY) || auth.includes(KEY2) ? res(200, { data: [] }) : res(401, { error: 'bad key' });
};
const execStand = (c, a) => new Promise(res => execFile('python3', ['-I', CLIS, c, ...a], { env: { HOME, PATH: '/usr/bin:/bin' }, timeout: 15000 }, (e, o, er) => res({ code: e ? (e.code ?? 1) : 0, out: String(o), err: String(er) })));
const mk = o => A.create({ dir: DIR, safe: ring, fetch: fake, exec: execStand, which: async () => ({ claude: true, codex: true, gemini: true }), home: HOME, runDir: RUN, airun: AIRUN, python: 'python3', ...o });
const ais = mk();
r = await ais.add({ kind: 'key', provider: 'openrouter', agent: 'claude', key: BAD, model: 'moonshotai/kimi-k3' });
ok('add-refused', r.refused && /turned that key down/.test(r.error) && (await ais.list()).ais.length === 0, r);
r = await ais.add({ kind: 'key', provider: 'openrouter', agent: 'claude', key: KEY, model: 'moonshotai/kimi-k3' });
ok('add-checked', r.ok && r.checked && r.ai.last4 === '0000' && !has(r, KEY), r);
const orId = r.ai.id;
ok('check-went-to-provider', asked.some(x => x.host === 'openrouter.ai' && x.path === '/api/v1/key' && x.key === 'good' && x.redirect === 'error'), asked);
r = await ais.add({ kind: 'key', provider: 'openrouter', agent: 'claude', key: KEY, model: 'moonshotai/kimi-k3' });
ok('add-twice', !!r.error, r);
r = await ais.add({ kind: 'key', provider: 'zai', agent: 'claude', key: KEY, model: '' });
ok('add-no-check', r.ok && !r.checked && r.none, r);
r = await ais.add({ kind: 'key', provider: 'deepseek', agent: 'codex', key: KEY });
ok('add-check-failed-still-adds', r.ok && !r.checked && /500/.test(r.why), r);
r = await ais.add({ kind: 'key', provider: 'mistral', agent: 'claude', key: KEY });
ok('add-wrong-agent', !!r.error, r);
r = await ais.add({ kind: 'key', provider: 'openrouter', agent: 'codex', key: KEY });
ok('add-needs-model', !!r.error, r);
r = await ais.add({ kind: 'key', provider: 'custom', agent: 'claude', key: KEY, base: 'http://gw.example.com' });
ok('add-custom-plain-http', !!r.error, r);
r = await ais.add({ kind: 'key', provider: 'google', agent: 'gemini', key: KEY });
ok('add-google-header', r.ok && asked.some(x => x.host === 'generativelanguage.googleapis.com' && x.key === 'good'), r);
const ggId = r.ai.id;
let L = await ais.list();
ok('list-no-keys', !has(L, KEY) && L.ais.every(a => !('key' in a)) && L.keyring === true && L.providers.length === A.PROVIDERS.length && !has(L.providers, 'base'), L.ais);
ok('list-where', L.where === path.join(T, 'userdata'), L.where);
ok('files-no-plain-key', fs.readdirSync(DIR).every(f => fs.statSync(path.join(DIR, f)).isDirectory() || !fs.readFileSync(path.join(DIR, f), 'utf8').includes(KEY)), fs.readdirSync(DIR));
r = await ais.changeKey(orId, BAD);
ok('rekey-refused', r.refused, r);
r = await ais.changeKey(orId, KEY2);
ok('rekey', r.ok && r.ai.last4 === '2222', r);
// a session's command line: the wrapper, the file, the agent; the key only in the file
r = await ais.launch({ id: orId }, claudeArgs);
ok('launch-argv', r.argv && r.argv[2] === AIRUN && !has(r.argv, KEY2) && r.argv.slice(5).join(' ') === claudeArgs.join(' '), r.argv);
const spec = JSON.parse(fs.readFileSync(r.argv[3], 'utf8'));
ok('launch-file', spec.env.ANTHROPIC_AUTH_TOKEN === KEY2 && spec.env.ANTHROPIC_BASE_URL === 'https://openrouter.ai/api' && spec.env.ANTHROPIC_MODEL === 'moonshotai/kimi-k3', Object.keys(spec.env));
r.drop();
r = await ais.launch({ id: ggId }, ['gemini']);
const gs = JSON.parse(fs.readFileSync(path.join(DIR, 'gemini', '.gemini', 'settings.json'), 'utf8')); r.drop && r.drop();
ok('gemini-settings', gs.security.auth.selectedType === 'gemini-api-key' && gs.security.environmentVariableRedaction.blocked.includes('GEMINI_API_KEY') && !has(gs, KEY), gs);
r = await ais.launch({ id: 'ai-ffffffff' }, claudeArgs);
ok('launch-gone', r.gone && !!r.error, r);
// servers on this computer: Ollama too old for both, then new enough; LM Studio off, then on
let f = await ais.found();
let ol = f.servers.find(x => x.server === 'ollama');
ok('ollama-found', ol.found && ol.version === '0.12.9' && ol.models.join() === 'gpt-oss:20b,qwen3-coder:30b' && ol.ways.claude.need === '0.14.0' && ol.ways.codex.need === '0.13.4', ol);
ok('lmstudio-off', !f.servers.find(x => x.server === 'lmstudio').found, f);
r = await ais.add({ kind: 'local', server: 'ollama', agent: 'claude' });
ok('ollama-too-old', r.error === 'Update Ollama to 0.14.0 to use it with Claude Code.', r);
ollamaV = '0.13.5';
f = await ais.found(); ol = f.servers.find(x => x.server === 'ollama');
ok('ollama-codex-only', ol.ways.codex.ok && ol.ways.claude.need === '0.14.0', ol.ways);
r = await ais.add({ kind: 'local', server: 'ollama', agent: 'codex' });
ok('add-ollama', r.ok && r.ai.models.length === 2 && r.ai.n === 'Ollama', r);
const olId = r.ai.id;
r = await ais.launch({ id: olId, model: 'gpt-oss:20b' }, ['codex', 'hi']);
ok('launch-ollama', r.argv && r.argv.slice(5).join(' ') === 'codex --oss --local-provider ollama -m gpt-oss:20b hi', r.argv); r.drop && r.drop();
r = await ais.launch({ id: olId, model: 'llama-gone:7b' }, ['codex', 'hi']);
ok('launch-model-gone', /isn’t in Ollama any more/.test(r.error || ''), r);
lmOn = true;
f = await ais.found();
ok('lmstudio-on', f.servers.find(x => x.server === 'lmstudio').models.join() === 'openai/gpt-oss-20b', f);
r = await ais.probe('http://example.com:8000');
ok('probe-local-only', !!r.error && !asked.some(x => x.host === 'example.com:8000'), r);
r = await ais.add({ kind: 'local', server: 'other', agent: 'codex', base: 'http://localhost:8000/v1/' });
ok('add-other', r.ok && r.ai.n === 'Server at localhost:8000' && r.ai.models[0] === 'local-coder', r);
ok('local-asked-no-key', asked.filter(x => /^127\.0\.0\.1|^localhost/.test(x.host)).every(x => x.key === 'none'), asked);
r = await ais.remove(orId);
ok('remove', r.ok && !(await ais.list()).ais.some(a => a.id === orId) && !(await A.store({ dir: DIR, safe: ring }).key(orId)), r);
// the agents' own sign-ins, from the stand-ins
let s = await ais.subs(true);
ok('subs-out', s.claude && !s.claude.in && s.codex && !s.codex.in && s.gemini && !s.gemini.in, s);
await execStand('claude', ['auth', 'login']); await execStand('codex', ['login']);
fs.mkdirSync(path.join(HOME, '.gemini'), { recursive: true }); fs.writeFileSync(path.join(HOME, '.gemini', 'settings.json'), JSON.stringify({ security: { auth: { selectedType: 'oauth-personal' } } })); fs.writeFileSync(path.join(HOME, '.gemini', 'oauth_creds.json'), '{}');
s = await ais.subs(true);
ok('subs-in', s.claude.in && s.claude.how === 'claude.ai' && s.codex.in && s.codex.how === 'chatgpt' && s.gemini.in, s);
ok('subs-only-installed', !('gemini' in await mk({ which: async () => ({ claude: true, codex: false, gemini: false }) }).subs(true)), 0);
// a test run reaches nothing without its stand-in, and only the stand-in with one
asked.length = 0;
const off = mk({ dir: path.join(T, 'ud2'), test: true, stub: null });
r = await off.add({ kind: 'key', provider: 'openai', agent: 'codex', key: KEY });
ok('test-run-no-network', r.ok && !r.checked && asked.length === 0, { r, asked });
const stubbed = mk({ dir: path.join(T, 'ud3'), test: true, stub: 'http://127.0.0.1:9' });
await stubbed.add({ kind: 'key', provider: 'openai', agent: 'codex', key: KEY });
ok('test-run-stub', asked.length === 1 && asked[0].host === '127.0.0.1:9' && asked[0].path === '/api.openai.com/v1/models', asked);

/* the phone may list AIs and start a session on one, nothing else */
const R = require(path.join(ROOT, 'app/remote.js'));
ok('phone-refused', ['ai:add', 'ai:key', 'ai:remove', 'ai:local', 'ai:probe', 'ai:open'].every(c => !R.allowed(c)), 0);
ok('phone-allowed', ['ai:list', 'ai:subs', 'tmux:start', 'pty:spawn'].every(c => R.allowed(c)), 0);

fs.rmSync(T, { recursive: true, force: true });
console.log(`${n - fails.length} of ${n} passed${fails.length ? '; failed: ' + fails.join(', ') : ''}`);
process.exit(fails.length ? 1 : 0);
