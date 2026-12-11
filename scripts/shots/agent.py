#!/usr/bin/env python3
"""A stand-in for an agent CLI, for the README's pictures. It never calls a real agent.

    agent.py idle <name> [args]   waits, and echoes what SI types into it. Like a busy agent it queues each message
                                  and takes it in a few seconds later, writing it to the conversation's transcript
                                  the way Claude Code (a queued_command) or Codex (a user message) does
                                  A Claude Code whose first message asks for the morning briefing writes one; one
                                  asked for SI's first look takes it (first_look), and says so in $SI_CALLS
    agent.py menu <spec.json>     draws a permission menu: arrow keys move, Enter picks; a yes carries on with the
                                  turns in the spec's "then", added to the conversation a moment apart
"""
import json, os, re, shlex, subprocess, sys, termios, threading, time, tty

TAKE_IN = 5  # seconds a message waits in the queue
FIRST_LOOK = 'First look at this computer.'  # how SI's first look begins (app/setup.js)
SICTL = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), 'app', 'sictl.py')

def record(o):
    f = os.environ.get('SI_CALLS')
    if f:
        with open(f, 'a') as out: out.write(json.dumps({**o, 't': time.time()}) + '\n')

def rows(path, tag='b'):
    """Writing a Claude Code conversation: put(rows), and tool(n, name, input, result) for a tool call and its result."""
    sid, n = os.path.basename(path)[:-6], [0]
    def row(kind, content):
        n[0] += 1
        return {'type': kind, 'uuid': f'{sid[:8]}-b{n[0]}', 'sessionId': sid, 'cwd': os.getcwd(), 'timestamp': time.strftime('%Y-%m-%dT%H:%M:%S.000Z', time.gmtime()), 'message': {'role': kind, 'content': content}}
    def put(*rs):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, 'a') as f:
            for r in rs: f.write(json.dumps(r) + '\n')
    def tool(i, name, inp, result, pause=0.4):
        put(row('assistant', [{'type': 'tool_use', 'id': f'toolu_{tag}{i}', 'name': name, 'input': inp}]), row('user', [{'type': 'tool_result', 'tool_use_id': f'toolu_{tag}{i}', 'content': result}]))
        time.sleep(pause)
    return row, put, tool

def transcript(name, args):
    """The conversation this stand-in belongs to: the session id SI passed, or else the newest one in this folder."""
    home, cwd = os.path.expanduser('~'), os.getcwd()
    if name == 'claude':
        d = os.path.join(home, '.claude/projects', re.sub(r'[^a-zA-Z0-9]', '-', cwd))
        sid = next((args[i + 1] for i, a in enumerate(args[:-1]) if a in ('--session-id', '--resume', '-r')), None)
        if sid: return os.path.join(d, sid + '.jsonl')
        fs = [os.path.join(d, f) for f in os.listdir(d) if f.endswith('.jsonl')] if os.path.isdir(d) else []
        return max(fs, key=os.path.getmtime) if fs else None
    if name == 'codex':
        best = None
        for root, _, files in os.walk(os.path.join(home, '.codex/sessions')):
            for f in files:
                p = os.path.join(root, f)
                try: meta = json.loads(open(p).readline()).get('payload', {})
                except Exception: continue
                if meta.get('cwd') == cwd and (best is None or os.path.getmtime(p) > os.path.getmtime(best)): best = p
        return best
    return None

def take_in(name, path, text):
    stamp = time.strftime('%Y-%m-%dT%H:%M:%S.000Z', time.gmtime())
    if name == 'claude':
        row = {'type': 'attachment', 'isSidechain': False, 'timestamp': stamp,
               'attachment': {'type': 'queued_command', 'prompt': text, 'commandMode': 'prompt', 'origin': {'kind': 'human'}, 'humanTurn': True}}
    else:
        row = {'timestamp': stamp, 'type': 'response_item', 'payload': {'type': 'message', 'role': 'user', 'content': [{'type': 'input_text', 'text': text}]}}
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'a') as f: f.write(json.dumps(row) + '\n')
    print(f'> {text}', flush=True)

def status():
    """The sessions, from SI's control socket, as si status gives them to the real agent. None when SI isn't running."""
    import socket
    s = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM); s.settimeout(10)
    try:
        s.connect(os.environ.get('SI_CTL', '')); s.sendall(b'{"cmd":"status"}\n'); buf = b''
        while True:
            d = s.recv(65536)
            if not d: break
            buf += d
        return json.loads(buf.decode()).get('sessions')
    except (OSError, ValueError):
        return None
    finally:
        s.close()

def briefing(path, prompt):
    """A morning briefing the way SI's agent writes one: it reads the sessions with si status (and, here, makes up what
    Sentry, GitHub and the calendar said), then answers with a tag at the end of each line there's something to do about."""
    row, put, tool = rows(path)
    put(row('user', prompt)); time.sleep(0.6)
    st = [x for x in (status() or []) if x.get('title') != 'Morning briefing']
    tool(1, 'Bash', {'command': 'si status', 'description': 'See every session'}, f'{len(st)} sessions')
    tool(2, 'mcp__sentry__search_issues', {'query': 'is:unresolved firstSeen:-24h'}, '1 new issue')
    tool(3, 'mcp__github__list_workflow_runs', {'branch': 'main', 'status': 'failure'}, '1 failed run')
    tool(4, 'mcp__claude_ai_Google_Calendar__list_events', {'timeMin': 'today'}, '2 events')
    need = [x for x in st if x.get('waiting')]
    out = ['Morning. One thing needs you first:' if len(need) == 1 else 'Morning. Here is what needs you first:']
    out += [f"**{x['title']}** in {x['project']} is waiting on you: {x['waiting'][0].lower() + x['waiting'][1:]}. [open: {x['id']}]" for x in need]
    out += [f"**{x['title']}** is ready for you to review. [review: {x['id']}]" for x in st if x.get('state') == 'Ready to review']
    out += ['New overnight in pixel-garden: `TypeError: seed is undefined`, 41 events from 12 users. [fix: pixel-garden | Fix the TypeError: seed is undefined that Sentry reports in the garden generator]',
            'CI failed on main in orbit: two date helper tests. [fix: orbit | Fix the two failing date helper tests on main]',
            'Today: design review at 10:00, and the dentist at 14:30.',
            "I couldn't read your mail: Gmail isn't connected for Claude Code."]
    put(row('assistant', [{'type': 'text', 'text': '\n'.join(out)}]))
    print('\n'.join(out), flush=True)

def first_look(path, prompt):
    """SI's first look, the way its agent takes one: it reads the list SI made of what's on the computer, recalls what it
    knows, reads the READMEs and notes the list names (those and nothing else), keeps what it learned with the real
    si remember, and answers. What it was asked goes into $SI_CALLS, so the checks can see it."""
    record({'cmd': 'first-look', 'prompt': prompt})
    row, put, tool = rows(path, 'f')
    put(row('user', prompt)); time.sleep(0.8)
    m = re.search(r'Read (\S+inventory\.json)', prompt)
    inv = json.load(open(m.group(1)))
    k = [0]
    def step(name, inp, result):
        k[0] += 1; tool(k[0], name, inp, result, 0.3)
    step('Read', {'file_path': m.group(1)}, f"{len(inv['projects'])} projects, {len(inv['notes'])} notes")
    si = lambda *a: subprocess.run([sys.executable, '-I', SICTL, *a], capture_output=True, text=True)
    step('Bash', {'command': 'si recall', 'description': 'What SI already knows'}, si('recall').stdout)
    for p in inv['projects'][:4]:
        if p.get('readme'): step('Read', {'file_path': p['readme']}, ''.join(open(p['readme']).readlines()[:150]))
    for nt in inv['notes'][:3]: step('Read', {'file_path': nt['path']}, ''.join(open(nt['path']).readlines()[:150]))
    and_ = lambda L: ', '.join(L[:-1]) + ' and ' + L[-1] if len(L) > 1 else (L[0] if L else '')
    s, facts, langs = inv['system'], [], {}
    for p in inv['projects']:
        for i, l in enumerate(p.get('languages', [])[:3]): langs[l] = langs.get(l, 0) + 3 - i
    top = sorted(langs, key=lambda l: -langs[l])[:3]
    if s.get('os'): facts.append((None, f"Works on {s['os']}{' with ' + s['desktop'] if s.get('desktop') else ''}, in {s.get('shell') or 'the shell'}."))
    if top: facts.append((None, f'Writes mostly {and_(top)}.'))
    if s.get('editors'): facts.append((None, f"Edits code in {and_(s['editors'])}."))
    if inv.get('vaults'): facts.append((None, f"Keeps notes in an Obsidian vault in ~/{os.path.relpath(inv['vaults'][0]['path'], inv['home'])}."))
    for p in inv['projects'][:4]:
        name = os.path.basename(p['path'])
        if not p.get('readme'): continue
        lines = [l.strip() for l in open(p['readme']).read().split('\n')]
        what = next((l for l in lines if l and not l.startswith(('#', '!', '[', '|', '`', '-', '<'))), '')
        if what: facts.append((name, what.split('. ')[0].rstrip('.') + '.'))
        if p.get('languages'): facts.append((name, f"Written in {and_(p['languages'][:3])}."))
    kept = 0
    for proj, fact in facts:
        a = (['--project', proj] if proj else []) + ['--from', 'First look', fact]
        r = si('remember', *a); kept += r.returncode == 0
        step('Bash', {'command': 'si remember ' + ' '.join(shlex.quote(x) for x in a), 'description': 'Keep what I learned'}, (r.stdout or r.stderr).strip())
    names = [os.path.basename(p['path']) for p in inv['projects'][:4]]
    say = (f"You build {and_(names)} here, mostly in {and_(top) or 'a few languages'}, on {s.get('os') or 'Linux'}.\n\n"
           f"I kept {kept} notes: about you, and what each project is and what it's written in. They're all on the Memory page, to change or delete.")
    put(row('assistant', [{'type': 'text', 'text': say}]))
    print(say, flush=True)

def idle(name, args=()):
    print(f'{name} (stand-in for the README pictures)\n', flush=True)
    path = transcript(name, list(args))
    if name == 'claude' and path and args and 'morning briefing' in args[0].lower():
        threading.Thread(target=briefing, args=(path, args[0]), daemon=True).start()
    if name == 'claude' and path and args and args[-1].startswith(FIRST_LOOK):
        threading.Thread(target=first_look, args=(path, args[-1]), daemon=True).start()
    # typed in later: a paste of several lines, which arrive one by one; the look starts once they stop coming
    look = {'buf': None, 't': None}
    def go():
        b, look['buf'] = look['buf'], None
        if b: threading.Thread(target=first_look, args=(path, '\n'.join(b)), daemon=True).start()
    for line in sys.stdin:
        text = line.rstrip('\n')
        if name == 'claude' and path and (look['buf'] is not None or text.startswith(FIRST_LOOK)):
            look['buf'] = (look['buf'] or []) + [text]
            if look['t']: look['t'].cancel()
            look['t'] = threading.Timer(0.8, go); look['t'].start(); continue
        if not path: print(f'> {text.strip()}', flush=True); continue
        print(f'  queued: {text.strip()}', flush=True)
        threading.Timer(TAKE_IN, take_in, (name, path, text)).start()

def menu(spec):
    m = json.load(open(spec)); opts = m['options']; fd = sys.stdin.fileno(); old = termios.tcgetattr(fd); cur = 0
    def draw():
        out = '\x1b[2J\x1b[H' + '\r\n'.join(m.get('above', [])) + '\r\n\r\n' + '─' * 72 + '\r\n'
        out += f" {m['kind']}\r\n\r\n" + ''.join(f'   {l}\r\n' for l in m['lines']) + f"\r\n {m['question']}\r\n"
        out += ''.join((' ❯ ' if i == cur else '   ') + f'{i + 1}. {o}\r\n' for i, o in enumerate(opts)) + '\r\n Esc to cancel\r\n'
        sys.stdout.write(out); sys.stdout.flush()
    tty.setraw(fd); draw()
    try:
        while True:
            b = os.read(fd, 16)
            if b'\x1b[A' in b: cur = max(0, cur - 1)
            elif b'\x1b[B' in b: cur = min(len(opts) - 1, cur + 1)
            elif b in (b'\r', b'\n'): break
            draw()
    finally: termios.tcsetattr(fd, termios.TCSADRAIN, old)
    sys.stdout.write('\x1b[2J\x1b[H' + '\n'.join(m.get('above', [])) + f"\n\n● {m['after'][cur]}\n"); sys.stdout.flush()
    then = m.get('then')
    if then and cur < 2:
        for step, line in zip(then['steps'], then['pane']):
            time.sleep(1.6)
            stamp = time.strftime('%Y-%m-%dT%H:%M:%S.000Z', time.gmtime())
            with open(then['transcript'], 'a') as f:
                for row in step: f.write(json.dumps({**row, 'timestamp': stamp}) + '\n')
            print(line, flush=True)
    idle_quiet()

def idle_quiet():
    for line in sys.stdin: print(f'> {line.strip()}', flush=True)

if __name__ == '__main__':
    {'idle': lambda: idle(sys.argv[2], sys.argv[3:]), 'menu': lambda: menu(sys.argv[2])}[sys.argv[1]]()
