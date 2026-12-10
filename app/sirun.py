"""si run <automation> [--now]: one run of a session on a schedule. Its systemd timer calls this, and so does Run now.

It works out which run this is (the last time the schedule came round), skips it when that's past the catch-up window
(the laptop was asleep or off) or when it already ran, and starts it as a normal SI session: through the running app,
or straight into tmux when SI is closed. For a briefing it then waits for the answer, keeps it in the run log for SI's
chat, ends the session (it can be resumed) and tells the desktop. Everything it does goes into
~/.agents/si/automations/<name>.runs.jsonl, one line each.

Standard library only. Tests set SI_NOW (the time it is), SI_RUN_SETTLE and SI_RUN_WAIT (seconds), SI_CTL (the app's
socket) and SI_NOTIFY_SEND (a stand-in for notify-send).
"""
import datetime as dt, fcntl, json, os, re, shlex, shutil, socket, subprocess, sys, time, uuid

HOME = os.path.expanduser('~')
STATE = os.path.join(HOME, '.agents', 'si')
DIR = os.path.join(STATE, 'automations')
NAME = re.compile(r'^[a-z0-9][a-z0-9-]{0,47}$')
HERE = os.path.dirname(os.path.abspath(__file__))
INSTALLED = HERE == '/usr/lib/si'
CTL = 'si' if INSTALLED else f'python3 -I {os.path.join(HERE, "sictl.py")}'
os.environ['PATH'] = ':'.join(dict.fromkeys([p for p in os.environ.get('PATH', '').split(':') if p] + [
    os.path.join(HOME, '.local', 'bin'), os.path.join(HOME, 'bin'), '/usr/local/bin', '/usr/bin', '/bin']))

# what a briefing may use without asking. Anything else is refused without a question (--permission-mode dontAsk),
# so a briefing never stops halfway to wait for you; it says what it couldn't check instead
READ = {
    'sentry': ['whoami', 'find_organizations', 'find_projects', 'search_issues', 'get_issue_details', 'search_events'],
    'github': ['get_me', 'list_notifications', 'search_pull_requests', 'list_pull_requests', 'get_pull_request', 'list_workflow_runs', 'get_workflow_run', 'search_issues', 'list_issues'],
    'linear': ['list_issues', 'list_my_issues', 'get_issue', 'list_projects'],
    'claude_ai_Google_Calendar': ['list_events', 'list_calendars', 'get_event', 'search_events'],
    'claude_ai_Gmail': ['search_threads', 'get_thread', 'list_labels'],
}
LOOK = ['status', 'peek', 'transcript', 'recall']
HANDS = ['send', 'start', 'open', 'notify', 'remember', 'forget', 'run']
TAIL = """{since}

How to write it: a short message to me, the way a colleague would. What needs me goes first. One line per thing, no headings.
End a line with one tag when there's something to do about it:
[open: <session id>] for a session that's waiting on me,
[review: <session id>] for a session that's ready for me to review,
[fix: <project> | <what a new session should fix, in one sentence>] for a new error or a failed run.
Take the session ids from si status. Only read: don't change anything, and don't start or message any session."""


def now():
    t = os.environ.get('SI_NOW')
    return dt.datetime.fromisoformat(t) if t else dt.datetime.now()


def safe(t):
    """Nothing that reaches an agent starts with # / @ ! or a dash: those mean something else at the start of a prompt."""
    return '​' + t if t[:1] in '#/@!-' else t


def hm(s):
    h, m = s.split(':')
    return int(h), int(m)


def last_slot(a, t):
    """The last time the schedule came round, at or before t."""
    s = a['schedule']
    if s.get('every'):
        n = int(s['every']); m = t.hour * 60 + t.minute; k = m - m % n
        return t.replace(hour=k // 60, minute=k % 60, second=0, microsecond=0)
    h, m = hm(s['at']); days = s.get('days') or list(range(7))
    for back in range(8):
        d = (t - dt.timedelta(days=back)).replace(hour=h, minute=m, second=0, microsecond=0)
        if d <= t and d.isoweekday() % 7 in days:
            return d
    return None


def window(a, slot):
    """Until when a run that was due at slot may still start."""
    s = a['schedule']
    if s.get('every'):
        return slot + dt.timedelta(minutes=int(s['every']))
    if a.get('until'):
        h, m = hm(a['until']); u = slot.replace(hour=h, minute=m)
        if u > slot:
            return u
    return slot + dt.timedelta(hours=3)


def log_path(name):
    return os.path.join(DIR, name + '.runs.jsonl')


def log(name, **e):
    e.setdefault('t', int(time.time() * 1000))
    with open(log_path(name), 'a') as f:
        fcntl.flock(f, fcntl.LOCK_EX)
        f.write(json.dumps(e) + '\n')


def history(name):
    out = []
    try:
        for l in open(log_path(name)):
            try:
                out.append(json.loads(l))
            except ValueError:
                pass
    except OSError:
        pass
    return out


def sock_path():
    return os.environ.get('SI_CTL') or os.path.join(os.environ.get('XDG_RUNTIME_DIR') or '/tmp', 'si-ctl.sock')


def ask_app(req, timeout=30):
    """The running app's answer, or None when SI isn't running."""
    s = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM); s.settimeout(timeout)
    try:
        s.connect(sock_path())
    except OSError:
        return None
    try:
        s.sendall((json.dumps(req) + '\n').encode()); buf = b''
        while True:
            d = s.recv(65536)
            if not d:
                break
            buf += d
        return json.loads(buf.decode() or '{}')
    except (OSError, ValueError):
        return {'error': "SI didn't answer."}
    finally:
        s.close()


def dash(p):
    return re.sub(r'[^a-zA-Z0-9]', '-', p)


def argv_for(a, sid, prior):
    """The command line of a run. A briefing is SI, reading only."""
    if a.get('kind') == 'briefing':
        since = ('The last briefing was on ' + prior.strftime('%A %-d %B at %H:%M') + ", so report only what's new since then.") if prior else 'This is the first briefing.'
        prompt = safe(a['prompt'].strip() + '\n\n' + TAIL.format(since=since))
        servers = list(READ) + [s for s in (a.get('servers') or []) if re.match(r'^[\w-]+$', s) and s not in READ]
        allow = [f'Bash({CTL} {c}:*)' for c in LOOK] + ['Read', 'Glob', 'Grep'] + [f'mcp__{s}__{t}' for s in servers for t in READ.get(s, [])] + [t for t in a.get('tools') or [] if isinstance(t, str)]
        deny = [f'Bash({CTL} {c}:*)' for c in HANDS] + ['Edit', 'Write', 'NotebookEdit']
        # the prompt first: --allowedTools takes every word after it
        return ['claude', prompt, '--session-id', sid, '--permission-mode', 'dontAsk', '--allowedTools', *allow, '--disallowedTools', *deny]
    p = safe(a['prompt'].strip())
    ag = a['agent']
    if ag == 'claude':
        return ['claude', '--session-id', sid, p]
    if ag in ('codex', 'gemini'):
        return [ag, p]
    # a shell runs the command, then stays open so you can see what it did
    sh = os.environ.get('SHELL') or '/bin/sh'
    return [sh, '-c', a['prompt'].strip() + '\nexec ' + shlex.quote(sh)]


def b36(n):
    s = ''
    while n:
        n, r = divmod(n, 36); s = '0123456789abcdefghijklmnopqrstuvwxyz'[r] + s
    return s or '0'


def tmux(*a):
    return subprocess.run(['tmux', *a], capture_output=True, text=True)


def start_in_tmux(a, title, cwd, argv, sid):
    """SI is closed: start the session in tmux the way SI would, and add it to SI's list for when SI opens."""
    ident = 'a' + b36(int(time.time() * 1000)); name = 'si-' + ident[-6:]
    cmd = ['new-session', '-d', '-s', name, '-c', cwd, '-x', '120', '-y', '32', '-e', f'SI_SESSION={ident}', '-e', f'SI_CTL={sock_path()}', '-e', 'COLORTERM=truecolor']
    if argv:
        cmd.append(shlex.join(argv))
    r = tmux(*cmd, ';', 'set-option', '-t', f'={name}:', 'status', 'off')
    if r.returncode:
        return {'error': (r.stderr or r.stdout).strip() or "tmux couldn't start the session."}
    lst = os.path.join(STATE, 'sessions.json')
    with open(os.path.join(STATE, '.sessions.lock'), 'w') as lk:
        fcntl.flock(lk, fcntl.LOCK_EX)
        try:
            cur = json.load(open(lst))
        except (OSError, ValueError):
            cur = []
        rel = '~' + cwd[len(HOME):] if cwd.startswith(HOME) else cwd
        ag = 'claude' if a['agent'] == 'si' else a['agent']
        cur.insert(0, {'id': ident, 'ag': ag, 'p': '', 't': title, 'cwd': rel, 'cwdAbs': cwd, 'tmux': name, 'sid': sid if ag == 'claude' else None,
                       'foreign': 0, 'named': 1, 'grp': None, 'gi': 0, 'created': int(time.time() * 1000), 'st': 'run'})
        tmp = lst + '.tmp'
        with open(tmp, 'w') as f:
            json.dump(cur[:40], f)
        os.replace(tmp, lst)
    return {'id': ident, 'tmux': name}


def answer(path):
    """The briefing: the agent's text after the last thing it was given, once it isn't calling any more tools."""
    rows = []
    try:
        for l in open(path):
            try:
                o = json.loads(l)
            except ValueError:
                continue
            if o.get('isSidechain') or o.get('isMeta') or o.get('type') not in ('user', 'assistant'):
                continue
            rows.append(o)
    except OSError:
        return None
    out = []
    for o in reversed(rows):
        if o['type'] == 'user':
            break
        c = (o.get('message') or {}).get('content')
        if isinstance(c, list):
            if any(isinstance(b, dict) and b.get('type') == 'tool_use' for b in c):
                return None
            out[:0] = [b.get('text', '') for b in c if isinstance(b, dict) and b.get('type') == 'text']
        elif isinstance(c, str):
            out[:0] = [c]
    t = '\n'.join(x for x in out if x.strip()).strip()
    return t or None


def wait_for(path, name):
    """Wait until the briefing is written and the transcript has been still a moment. None: the session ended first;
    'wait': it's still going after SI_RUN_WAIT seconds."""
    settle, until = float(os.environ.get('SI_RUN_SETTLE', 6)), time.time() + float(os.environ.get('SI_RUN_WAIT', 30 * 60))
    while time.time() < until:
        time.sleep(1)
        t = answer(path)
        if t and time.time() - os.path.getmtime(path) >= settle:
            return t
        if tmux('has-session', '-t', '=' + name).returncode:
            return answer(path)
    return 'wait'


def gist(text):
    """One line for the notification: the first thing that needs doing, without its tag."""
    lines = [l.strip() for l in text.split('\n') if l.strip()]
    pick = next((l for l in lines if re.search(r'\[(open|review|fix):', l)), lines[1] if len(lines) > 1 else lines[0] if lines else '')
    pick = re.sub(r'\s*\[(open|review|fix):[^\]]*\]\s*$', '', pick)
    return re.sub(r'[*`]', '', pick)[:160]


def desktop(title, body):
    """SI is closed, or closed while this ran: the desktop's own notification. Open starts SI, which shows the briefing."""
    ns = os.environ.get('SI_NOTIFY_SEND') or (None if os.environ.get('SI_SHOT') else shutil.which('notify-send'))
    if not ns:
        return
    icon = 'si' if INSTALLED else os.path.join(HERE, 'si.png')
    try:
        r = subprocess.run([ns, '-a', 'SI', '-i', icon, '-A', 'default=Open', title, body], capture_output=True, text=True, timeout=30 * 60)
    except (OSError, subprocess.TimeoutExpired):
        return
    if r.stdout.strip() == 'default' and INSTALLED:
        # in a scope of its own, so SI outlives this timer's run
        run = ['systemd-run', '--user', '--scope', '--quiet', '/usr/bin/si'] if shutil.which('systemd-run') else ['/usr/bin/si']
        subprocess.Popen(run, start_new_session=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def run(name, manual):
    path = os.path.join(DIR, name + '.json')
    try:
        a = json.load(open(path))
    except (OSError, ValueError):
        print(f'si run: no automation called {name}.', file=sys.stderr); return 1
    if not a.get('on') and not manual:
        return 0
    t = now()
    if manual:
        slot = t.replace(second=0, microsecond=0)
    else:
        slot = last_slot(a, t)
        if slot is None:
            return 0
        if any(e.get('slot') == slot.isoformat() for e in history(name)):
            return 0
        if t > window(a, slot):
            log(name, slot=slot.isoformat(), st='skip', why='late', woke=t.isoformat(timespec='minutes'), t0=int(slot.timestamp() * 1000))
            return 0
    lock = open(os.path.join(DIR, name + '.lock'), 'w')
    try:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        print(f'si run: {name} is running already.', file=sys.stderr); return 1
    key = slot.isoformat()
    if manual and any(e.get('slot') == key for e in history(name)):
        return 0
    brief = a.get('kind') == 'briefing'
    cwd = os.path.join(STATE, 'main') if a['agent'] == 'si' else a.get('cwd') or HOME
    os.makedirs(cwd, exist_ok=True)
    done = [e for e in history(name) if e.get('st') == 'done']
    prior = dt.datetime.fromtimestamp(done[-1]['t'] / 1000) if done else None
    sid = str(uuid.uuid4())
    argv = argv_for(a, sid, prior)
    title = a.get('title') or name
    req = {'cmd': 'autorun', 'name': name, 'slot': key, 'title': title, 'agent': 'claude' if a['agent'] == 'si' else a['agent'], 'cwd': cwd, 'args': argv, 'sid': sid}
    r = ask_app(req)
    how = 'app'
    if r is None:
        how = 'tmux'; r = start_in_tmux(a, title, cwd, argv, sid)
    if r.get('error'):
        log(name, slot=key, st='fail', why=r['error'], manual=manual, t0=int(time.time() * 1000)); return 1
    log(name, slot=key, st='start', id=r.get('id'), tmux=r.get('tmux'), sid=sid, how=how, manual=manual, t0=int(time.time() * 1000))
    if not brief or a['agent'] not in ('si', 'claude'):
        return 0
    tx = os.path.join(HOME, '.claude', 'projects', dash(cwd), sid + '.jsonl')
    t0 = time.time(); text = wait_for(tx, r.get('tmux') or '')
    if text == 'wait':
        log(name, slot=key, st='ask', why='still going', secs=int(time.time() - t0))
        told = ask_app({'cmd': 'autodone', 'name': name, 'slot': key})
        if (told is None or told.get('error')) and a.get('notify'):
            desktop(f'{title} is waiting on you', 'It stopped before it was done. Open its session in SI.')
        return 0
    if not text:
        log(name, slot=key, st='fail', why='The session ended before the briefing was written.', secs=int(time.time() - t0)); return 1
    log(name, slot=key, st='done', text=text, gist=gist(text), secs=int(time.time() - t0))
    # its work is done: end the session, which stays in SI's list and can be resumed
    if r.get('tmux'):
        tmux('kill-session', '-t', '=' + r['tmux'])
    told = ask_app({'cmd': 'autodone', 'name': name, 'slot': key})
    if (told is None or told.get('error')) and a.get('notify'):
        desktop('Your morning briefing is ready' if brief else f'{title} is done', gist(text))
    return 0


def main(argv):
    names = [x for x in argv if not x.startswith('-')]
    if len(names) != 1 or not NAME.match(names[0]):
        print('si run <automation> [--now]: run a session on a schedule. Its timer calls this; --now runs it at once.', file=sys.stderr)
        return 2
    os.makedirs(DIR, exist_ok=True)
    return run(names[0], '--now' in argv)


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
