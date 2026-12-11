#!/usr/bin/env python3
"""The end-to-end check of AIs, from outside SI (ai.sh has take.sh start it next to SI, with take.sh's temporary folder).

When ai.js has started its sessions it writes ai-ready.json; this then looks at what SI did, the way someone else on
the computer could:

    what each stand-in agent was started with (clis.py writes the names of the AI variables it got, and of a key only
    whether it was the made-up test key)
    that the key is in no process's command line, in neither tmux's global environment nor a session's, and in the
    environment of no process but the agents started on it
    that the hand-over files are gone, and what's left in SI's folder: sessions.json without the key, the key only in
    ai-keys.json, and only in plain text there when Electron has no keyring
    that the phone's line (si rpc) lists AIs and starts a session on one, and is refused adding, changing and removing

and writes ai-checked.json. After ai_after.js restarted the sessions (ai-restarted.json) it checks those, and writes
ai-checked2.json with every result. One line per check goes to stdout too.
"""
import json, os, re, socket, stat, subprocess, sys, time

W = sys.argv[1]
H = os.path.join(W, 'home')
KEY = 'sk-test-si-0000'
UD = os.path.join(H, '.config', 'SI')
results = []
KEYED = []   # the tmux sessions on a key


def ok(k, v, seen=None):
    results.append([k, bool(v)])
    print(f"ai-check {'ok  ' if v else 'FAIL'} {k}{'' if v or seen is None else ' ' + json.dumps(seen, default=str)[:600]}", flush=True)


def wait(name, secs):
    p = os.path.join(W, name)
    for _ in range(secs * 4):
        if os.path.exists(p):
            time.sleep(0.3)
            return json.load(open(p))
        time.sleep(0.25)
    return None


def calls():
    try:
        return [json.loads(l) for l in open(os.path.join(W, 'calls.jsonl')) if l.strip()]
    except OSError:
        return []


def tmx(*a):
    env = {'HOME': H, 'PATH': '/usr/bin:/bin', 'TMUX_TMPDIR': os.path.join(W, 'tmux'), 'LANG': 'C.UTF-8'}
    return subprocess.run(['tmux', *a], env=env, capture_output=True, text=True, timeout=10).stdout


def procs():
    """Every process of mine: pid -> (parent, command line, environment)"""
    me, out = os.getuid(), {}
    for d in os.listdir('/proc'):
        if not d.isdigit():
            continue
        try:
            if os.stat(f'/proc/{d}').st_uid != me:
                continue
            cmd = open(f'/proc/{d}/cmdline', 'rb').read()
            env = open(f'/proc/{d}/environ', 'rb').read()
            ppid = int(open(f'/proc/{d}/stat').read().rsplit(')', 1)[1].split()[1])
            out[int(d)] = (ppid, cmd, env)
        except (OSError, ValueError, IndexError):
            pass
    return out


def under(P, pid, roots):
    seen = set()
    while pid and pid not in seen:
        if pid in roots:
            return True
        seen.add(pid)
        pid = P.get(pid, (0,))[0]
    return False


def nowhere(tag, sessions_with_key):
    """the key: in no command line; in the environment of only the panes of the sessions on a key"""
    P = procs()
    ok(f'{tag}-no-key-in-argv', not any(KEY.encode() in c for _, c, _ in P.values()),
       [c.decode(errors='replace')[:200] for _, c, _ in P.values() if KEY.encode() in c])
    panes = {}
    for l in tmx('list-panes', '-a', '-F', '#{session_name} #{pane_pid}').splitlines():
        n, _, p = l.partition(' ')
        if p.isdigit():
            panes[n] = int(p)
    roots = {panes[n] for n in sessions_with_key if n in panes}
    stray = [(pid, c.decode(errors='replace')[:120]) for pid, (_, c, e) in P.items() if KEY.encode() in e and not under(P, pid, roots)]
    ok(f'{tag}-key-env-only-in-its-agents', not stray, stray)
    g = tmx('show-environment', '-g')
    per = ''.join(tmx('show-environment', '-t', n) for n in panes)
    ok(f'{tag}-not-in-tmux-env', KEY not in g and KEY not in per and 'ANTHROPIC_AUTH_TOKEN' not in g + per and 'SI_AI_KEY' not in g + per, None)
    run = os.path.join(W, 'run')
    ok(f'{tag}-handover-gone', os.path.isdir(run) and stat.S_IMODE(os.stat(run).st_mode) == 0o700 and not os.listdir(run), os.listdir(run) if os.path.isdir(run) else None)
    return panes


def env_of(c, k):
    return (c.get('env') or {}).get(k)


def files_with_key(top):
    found = []
    for root, _, fs in os.walk(top):
        for f in fs:
            p = os.path.join(root, f)
            try:
                if os.path.islink(p) or os.path.getsize(p) > 64 << 20:
                    continue
                with open(p, 'rb') as fh:
                    if KEY.encode() in fh.read():
                        found.append(os.path.relpath(p, W))
            except OSError:
                pass
    return found


def rpc(reqs):
    s = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
    s.settimeout(20)
    s.connect(os.path.join(W, 'ctl.sock'))
    s.sendall(b'{"cmd":"rpc"}\n' + b''.join(json.dumps({'i': i + 1, 'c': c, 'a': a}).encode() + b'\n' for i, (c, a) in enumerate(reqs)))
    buf, got = b'', {}
    t0 = time.time()
    while len(got) < len(reqs) and time.time() - t0 < 30:
        d = s.recv(1 << 16)
        if not d:
            break
        buf += d
        while b'\n' in buf:
            l, buf = buf.split(b'\n', 1)
            m = json.loads(l)
            if 'i' in m:
                got[m['i']] = m.get('r')
    s.close()
    return [got.get(i + 1) for i in range(len(reqs))]


def first(r):
    S = r['sessions']
    by = {s['ai']['id'] + (('|' + s['ai']['model']) if s['ai'].get('model') else ''): s for s in S}
    A = r['ais']
    time.sleep(2)
    C = calls()
    agent = lambda name, f: [c for c in C if c['cmd'] == name and c.get('env') is not None and f(c)]

    s1 = by[A['or']]
    c = agent('claude', lambda c: c['args'][:2] == ['--session-id', s1['sid']])
    c = c[-1] if c else {}
    ok('claude-got-token', env_of(c, 'ANTHROPIC_AUTH_TOKEN') == {'empty': False, 'test': True, 'word': None}, c.get('env'))
    ok('claude-api-key-empty', env_of(c, 'ANTHROPIC_API_KEY') == {'empty': True, 'test': False, 'word': None}, c.get('env'))
    ok('claude-base', env_of(c, 'ANTHROPIC_BASE_URL') == 'https://openrouter.ai/api', c.get('env'))
    ok('claude-model', all(env_of(c, k) == 'moonshotai/kimi-k3' for k in ['ANTHROPIC_MODEL', 'ANTHROPIC_DEFAULT_OPUS_MODEL', 'ANTHROPIC_DEFAULT_SONNET_MODEL', 'ANTHROPIC_DEFAULT_FABLE_MODEL', 'ANTHROPIC_DEFAULT_HAIKU_MODEL', 'CLAUDE_CODE_SUBAGENT_MODEL']), c.get('env'))
    ok('claude-scrub', env_of(c, 'CLAUDE_CODE_SUBPROCESS_ENV_SCRUB') == '1', c.get('env'))
    ok('claude-args-untouched', c.get('args') == ['--session-id', s1['sid'], 'Add a weekly summary screen'], c.get('args'))

    s2 = by[A['ol'] + '|gpt-oss:20b']
    c = agent('codex', lambda c: '--oss' in c['args'])
    c = c[-1] if c else {}
    ok('ollama-codex-args', c.get('args') == ['--oss', '--local-provider', 'ollama', '-m', 'gpt-oss:20b', 'Run the export tests'], c.get('args'))
    ok('ollama-codex-no-keys', not any(isinstance(v, dict) and not v['empty'] for v in (c.get('env') or {}).values()), c.get('env'))

    c = agent('codex', lambda c: any(a.startswith('model_providers.si-openai=') for a in c['args']))
    c = c[-1] if c else {}
    a = c.get('args') or []
    ok('openai-codex-provider', a[:4] == ['-c', 'model_providers.si-openai={name="OpenAI", base_url="https://api.openai.com/v1", env_key="SI_AI_KEY", wire_api="responses"}', '-c', 'model_provider="si-openai"'], a)
    ok('openai-codex-filter', 'shell_environment_policy.filters.SI_AI_KEY="exclude"' in a and a[a.index('-m') + 1] == 'gpt-6.2-sol', a)
    ok('openai-codex-key', env_of(c, 'SI_AI_KEY') == {'empty': False, 'test': True, 'word': None} and env_of(c, 'OPENAI_API_KEY') is None, c.get('env'))

    c = agent('gemini', lambda c: True)
    c = c[-1] if c else {}
    ok('gemini-key', env_of(c, 'GEMINI_API_KEY') == {'empty': False, 'test': True, 'word': None}, c.get('env'))
    ok('gemini-home', env_of(c, 'GEMINI_CLI_HOME') == os.path.join(UD, 'gemini'), c.get('env'))
    gs = json.load(open(os.path.join(UD, 'gemini', '.gemini', 'settings.json')))
    ok('gemini-settings', gs['security']['auth']['selectedType'] == 'gemini-api-key', gs)

    keyed = [by[A['or']]['tmux'], by[A['oa']]['tmux'], by[A['gg']]['tmux']]
    KEYED[:] = keyed
    nowhere('running', keyed)

    sj = open(os.path.join(H, '.agents', 'si', 'sessions.json')).read()
    ok('sessions-json-no-key', KEY not in sj and A['or'] in sj, None)
    kf = os.path.join(UD, 'ai-keys.json')
    K = json.load(open(kf))
    kinds = {v['k'] for v in K['keys'].values()}
    ok('keys-file-mode', stat.S_IMODE(os.stat(kf).st_mode) == 0o600 and stat.S_IMODE(os.stat(UD).st_mode) & 0o077 == 0, oct(os.stat(kf).st_mode))
    allowed = {os.path.relpath(kf, W)} if kinds == {'file'} else set()
    print(f"ai-check note: keys kept as {sorted(kinds)} (keyring = Electron's safeStorage with a real keyring; file = 0600 plain text)", flush=True)
    if os.environ.get('SI_SHOTS_KEYRING'):
        ok('keyring-used', kinds == {'keyring'}, sorted(kinds))
    bad = [f for f in files_with_key(W) if f not in allowed]
    ok('key-nowhere-else-on-disk', not bad, bad)
    stub = [json.loads(l) for l in open(os.path.join(W, 'stub', 'stub.jsonl'))]
    ok('stub-local-no-key', all(not x['key'] for x in stub if x['path'].startswith('/127.0.0.1-')), [x for x in stub if x['path'].startswith('/127.0.0.1-') and x['key']])
    ok('stub-checks', any(x['path'] == '/openrouter.ai/api/v1/key' and x['good'] for x in stub) and any(x['path'] == '/openrouter.ai/api/v1/key' and x['key'] and not x['good'] for x in stub), None)

    # the phone's line
    refused = [('ai:add', [{'kind': 'key', 'provider': 'openrouter', 'agent': 'claude', 'key': KEY, 'model': 'm'}]), ('ai:key', [A['or'], KEY]),
               ('ai:remove', [A['or']]), ('ai:local', []), ('ai:probe', ['http://localhost:8000']), ('ai:open', ['openrouter'])]
    R = rpc(refused + [('ai:list', []), ('ai:subs', [])])
    ok('phone-refused', all(isinstance(x, dict) and x.get('error') == 'That can only be done on the computer itself.' for x in R[:len(refused)]), R[:len(refused)])
    L = R[len(refused)]
    ok('phone-lists', isinstance(L, dict) and any(a['id'] == A['or'] and a['last4'] == '0000' for a in L.get('ais', [])) and KEY not in json.dumps(L), L)
    ok('phone-subs', isinstance(R[-1], dict) and 'claude' in R[-1], R[-1])
    K2 = json.load(open(kf))
    ok('phone-changed-nothing', K2 == K and len(json.load(open(os.path.join(UD, 'ais.json')))['ais']) == 4, None)
    n0 = len(calls())
    R = rpc([('tmux:start', [{'id': 'rphone1', 'name': 'si-phone1', 'cwd': os.path.join(H, 'orbit'), 'args': ['claude', '--session-id', '0f0e0d0c-0000-4000-8000-0000000000aa'], 'cols': 100, 'rows': 30, 'ai': {'id': A['or']}}])])
    ok('phone-starts-on-ai', isinstance(R[0], dict) and not R[0].get('error'), R)
    time.sleep(2.5)
    c = [c for c in calls()[n0:] if c['cmd'] == 'claude' and c.get('env')]
    ok('phone-session-got-key', c and env_of(c[-1], 'ANTHROPIC_AUTH_TOKEN') == {'empty': False, 'test': True, 'word': None}, c)
    nowhere('phone', keyed + ['si-phone1'])
    tmx('kill-session', '-t', '=si-phone1')
    return len(calls())


def second(r, mark):
    time.sleep(3)
    new = [c for c in calls()[mark:] if c.get('env') is not None]
    c = [c for c in new if c['cmd'] == 'claude']
    c = c[-1] if c else {}
    ok('resume-same-ai', c.get('args', [])[:2] == ['--resume', r['s1']['sid']] and env_of(c, 'ANTHROPIC_AUTH_TOKEN') == {'empty': False, 'test': True, 'word': None} and env_of(c, 'ANTHROPIC_BASE_URL') == 'https://openrouter.ai/api', c)
    c = [c for c in new if c['cmd'] == 'codex']
    c = c[-1] if c else {}
    pane = tmx('list-panes', '-t', '=' + r['s2']['tmux'], '-F', '#{pane_pid}').strip()
    ok('gone-own-sign-in', c and '--oss' not in c['args'] and not any(a.startswith('model_provider') for a in c['args']) and not c['env'] and pane.isdigit(), c)
    # the OpenAI and Gemini sessions are still running from the first half
    nowhere('restarted', KEYED)


if __name__ == '__main__':
    r, mark = wait('ai-ready.json', 300), 0
    if r is None:
        ok('ai-ready', False, 'ai.js never handed over')
    else:
        try:
            mark = first(r)
        except Exception as e:
            ok('first-round-ran', False, repr(e))
    tmp = os.path.join(W, 'ai-checked.json.tmp')
    json.dump({'done': True, 'results': results}, open(tmp, 'w'))
    os.replace(tmp, os.path.join(W, 'ai-checked.json'))
    r = wait('ai-restarted.json', 300)
    if r is None:
        ok('ai-restarted', False, 'ai_after.js never handed over')
    else:
        try:
            second(r, mark)
        except Exception as e:
            ok('second-round-ran', False, repr(e))
    tmp = os.path.join(W, 'ai-checked2.json.tmp')
    json.dump({'done': True, 'results': results}, open(tmp, 'w'))
    os.replace(tmp, os.path.join(W, 'ai-checked2.json'))
    bad = [k for k, v in results if not v]
    print(f"ai-check: {len(results) - len(bad)} of {len(results)} passed{'; failed: ' + ', '.join(bad) if bad else ''}", flush=True)
