// AIs: the ways SI can reach a model. Each one runs inside one of the agents (Claude Code, Codex or Gemini CLI), so the
// chat view, transcripts and resume work the same whatever the model is. Three kinds:
//   subscription  the agent's own sign-in (nothing kept here: SI only asks the agent whether it's signed in)
//   key           an API key for a provider in PROVIDERS, or your own Anthropic- or OpenAI-compatible address
//   local         a model server on this computer: Ollama, LM Studio, or another OpenAI-compatible one on localhost
//
// Keys stay in the main process. They're kept in Electron's userData folder, readable only by you, encrypted with
// safeStorage when its backend is a real keyring. A session gets its key through a file the wrapper (app/airun.py)
// reads and deletes, never through an argument or tmux's environment. The page only ever sees a key's last four
// characters.
//
// Everything that reaches the network, the disk or a program is passed in, so a test can stand it in
// (scripts/shots/ai_unit.mjs).
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const crypto = require('crypto');

const AGENTS = { claude: { n: 'Claude Code', cmd: 'claude' }, codex: { n: 'Codex', cmd: 'codex' }, gemini: { n: 'Gemini CLI', cmd: 'gemini' } };

/* Each agent's own sign-in. Claude Code: `claude auth status` exits 0 when signed in, and `claude auth login` signs in
   (https://code.claude.com/docs/en/cli-reference). Codex: `codex login status` exits 0 when signed in, and `codex login`
   signs in (`codex login --help`, 0.172). Gemini CLI has neither: it signs in from its own first screen
   (https://geminicli.com/docs/get-started/authentication/) and keeps the sign-in in ~/.gemini/oauth_creds.json. All
   checked 2026-12-11. */
const SUBS = {
  claude: { n: 'Claude', d: 'Your subscription' },
  codex: { n: 'ChatGPT', d: 'Your subscription' },
  gemini: { n: 'Google', d: 'Your Google account' },
};

/* PROVIDERS: one row per provider, each checked against its own docs or the agent's on 2026-12-11 (the URLs are above
   each row). id, n (name), logo (a key in the page's logo table), q (more words to find it by), key (where you make a
   key), check (one cheap request that needs the key: bearer, or goog for Google's x-goog-api-key), and run: how each
   agent that can reach it is started.
     kind     anthropic  Claude Code, with ANTHROPIC_AUTH_TOKEN (and ANTHROPIC_BASE_URL for anyone but Anthropic)
              responses  Codex, with a provider of its own given on the command line (it speaks the Responses API)
              gemini     Gemini CLI, with GEMINI_API_KEY
     base     the provider's address for that agent
     model    the model it starts on unless you name another; need: you have to name one; neither: the agent picks
     small    Claude Code's background model, when the provider's guide names one (sub: for subagents too)
     one      Claude Code keeps its own model for each tier, and only the main model changes
     models   suggestions for the model field
   Another agent (opencode, Copilot CLI and the rest) is a new kind and a new key under run. */
const PROVIDERS = [
  // checked 2026-12-11: https://platform.claude.com/docs/en/api/overview (Authorization: Bearer takes a Developer API key),
  // https://platform.claude.com/docs/en/api/models/list, https://platform.claude.com/docs/en/get-api-key,
  // https://code.claude.com/docs/en/authentication#authentication-precedence (ANTHROPIC_AUTH_TOKEN asks nothing first)
  { id: 'anthropic', n: 'Anthropic', logo: 'anthropic', q: 'claude', key: 'https://platform.claude.com/keys/api-keys',
    check: { url: 'https://api.anthropic.com/v1/models', auth: 'bearer', headers: { 'anthropic-version': '2026-10-21' } },
    run: { claude: { kind: 'anthropic', one: true, models: ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-fable-5-2', 'claude-haiku-5-5'] } } },
  // checked 2026-12-11: https://developers.openai.com/api/docs/quickstart, https://developers.openai.com/api/reference/resources/models/methods/list,
  // https://developers.openai.com/codex/config-advanced (a provider of your own; the built-in one wants `codex login`),
  // https://developers.openai.com/codex/models
  { id: 'openai', n: 'OpenAI', logo: 'openai', q: 'gpt', key: 'https://platform.openai.com/api-keys',
    check: { url: 'https://api.openai.com/v1/models', auth: 'bearer' },
    run: { codex: { kind: 'responses', base: 'https://api.openai.com/v1', models: ['gpt-6.2-sol', 'gpt-6.2-astra'] } } },
  // checked 2026-12-11: https://aistudio.google.com/api-reference/models/list-models, https://aistudio.google.com/api-reference (x-goog-api-key),
  // https://aistudio.google.com/docs/api-key, https://geminicli.com/docs/get-started/authentication/,
  // https://geminicli.com/docs/reference/configuration/ (GEMINI_CLI_HOME, security.auth.selectedType)
  { id: 'google', n: 'Google Gemini API', logo: 'googlegemini', q: 'ai studio', key: 'https://aistudio.google.com/apikey',
    check: { url: 'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1', auth: 'goog' },
    run: { gemini: { kind: 'gemini', models: ['gemini-3.8-flash', 'gemini-3.1-pro-preview'] } } },
  // checked 2026-12-11: https://openrouter.ai/docs/guides/guides/claude-code-integration, https://openrouter.ai/docs/cookbook/coding-agents/codex-cli.md,
  // https://openrouter.ai/docs/api/api-reference/api-keys/get-current-key (its model list answers without a key)
  { id: 'openrouter', n: 'OpenRouter', logo: 'openrouter', key: 'https://openrouter.ai/settings/keys',
    check: { url: 'https://openrouter.ai/api/v1/key', auth: 'bearer' },
    run: {
      claude: { kind: 'anthropic', base: 'https://openrouter.ai/api', need: true, models: ['anthropic/claude-opus-5.5[1m]', 'anthropic/claude-sonnet-5[1m]'] },
      codex: { kind: 'responses', base: 'https://openrouter.ai/api/v1', need: true, models: ['~openai/gpt-sol-latest'] } } },
  // checked 2026-12-11: https://api-docs.deepseek.com/quick_start/agent_integrations/claude_code/, .../agent_integrations/codex/,
  // https://api-docs.deepseek.com/api/list-models (GET /models on https://api.deepseek.com)
  { id: 'deepseek', n: 'DeepSeek', logo: 'deepseek', key: 'https://platform.deepseek.com/api_keys',
    check: { url: 'https://api.deepseek.com/models', auth: 'bearer' },
    run: {
      claude: { kind: 'anthropic', base: 'https://api.deepseek.com/anthropic', model: 'deepseek-flash[1m]', small: 'deepseek-flash', sub: true, models: ['deepseek-flash[1m]', 'deepseek-v4-pro'] },
      codex: { kind: 'responses', base: 'https://api.deepseek.com', model: 'deepseek-flash', models: ['deepseek-flash', 'deepseek-v4-pro'] } } },
  // checked 2026-12-11: https://platform.kimi.ai/docs/guide/claude-code-kimi.md, https://platform.kimi.ai/docs/guide/codex-kimi.md,
  // https://platform.kimi.ai/docs/api/list-models, https://platform.kimi.ai/docs/models.md
  { id: 'moonshot', n: 'Kimi', logo: 'kimi', q: 'moonshot', key: 'https://platform.kimi.ai/console/api-keys',
    check: { url: 'https://api.moonshot.ai/v1/models', auth: 'bearer' },
    run: {
      claude: { kind: 'anthropic', base: 'https://api.moonshot.ai/anthropic', model: 'kimi-k3[1m]', models: ['kimi-k3[1m]', 'kimi-k3.1-pro[1m]'] },
      codex: { kind: 'responses', base: 'https://api.moonshot.ai/v1', model: 'kimi-k3.1-pro', models: ['kimi-k3.1-pro', 'kimi-k3.1-pro-highspeed', 'kimi-k3'] } } },
  // checked 2026-12-11: https://docs.z.ai/devpack/tool/claude, https://docs.z.ai/devpack/latest-model.md (every tier on glm-5.4[1m]),
  // https://docs.z.ai/devpack/notice/api-key-management.md. No model list to check a key with
  { id: 'zai', n: 'Z.ai', logo: 'zdotai', q: 'glm zhipu', key: 'https://z.ai/manage-apikey/apikey-list', check: null,
    run: { claude: { kind: 'anthropic', base: 'https://api.z.ai/api/anthropic', model: 'glm-5.4[1m]', models: ['glm-5.4[1m]', 'glm-5.3-flash[1m]'] } } },
  // checked 2026-12-11: https://www.alibabacloud.com/help/en/model-studio/claude-code (pay-as-you-go, Singapore),
  // https://www.alibabacloud.com/help/en/model-studio/get-api-key. No model list to check a key with
  { id: 'qwen', n: 'Qwen', logo: 'qwen', q: 'alibaba cloud model studio dashscope', d: 'Alibaba Cloud Model Studio, Singapore',
    key: 'https://modelstudio.console.alibabacloud.com/ap-southeast-1/settings/api-key', check: null,
    run: { claude: { kind: 'anthropic', base: 'https://dashscope-intl.aliyuncs.com/apps/anthropic', need: true, small: 'qwen3.6-flash', models: ['qwen4-max', 'qwen3.7-max'] } } },
  // checked 2026-12-11: https://platform.minimax.io/docs/m-plan/claude-code, https://platform.minimax.io/docs/m-plan/codex,
  // https://platform.minimax.io/docs/api-reference/models/openai/list-models
  { id: 'minimax', n: 'MiniMax', logo: 'minimax', key: 'https://platform.minimax.io/user-center/basic-information/interface-key',
    check: { url: 'https://api.minimax.io/v1/models', auth: 'bearer' },
    run: {
      claude: { kind: 'anthropic', base: 'https://api.minimax.io/anthropic', model: 'MiniMax-M4[1m]', models: ['MiniMax-M4[1m]'] },
      codex: { kind: 'responses', base: 'https://api.minimax.io/v1', model: 'MiniMax-M4', models: ['MiniMax-M4'] } } },
  // checked 2026-12-11: https://developers.openai.com/codex/config-advanced (Mistral is its example provider), https://docs.mistral.ai/api/endpoint/models,
  // https://docs.mistral.ai/getting-started/quickstarts/studio/activate-and-generate-api-key, https://docs.mistral.ai/models
  { id: 'mistral', n: 'Mistral', logo: 'mistralai', key: 'https://console.mistral.ai/api-keys',
    check: { url: 'https://api.mistral.ai/v1/models', auth: 'bearer' },
    run: { codex: { kind: 'responses', base: 'https://api.mistral.ai/v1', model: 'mistral-large-latest', models: ['mistral-large-latest', 'mistral-small-latest'] } } },
  // checked 2026-12-11: https://docs.grok.com/developers/quickstart (the Responses API on https://api.x.ai/v1),
  // https://docs.grok.com/developers/rest-api-reference/inference/models, https://docs.grok.com/developers/models.
  // Neither xAI nor OpenAI has a guide for Codex on xAI; xAI's Responses API takes what Codex sends
  { id: 'xai', n: 'xAI', logo: null, q: 'grok', key: 'https://console.x.ai/team/default/api-keys',
    check: { url: 'https://api.x.ai/v1/models', auth: 'bearer' },
    run: { codex: { kind: 'responses', base: 'https://api.x.ai/v1', model: 'grok-4.7', models: ['grok-4.7'] } } },
];

/* Your own address: Anthropic-compatible runs in Claude Code, OpenAI-compatible (the Responses API) in Codex */
const CUSTOM = { claude: { kind: 'anthropic' }, codex: { kind: 'responses', need: true } };

/* Servers on this computer, known by their own signature so some other server on the port isn't taken for one.
   Ollama: GET / says "Ollama is running", /api/version and /api/tags (https://docs.ollama.com/api). Its Anthropic API
   came in 0.14.0 (https://github.com/ollama/ollama/releases/tag/v0.14.0, https://docs.ollama.com/integrations/claude-code);
   Codex needs 0.13.4 ("Codex requires Ollama 0.13.4 or newer", codex-rs/ollama at rust-v0.172.0).
   LM Studio: GET /api/v1/models (https://lmstudio.ai/docs/developer/rest/list, from 0.4.0); Claude Code through its
   /v1/messages (https://lmstudio.ai/docs/integrations/claude-code, from 0.4.1). Codex starts both with
   --oss --local-provider (https://learn.chatgpt.com/docs/cli/reference). Another server: GET /v1/models, and Codex
   with a provider of its own (https://developers.openai.com/codex/config-advanced). All checked 2026-12-11. */
const LOCAL = {
  ollama: { n: 'Ollama', logo: 'ollama', at: 'http://127.0.0.1:11434',
    run: { claude: { kind: 'anthropic', base: 'http://localhost:11434', token: 'ollama', min: '0.14.0' }, codex: { kind: 'oss', provider: 'ollama', min: '0.13.4' } } },
  lmstudio: { n: 'LM Studio', logo: 'lmstudio', at: 'http://127.0.0.1:1234',
    run: { claude: { kind: 'anthropic', base: 'http://localhost:1234', token: 'lmstudio', env: { CLAUDE_CODE_ATTRIBUTION_HEADER: '0' } }, codex: { kind: 'oss', provider: 'lmstudio' } } },
  other: { n: 'Server on this computer', logo: null, run: { codex: { kind: 'responses', local: true } } },
};

const ID = /^ai-[0-9a-f]{8}$/;
const MODEL = /^[\w.:/@+~\[\]-]{1,160}$/;
const keyOk = k => typeof k === 'string' && k.length >= 8 && k.length <= 4096 && !/[\s\0]/.test(k);
const isLocal = u => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) && ['127.0.0.1', 'localhost', '[::1]'].includes(x.hostname) && !x.username && !x.password } catch { return false } };
const webOk = u => { try { const x = new URL(u); return !x.username && !x.password && (x.protocol === 'https:' || (x.protocol === 'http:' && isLocal(u))) } catch { return false } };
const trim = u => String(u || '').trim().replace(/\/+$/, '');
const short = m => String(m || '').split('/').pop().replace(/\[1m\]$/, '');
const older = (v, min) => { const a = String(v || '').split(/[.-]/).map(n => parseInt(n, 10) || 0), b = min.split('.').map(Number); for (let i = 0; i < 3; i++) if ((a[i] || 0) !== b[i]) return (a[i] || 0) < b[i]; return false };
const toml = s => JSON.stringify(String(s));

/* The launch plan: what to add to an agent's command line, and the variables it gets. Pure, for the checks.
   args: the command line as SI would start the agent on its own sign-in (['claude', '--session-id', id, 'hi']).
   model: the model a session on a local AI runs. ctx.geminiHome: Gemini CLI's settings folder for an API key. */
function plan(ai, key, args, model, ctx = {}) {
  const ag = AGENTS[ai && ai.agent];
  if (!ag || !Array.isArray(args) || args[0] !== ag.cmd) return { error: `That AI runs in ${ag ? ag.n : 'another agent'}.` };
  const p = ai.kind === 'key' && ai.provider !== 'custom' ? PROVIDERS.find(x => x.id === ai.provider) : null;
  const way = ai.kind === 'local' ? LOCAL[ai.server] && LOCAL[ai.server].run[ai.agent] : ai.provider === 'custom' ? CUSTOM[ai.agent] : p && p.run[ai.agent];
  if (!way) return { error: 'SI doesn’t know how to start that AI.' };
  const m = (ai.kind === 'local' ? model : ai.model) || way.model || '';
  if (m && !MODEL.test(m)) return { error: 'That model name has characters SI won’t pass on.' };
  if (!m && (way.need || ai.kind === 'local')) return { error: 'Pick a model for this AI first.' };
  if (ai.kind === 'key' && !keyOk(key)) return { error: 'SI can’t find this AI’s key. Change it in Agents.' };
  const base = ai.kind === 'local' && ai.server === 'other' ? `${trim(ai.base)}/v1` : ai.base || way.base || '';
  const env = {}, unset = [], extra = [];
  const res = KINDS[way.kind]({ ai, key: ai.kind === 'key' ? key : '', model: m, base, way, env, unset, extra, ctx, name: ai.n || (p && p.n) || 'SI' });
  if (res && res.error) return res;
  // after the command, or after its subcommand: `codex resume <id>` takes its options after resume
  const at = ai.agent === 'codex' && args[1] === 'resume' ? 2 : 1;
  return { argv: [...args.slice(0, at), ...extra, ...args.slice(at)], env, unset };
}
// Claude Code's model settings (https://code.claude.com/docs/en/model-config): each one SI doesn't set is cleared, so
// one in your own environment doesn't send this AI a model name it doesn't have
const CC_MODELS = ['ANTHROPIC_MODEL', 'ANTHROPIC_DEFAULT_MODEL', 'ANTHROPIC_DEFAULT_OPUS_MODEL', 'ANTHROPIC_DEFAULT_SONNET_MODEL', 'ANTHROPIC_DEFAULT_FABLE_MODEL', 'ANTHROPIC_DEFAULT_HAIKU_MODEL', 'CLAUDE_CODE_SUBAGENT_MODEL', 'ANTHROPIC_SMALL_FAST_MODEL'];
const KINDS = {
  // https://code.claude.com/docs/en/llm-gateway-connect: ANTHROPIC_AUTH_TOKEN goes out as Authorization: Bearer and wins
  // over a saved sign-in at once. The cloud switches outrank it, so they're cleared; ANTHROPIC_API_KEY is set empty, as
  // OpenRouter's and Ollama's guides say. The subprocess scrub keeps the key out of the commands Claude Code runs, so it
  // can't land in a transcript (https://code.claude.com/docs/en/env-vars#what-the-subprocess-environment-scrub-removes)
  anthropic({ key, model, base, way, env, unset }) {
    env.ANTHROPIC_AUTH_TOKEN = way.token || key; env.ANTHROPIC_API_KEY = '';
    if (base) env.ANTHROPIC_BASE_URL = base; else unset.push('ANTHROPIC_BASE_URL');
    if (model) {
      env.ANTHROPIC_MODEL = model;
      if (!way.one) {
        for (const k of ['ANTHROPIC_DEFAULT_OPUS_MODEL', 'ANTHROPIC_DEFAULT_SONNET_MODEL', 'ANTHROPIC_DEFAULT_FABLE_MODEL']) env[k] = model;
        env.ANTHROPIC_DEFAULT_HAIKU_MODEL = way.small || model;
        env.CLAUDE_CODE_SUBAGENT_MODEL = way.small && way.sub ? way.small : model;
      }
    }
    for (const k of CC_MODELS) if (!(k in env)) unset.push(k);
    unset.push('CLAUDE_CODE_USE_BEDROCK', 'CLAUDE_CODE_USE_VERTEX', 'CLAUDE_CODE_USE_FOUNDRY', 'ANTHROPIC_CUSTOM_HEADERS');
    Object.assign(env, way.env || {});
    if (key) env.CLAUDE_CODE_SUBPROCESS_ENV_SCRUB = '1';
  },
  // Codex: a provider of SI's own, on the command line (-c takes TOML, so a whole table fits; ids with a dot and the
  // built-in ones are refused). The key's variable is kept out of the commands Codex runs
  // (https://developers.openai.com/codex/config-advanced, shell_environment_policy.filters)
  responses({ ai, key, model, base, way, env, extra, name }) {
    if (!webOk(base) || (way.local && !isLocal(base))) return { error: 'That address isn’t one SI will use.' };
    const id = ai.kind === 'local' ? 'si-local' : `si-${ai.provider}`;
    const t = [`name=${toml(name)}`, `base_url=${toml(base)}`, ...(key ? ['env_key="SI_AI_KEY"'] : []), 'wire_api="responses"'];
    extra.push('-c', `model_providers.${id}={${t.join(', ')}}`, '-c', `model_provider=${toml(id)}`);
    if (key) { env.SI_AI_KEY = key; extra.push('-c', 'shell_environment_policy.filters.SI_AI_KEY="exclude"') }
    if (model) extra.push('-m', model);
  },
  // Codex's own way to a model server on this computer. SI only offers a model the server already has, so Codex never
  // has to download one
  oss({ model, way, extra }) { extra.push('--oss', '--local-provider', way.provider, '-m', model) },
  // Gemini CLI takes its sign-in method from its settings before GEMINI_API_KEY, and choosing another on its first
  // screen deletes your Google sign-in. So it runs with settings of SI's own (GEMINI_CLI_HOME), which say "API key"
  gemini({ key, model, env, unset, extra, ctx }) {
    if (!ctx.geminiHome) return { error: 'SI couldn’t set Gemini CLI up for an API key.' };
    env.GEMINI_API_KEY = key; env.GEMINI_CLI_HOME = ctx.geminiHome;
    unset.push('GOOGLE_API_KEY', 'GOOGLE_GENAI_USE_VERTEXAI', 'GOOGLE_GENAI_USE_GCA', 'GOOGLE_GEMINI_BASE_URL', 'GEMINI_CLI_AUTH_OVERRIDE', 'GEMINI_DEFAULT_AUTH_TYPE');
    if (model) extra.push('-m', model);
  },
};

/* keys on disk: ais.json has the list (no secrets), ai-keys.json the keys, both 0600 in userData */
function store({ dir, safe }) {
  const LIST = path.join(dir, 'ais.json'), KEYS = path.join(dir, 'ai-keys.json');
  const read = async f => { try { return JSON.parse(await fsp.readFile(f, 'utf8')) } catch { return null } };
  async function write(f, o) {
    await fsp.mkdir(dir, { recursive: true, mode: 0o700 });
    const t = `${f}.${process.pid}.${crypto.randomBytes(4).toString('hex')}`;
    const fh = await fsp.open(t, 'wx', 0o600);
    try { await fh.writeFile(JSON.stringify(o, null, 2) + '\n'); await fh.sync() } finally { await fh.close() }
    await fsp.rename(t, f); await fsp.chmod(f, 0o600);
  }
  // a real keyring, not Electron's fallback, which "encrypts" with a password written into Chromium itself
  const keyring = () => { try { return !!(safe && safe.available() && !['basic_text', 'unknown', ''].includes(safe.backend())) } catch { return false } };
  return {
    keyring,
    async list() { const j = await read(LIST); return j && Array.isArray(j.ais) ? j.ais.filter(a => a && ID.test(a.id || '')) : [] },
    async save(ais) { await write(LIST, { version: 1, ais }) },
    async key(id) {
      const j = await read(KEYS), e = j && j.keys && j.keys[id];
      if (!e) return null;
      if (e.k === 'file') return e.v;
      if (e.k === 'keyring') { if (!keyring()) return null; try { return safe.decrypt(Buffer.from(e.v, 'base64')) } catch { return null } }
      return null;
    },
    async setKey(id, v) {
      const j = (await read(KEYS)) || { version: 1, keys: {} }; j.keys = j.keys || {};
      j.keys[id] = keyring() ? { k: 'keyring', v: safe.encrypt(v).toString('base64') } : { k: 'file', v };
      await write(KEYS, j);
    },
    async dropKey(id) { const j = await read(KEYS); if (!j || !j.keys || !j.keys[id]) return; delete j.keys[id]; await write(KEYS, j) },
    files: { LIST, KEYS },
  };
}

/* handing a session its variables: a file in a folder only you can open, named on the wrapper's command line */
function handoff({ runDir, airun, python = '/usr/bin/python3' }) {
  const ready = () => {
    fs.mkdirSync(runDir, { recursive: true, mode: 0o700 });
    const s = fs.lstatSync(runDir);
    if (!s.isDirectory() || s.uid !== process.getuid()) throw new Error('SI’s folder for starting sessions isn’t its own.');
    if (s.mode & 0o077) fs.chmodSync(runDir, 0o700);
    return runDir;
  };
  return {
    // the wrapper's command line around the agent's. The file goes after a minute whether it was used or not
    give(p) {
      const f = path.join(ready(), crypto.randomBytes(18).toString('hex') + '.json');
      const fd = fs.openSync(f, fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL | fs.constants.O_NOFOLLOW, 0o600);
      try { fs.writeSync(fd, JSON.stringify({ env: p.env, unset: p.unset })) } finally { fs.closeSync(fd) }
      const drop = () => { try { fs.unlinkSync(f) } catch { } };
      setTimeout(drop, 60000).unref();
      return { argv: [python, '-I', airun, f, '--', ...p.argv], drop };
    },
    clear() { try { for (const n of fs.readdirSync(runDir)) if (/^[0-9a-f]{36}\.json$/.test(n)) fs.unlinkSync(path.join(runDir, n)) } catch { } },
  };
}

/* the network: one request, with a time limit, and no redirects (a key goes only where the table says) */
async function get(fetch, url, headers = {}, ms = 8000) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms);
  try {
    const r = await fetch(url, { headers, signal: ac.signal, redirect: 'error' });
    const text = (await r.text()).slice(0, 4 << 20);
    let json = null; try { json = JSON.parse(text) } catch { }
    return { status: r.status, text, json };
  } catch { return { status: 0, why: ac.signal.aborted ? 'no answer in time' : 'couldn’t connect' } } finally { clearTimeout(t) }
}

/* dir: userData. safe: safeStorage, wrapped. fetch: the network. exec(cmd, args): an agent's own command, with what it
   printed and its exit code. which(): which agents are installed. home: where the agents keep their settings.
   runDir, airun, python: the handover to the wrapper. stub: in a test run, where the stand-in providers and servers
   are (a test run reaches nothing else). */
function create({ dir, safe, fetch, exec, which, home, runDir, airun, python, stub = null, test = false }) {
  const st = store({ dir, safe }), ho = handoff({ runDir, airun, python });
  const geminiHome = path.join(dir, 'gemini');
  // in a test run, https://api.x.ai/v1/models becomes <stub>/api.x.ai/v1/models; without a stub, nothing goes out
  const net = u => { if (!test) return u; if (!stub) return null; const x = new URL(u); return `${stub}/${x.hostname.replace(/[[\]]/g, '')}${x.port ? '-' + x.port : ''}${x.pathname}${x.search}` };
  const call = (u, h, ms) => { const n = net(u); return n ? get(fetch, n, h, ms) : Promise.resolve({ status: 0, why: 'a test run reaches no network' }) };
  const local = (u, ms = 1500) => isLocal(u) ? call(u, {}, ms) : Promise.resolve({ status: 0, why: 'not on this computer' });
  let lock = Promise.resolve();
  const one = f => { const r = lock.then(f, f); lock = r.catch(() => { }); return r };

  const nameOf = a => a.kind === 'local' ? (a.server === 'other' ? `Server at ${new URL(a.base).host}` : LOCAL[a.server].n) : a.provider === 'custom' ? new URL(a.base).host : PROVIDERS.find(p => p.id === a.provider).n;
  const pub = a => ({ id: a.id, kind: a.kind, provider: a.provider || null, server: a.server || null, agent: a.agent, n: a.n, last4: a.last4 || null,
    model: a.model || null, models: a.models || [], checked: !!a.checked, host: a.base ? new URL(a.base).host : null });
  const where = () => dir.startsWith(home + path.sep) ? '~' + dir.slice(home.length) : dir;

  // one request that needs the key: refused (401 or 403) means the key doesn't work
  async function check(p, key, base, agent) {
    let c = p && p.check;
    if (!p) c = { url: agent === 'claude' ? `${trim(base)}/v1/models` : `${trim(base)}/models`, auth: 'bearer', headers: agent === 'claude' ? { 'anthropic-version': '2026-10-21' } : {} };
    if (!c) return { ok: false, none: true };
    const h = { ...(c.headers || {}), ...(c.auth === 'goog' ? { 'x-goog-api-key': key } : { Authorization: `Bearer ${key}` }) };
    const r = await call(c.url, h, 10000);
    if (r.status >= 200 && r.status < 300) return { ok: true };
    if (r.status === 401 || r.status === 403) return { refused: true };
    return { ok: false, why: r.status ? `it answered ${r.status}` : r.why };
  }

  // what the page may know about each provider: everything but how SI starts it
  const table = () => ({
    providers: PROVIDERS.map(p => ({ id: p.id, n: p.n, logo: p.logo, q: p.q || '', d: p.d || '', check: !!p.check,
      run: Object.fromEntries(Object.entries(p.run).map(([a, w]) => [a, { need: !!w.need, model: w.model || '', models: w.models || [] }])) })),
    local: Object.fromEntries(Object.entries(LOCAL).map(([k, s]) => [k, { n: s.n, logo: s.logo, agents: Object.keys(s.run) }])),
  });

  async function list() { return { ais: (await st.list()).map(pub), keyring: st.keyring(), where: where(), ...table() } }

  // Is each installed agent signed in on its own? Only the exit code and the kind of sign-in are read, never a token
  let subCache = null;
  async function subs(fresh) {
    if (!fresh && subCache && Date.now() - subCache.t < 20000) return subCache.v;
    const w = await which(), out = {};
    await Promise.all(Object.keys(SUBS).filter(a => w[a]).map(async a => { out[a] = await status(a) }));
    subCache = { t: Date.now(), v: out };
    return out;
  }
  async function status(a) {
    if (a === 'claude') {
      const r = await exec('claude', ['auth', 'status', '--json']); let j = null; try { j = JSON.parse(r.out) } catch { }
      return { in: r.code === 0, how: j && typeof j.authMethod === 'string' ? j.authMethod.slice(0, 20) : null };
    }
    if (a === 'codex') {
      const r = await exec('codex', ['login', 'status']), t = `${r.err}\n${r.out}`;
      return { in: r.code === 0, how: r.code ? null : /Logged in using ChatGPT/.test(t) ? 'chatgpt' : /API key/.test(t) ? 'api_key' : 'other' };
    }
    const g = path.join(process.env.GEMINI_CLI_HOME || home, '.gemini');
    let s = null; try { s = JSON.parse(await fsp.readFile(path.join(g, 'settings.json'), 'utf8')) } catch { }
    const type = s && s.security && s.security.auth && s.security.auth.selectedType;
    const creds = await fsp.access(path.join(g, 'oauth_creds.json')).then(() => true, () => false);
    return { in: type === 'oauth-personal' && creds, how: type === 'oauth-personal' ? 'google' : typeof type === 'string' ? type.slice(0, 30) : null };
  }

  // the servers SI knows, looked for now (only when you open "On this computer")
  async function found() {
    const ol = (async () => {
      const at = LOCAL.ollama.at, sig = await local(at + '/');
      if (sig.status !== 200 || !/^Ollama is running/.test(sig.text || '')) return { server: 'ollama', found: false };
      const [v, t] = await Promise.all([local(at + '/api/version'), local(at + '/api/tags', 4000)]);
      const version = v.json && typeof v.json.version === 'string' ? v.json.version.slice(0, 20) : null;
      const models = t.json && Array.isArray(t.json.models) ? t.json.models.map(m => m && m.name).filter(n => typeof n === 'string' && MODEL.test(n)) : [];
      const ways = {}; for (const [a, w] of Object.entries(LOCAL.ollama.run)) ways[a] = !w.min || (version && !older(version, w.min)) ? { ok: true } : { need: w.min };
      return { server: 'ollama', found: true, version, models, ways };
    })();
    const lm = (async () => {
      const r = await local(LOCAL.lmstudio.at + '/api/v1/models', 4000), L = r.json && Array.isArray(r.json.models) ? r.json.models : null;
      if (r.status !== 200 || !L || !L.every(m => m && typeof m.key === 'string' && typeof m.type === 'string')) return { server: 'lmstudio', found: false };
      const models = L.filter(m => m.type === 'llm').map(m => m.key).filter(k => MODEL.test(k));
      return { server: 'lmstudio', found: true, version: null, models, ways: { claude: { ok: true }, codex: { ok: true } } };
    })();
    return { servers: await Promise.all([ol, lm]) };
  }
  // another server, at an address on this computer you give
  async function probe(u) {
    const b = trim(u).replace(/\/v1$/, '');
    if (!isLocal(b)) return { error: 'That address isn’t on this computer. Use localhost or 127.0.0.1.' };
    const r = await local(b + '/v1/models', 4000), L = r.json && Array.isArray(r.json.data) ? r.json.data : null;
    if (r.status !== 200 || !L) return { error: r.status ? `Nothing at ${new URL(b).host} lists models (it answered ${r.status}).` : `Nothing answers at ${new URL(b).host}.` };
    return { base: b, models: L.map(m => m && m.id).filter(n => typeof n === 'string' && MODEL.test(n)) };
  }

  const newId = () => 'ai-' + crypto.randomBytes(4).toString('hex');
  async function add(o) {
    o = o && typeof o === 'object' ? o : {};
    const ag = o.agent;
    if (!AGENTS[ag]) return { error: 'Pick the agent it runs in.' };
    if (o.kind === 'key') {
      const custom = o.provider === 'custom', p = custom ? null : PROVIDERS.find(x => x.id === o.provider);
      if (!custom && !p) return { error: 'SI doesn’t know that provider.' };
      const way = custom ? CUSTOM[ag] : p.run[ag];
      if (!way) return { error: `${custom ? 'That kind of address' : p.n} doesn’t run in ${AGENTS[ag].n}.` };
      const key = typeof o.key === 'string' ? o.key.trim() : '';
      if (!keyOk(key)) return { error: 'That doesn’t look like a key.' };
      const model = typeof o.model === 'string' ? o.model.trim() : '';
      if (model && !MODEL.test(model)) return { error: 'That model name has characters SI won’t pass on.' };
      if (!model && way.need && !way.model) return { error: 'Name the model to use.' };
      const base = custom ? trim(o.base) : '';
      if (custom && !webOk(base)) return { error: 'Give an https address, or http on this computer.' };
      const c = await check(p, key, base, ag);
      if (c.refused) return { error: `${custom ? new URL(base).host : p.n} turned that key down.`, refused: true };
      return one(async () => {
        const L = await st.list(), last4 = key.slice(-4);
        if (L.some(a => a.kind === 'key' && a.provider === o.provider && a.agent === ag && a.last4 === last4 && (a.base || '') === base && (a.model || '') === (model || way.model || ''))) return { error: 'That AI is here already.' };
        const a = { id: newId(), kind: 'key', provider: o.provider, agent: ag, model: model || way.model || '', ...(custom ? { base } : {}), last4, checked: c.ok ? Date.now() : 0, added: Date.now() };
        a.n = nameOf(a);
        await st.setKey(a.id, key); L.push(a); await st.save(L);
        return { ok: true, ai: pub(a), checked: !!c.ok, none: !!c.none, why: c.why || null };
      });
    }
    if (o.kind === 'local') {
      const s = LOCAL[o.server];
      if (!s || !s.run[ag]) return { error: `That server doesn’t run in ${AGENTS[ag].n}.` };
      let models, base = '';
      if (o.server === 'other') { const r = await probe(o.base); if (r.error) return r; models = r.models; base = r.base }
      else {
        const f = (await found()).servers.find(x => x.server === o.server);
        if (!f || !f.found) return { error: `${s.n} isn’t running on this computer.` };
        if (f.ways[ag] && f.ways[ag].need) return { error: `Update ${s.n} to ${f.ways[ag].need} to use it with ${AGENTS[ag].n}.` };
        models = f.models;
      }
      if (!models.length) return { error: `${o.server === 'other' ? 'That server' : s.n} has no models yet.` };
      return one(async () => {
        const L = await st.list();
        if (L.some(a => a.kind === 'local' && a.server === o.server && a.agent === ag && (a.base || '') === base)) return { error: 'That AI is here already.' };
        const a = { id: newId(), kind: 'local', server: o.server, agent: ag, ...(base ? { base } : {}), models: models.slice(0, 200), added: Date.now() };
        a.n = nameOf(a); L.push(a); await st.save(L);
        return { ok: true, ai: pub(a) };
      });
    }
    return { error: 'Pick what kind of AI it is.' };
  }
  async function changeKey(id, key) {
    const a = (await st.list()).find(x => x.id === id);
    if (!a || a.kind !== 'key') return { error: 'That AI is gone.' };
    key = typeof key === 'string' ? key.trim() : '';
    if (!keyOk(key)) return { error: 'That doesn’t look like a key.' };
    const p = a.provider === 'custom' ? null : PROVIDERS.find(x => x.id === a.provider);
    const c = await check(p, key, a.base, a.agent);
    if (c.refused) return { error: `${a.n} turned that key down.`, refused: true };
    return one(async () => {
      const L = await st.list(), b = L.find(x => x.id === id); if (!b) return { error: 'That AI is gone.' };
      await st.setKey(id, key); b.last4 = key.slice(-4); b.checked = c.ok ? Date.now() : 0; await st.save(L);
      return { ok: true, ai: pub(b), checked: !!c.ok, none: !!c.none, why: c.why || null };
    });
  }
  async function remove(id) {
    return one(async () => {
      const L = await st.list(), i = L.findIndex(x => x.id === id); if (i < 0) return { ok: true };
      const [a] = L.splice(i, 1); await st.save(L); await st.dropKey(id);
      return { ok: true, n: a.n };
    });
  }
  // the model has to be on the server's list right now: Codex would download one that's missing
  async function onServer(a, model) {
    if (a.server === 'other') { const r = await probe(a.base); return r.error ? r : r.models.includes(model) ? {} : { error: `${model} isn’t on that server any more.` } }
    const f = (await found()).servers.find(x => x.server === a.server);
    if (!f || !f.found) return { error: `${LOCAL[a.server].n} isn’t running. Start it, then start the session again.` };
    return f.models.includes(model) ? {} : { error: `${model} isn’t in ${LOCAL[a.server].n} any more.` };
  }
  // the wrapper's command line for a session on an AI. gone: the AI was removed
  async function launch(ref, args) {
    const a = ref && ID.test(ref.id || '') ? (await st.list()).find(x => x.id === ref.id) : null;
    if (!a) return { error: 'That AI was removed.', gone: true };
    const model = a.kind === 'local' && typeof ref.model === 'string' ? ref.model : '';
    if (a.kind === 'local') { if (!MODEL.test(model)) return { error: 'Pick a model for this AI first.' }; const r = await onServer(a, model); if (r.error) return r }
    const key = a.kind === 'key' ? await st.key(a.id) : null;
    if (a.kind === 'key' && !key) return { error: 'SI can’t read this AI’s key. If it was kept in your keyring, open the keyring, or change the key in Agents.' };
    if (a.agent === 'gemini') await geminiReady();
    const p = plan(a, key, args, model, { geminiHome });
    if (p.error) return p;
    return ho.give(p);
  }
  // Gemini CLI's settings for an API key, in SI's folder: the sign-in method, and the key kept out of what it runs
  async function geminiReady() {
    const d = path.join(geminiHome, '.gemini'), f = path.join(d, 'settings.json');
    await fsp.mkdir(d, { recursive: true, mode: 0o700 });
    let s = {}; try { s = JSON.parse(await fsp.readFile(f, 'utf8')) || {} } catch { }
    s.security = s.security || {}; s.security.auth = { ...(s.security.auth || {}), selectedType: 'gemini-api-key' };
    s.security.environmentVariableRedaction = { ...(s.security.environmentVariableRedaction || {}), enabled: true, blocked: ['GEMINI_API_KEY'] };
    await fsp.writeFile(f, JSON.stringify(s, null, 2) + '\n', { mode: 0o600 });
  }
  const keyPage = id => { const p = PROVIDERS.find(x => x.id === id); return p ? p.key : null };

  return { list, subs, found, probe, add, changeKey, remove, launch, keyPage, clear: ho.clear, files: st.files, geminiHome };
}

module.exports = { create, plan, store, handoff, get, PROVIDERS, LOCAL, CUSTOM, SUBS, AGENTS, isLocal, webOk, keyOk, short, trim, older };
