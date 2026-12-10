#!/usr/bin/env python3
"""Stand-ins for the commands connectors and scheduled sessions run, for the checks. Nothing real is called.

    clis.py <claude|codex|gemini> <args>   an agent: `mcp add/remove/login` change a made-up config under $HOME the way the
                                           agent's own would; anything else starts the stand-in agent (agent.py idle)
    clis.py systemctl <args>               does nothing, successfully
    clis.py notify-send <args>             does nothing; prints "default" (Open was clicked) if SI_NOTIFY_CLICK is set

Each call is one line in $SI_CALLS, when that's set: {"cmd": ..., "args": [...]}. A login prints a sign-in address,
waits a moment as if you were signing in, then keeps a made-up token (SI_LOGIN_FAIL=1: it fails instead).
"""
import json, os, re, sys, time

HOME = os.path.expanduser('~')
HERE = os.path.dirname(os.path.abspath(__file__))


def record(cmd, args):
    f = os.environ.get('SI_CALLS')
    if f:
        with open(f, 'a') as o:
            o.write(json.dumps({'cmd': cmd, 'args': args, 'cwd': os.getcwd(), 't': time.time()}) + '\n')


def load(p, empty):
    try:
        return json.load(open(p))
    except (OSError, ValueError):
        return empty


def save(p, o):
    os.makedirs(os.path.dirname(p), exist_ok=True)
    json.dump(o, open(p, 'w'), indent=2)


def opts(args):
    """The name and the address or command of mcp add, past its flags."""
    rest, cmd, i = [], None, 0
    while i < len(args):
        a = args[i]
        if a == '--':
            cmd = args[i + 1:]; break
        if a in ('-s', '--scope', '-t', '--transport', '-e', '--env', '-H', '--header', '--url'):
            if a == '--url':
                rest.append(args[i + 1])
            i += 2; continue
        if a.startswith('-'):
            i += 1; continue
        rest.append(a); i += 1
    name = rest[0] if rest else None
    url = next((x for x in rest[1:] if re.match(r'^https?://', x)), None)
    if cmd is None and len(rest) > 1 and not url:
        cmd = rest[1:]
    return name, url, cmd


def mcp(agent, args):
    sub, rest = (args[0] if args else ''), args[1:]
    files = {'claude': os.path.join(HOME, '.claude.json'), 'gemini': os.path.join(HOME, '.gemini', 'settings.json')}
    toml = os.path.join(HOME, '.codex', 'config.toml')
    if sub == 'add':
        name, url, cmd = opts(rest)
        if not name:
            print('error: missing name', file=sys.stderr); return 1
        if agent == 'codex':
            t = open(toml).read() if os.path.exists(toml) else ''
            if f'[mcp_servers.{name}]' in t:
                print(f'Error: MCP server {name} already exists', file=sys.stderr); return 1
            body = f'url = "{url}"\n' if url else f'command = "{cmd[0]}"\nargs = {json.dumps(cmd[1:])}\n'
            os.makedirs(os.path.dirname(toml), exist_ok=True)
            open(toml, 'a').write(f'\n[mcp_servers.{name}]\n{body}')
        else:
            c = load(files[agent], {})
            c.setdefault('mcpServers', {})[name] = ({'type': 'http', 'url': url} if agent == 'claude' else {'httpUrl': url}) if url else {'command': cmd[0], 'args': cmd[1:]}
            save(files[agent], c)
        print(f'Added MCP server {name}'); return 0
    if sub == 'remove':
        name = next((x for x in rest if not x.startswith('-') and x not in ('user', 'local', 'project')), None)
        if agent == 'codex':
            t = open(toml).read() if os.path.exists(toml) else ''
            t2 = re.sub(r'\n?\[mcp_servers\.' + re.escape(name or '') + r'\][^\[]*', '', t)
            if t2 == t:
                print(f'No MCP server named {name}', file=sys.stderr); return 1
            open(toml, 'w').write(t2)
        else:
            c = load(files[agent], {})
            if name not in c.get('mcpServers', {}):
                print(f'No MCP server named {name}', file=sys.stderr); return 1
            del c['mcpServers'][name]; save(files[agent], c)
        print(f'Removed MCP server {name}'); return 0
    if sub == 'login' and agent in ('claude', 'codex'):
        name = next((x for x in rest if not x.startswith('-')), None)
        print(f'Opening your browser to sign in to {name}. If it did not open, visit:\nhttps://example.test/oauth/authorize?server={name}', flush=True)
        time.sleep(float(os.environ.get('SI_LOGIN_SECS', 1.2)))
        if os.environ.get('SI_LOGIN_FAIL'):
            print('Sign-in was cancelled.', file=sys.stderr); return 1
        if agent == 'claude':
            p = os.path.join(HOME, '.claude', '.credentials.json'); c = load(p, {})
            c.setdefault('mcpOAuth', {})[f'{name}|test'] = {'serverName': name, 'accessToken': 'made-up-for-the-checks'}
        else:
            p = os.path.join(HOME, '.codex', '.credentials.json'); c = load(p, {})
            c[f'{name}|test'] = {'access_token': 'made-up-for-the-checks'}
        save(p, c)
        print('Signed in.'); return 0
    print(f'{agent} mcp {sub}: not in the stand-in', file=sys.stderr); return 1


def main(argv):
    cmd, args = argv[0], argv[1:]
    record(cmd, args)
    if cmd in ('claude', 'codex', 'gemini'):
        if args[:1] == ['mcp']:
            return mcp(cmd, args[1:])
        os.execv(sys.executable, [sys.executable, '-I', os.path.join(HERE, 'agent.py'), 'idle', cmd, *args])
    if cmd == 'notify-send':
        if os.environ.get('SI_NOTIFY_CLICK'):
            print('default')
        return 0
    return 0  # systemctl, systemd-run


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
