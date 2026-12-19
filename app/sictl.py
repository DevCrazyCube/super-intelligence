#!/usr/bin/env python3
"""Talk to the running SI app from a terminal. SI, the main agent, uses this to watch and steer the other sessions.

  si status                         every session and what it's doing
  si peek <id> [lines]              the last lines of a session's terminal
  si transcript <id> [count]        the last chat messages of a Claude Code or Codex session
               [--after <n>]        or the ones after message n
  si send <id> <text>               type text into a session and press Enter
  si start [--agent claude|codex|shell] [--project <name or path>] [--worktree] [task]
  si open <id>                      show a session in SI
  si notify <text>                  show a short notice in SI
  si choose <id> <n>                answer the question a session is asking with option n
  si ask [--wait] <text>            ask SI itself, as if typed into its box; --wait prints its answer
  si ask --to <id> [--wait] <question>
                                    ask a running Claude Code or Codex session a question; --wait prints its answer
  si ask --agent claude|codex [--project <name or path>] [--wait] <question>
                                    ask a fresh, read-only agent, started as a session in SI (in your folder)
  si answer <ask id> [--wait]       the answer to an earlier ask
  si projects                       the projects in your home folder, with their branch
  si watch                          what changes in SI, as JSON lines, until stopped

  si rpc                            the phone app's line to SI: JSON lines both ways (see app/remote.js)
  si launch                         open the SI app on this computer's desktop, also from SSH

  si remember [--project <name>] [--from <session>] <fact>   keep a note about you, or about a project
  si recall [<project>] [words]     your notes, and a project's, filtered by the words
  si forget [--project <name>] <words or number>              drop a note

  si run <automation> [--now]       one run of a session on a schedule; its systemd timer calls this

An id can be a session's id, its tmux name or its title. Add --json for the raw answer.
Agents ask each other only when it helps, never as a routine step. --wait waits up to about nine minutes; past that it
prints the ask id, and si answer <id> --wait picks the wait up again.
Notes live in ~/.agents/si/memory, one file for you and one per project. They're plain files, so remember, recall
and forget work whether SI is open or not, and SI shows a change as soon as it's made.
"""
import fcntl, json, os, re, selectors, shlex, shutil, socket, subprocess, sys, tempfile, time

STATES = {'Needs approval': 0, 'Waiting for your reply': 0, 'Working': 1, 'Ready to review': 2, 'Done': 3}


def sock_path():
    if os.environ.get('SI_CTL'):
        return os.environ['SI_CTL']
    rt = os.environ.get('XDG_RUNTIME_DIR') or (f'/run/user/{os.getuid()}' if os.path.isdir(f'/run/user/{os.getuid()}') else '/tmp')
    return os.path.join(rt, 'si-ctl.sock')


def ask(req):
    p = sock_path()
    s = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
    s.settimeout(20)
    try:
        s.connect(p)
    except OSError:
        sys.exit("SI isn't running, so there's nothing to ask. Start the SI app first.")
    s.sendall((json.dumps(req) + '\n').encode())
    buf = b''
    while True:
        try:
            d = s.recv(65536)
        except socket.timeout:
            sys.exit("SI didn't answer in time.")
        if not d:
            break
        buf += d
    s.close()
    if not buf.strip():
        sys.exit('SI closed the connection without answering. Is it still running?')
    try:
        return json.loads(buf.decode())
    except ValueError:
        sys.exit('SI sent an answer this command could not read.')


def table(rows):
    if not rows:
        return 'No sessions. Start one with: si start --project <name> <task>'
    rows = sorted(rows, key=lambda r: STATES.get(r['state'], 9))
    cols = [('title', 'Session'), ('state', 'State'), ('agent', 'Agent'), ('project', 'Project'), ('id', 'Id')]
    w = {k: min(36, max(len(h), *(len(str(r.get(k, ''))) for r in rows))) for k, h in cols}
    cut = lambda v, n: v if len(v) <= n else v[:n - 1] + '…'
    out = ['  '.join(h.ljust(w[k]) for k, h in cols).rstrip()]
    for r in rows:
        out.append('  '.join(cut(str(r.get(k, '')), w[k]).ljust(w[k]) for k, _ in cols).rstrip())
        if r.get('asked_by'):
            out.append('    a helper, asked by ' + (r['asked_by'].get('title') or 'a terminal'))
        if r.get('ask'):
            q = r['ask']
            out.append('    asks: ' + cut((q.get('q') or 'a question').strip(), 100))
            out.extend(f'      {i}. {o}' for i, o in enumerate(q.get('options') or [], 1))
        elif r.get('waiting'):
            out.append('    waiting: ' + r['waiting'])
        elif r.get('last') and r['state'] == 'Working':
            out.append('    last: ' + cut(r['last'].strip(), 100))
    return '\n'.join(out)


'''SI's memory: ~/.agents/si/memory/you.md for how you work, projects/<project>.md for each project. A note is one
line, "- <fact> (<date>, <where it was learned>)"; anything else in the files is left alone.'''
MEM = os.path.join(os.path.expanduser('~'), '.agents', 'si', 'memory')
PNAME = re.compile(r'^[A-Za-z0-9_][\w.-]{0,63}$')
NOTE = re.compile(r'^- (.*?)(?:\s+\((\d{4}-\d{2}-\d{2})(?:,\s*([^()]*))?\))?\s*$')
SECRET = re.compile(r'(?i)\b(sk-[a-z0-9_-]{16,}|gh[pousr]_[a-z0-9]{20,}|github_pat_\w{20,}|akia[0-9a-z]{16}|xox[abprs]-[\w-]{10,}'
                    r'|eyJ[\w-]{8,}\.[\w-]{8,}|-----BEGIN [a-z ]*PRIVATE KEY|[0-9a-f]{32,}\b'
                    r'|(password|passwd|secret|api[_-]?key|token)\s*[:=]\s*\S{6,})')
LONGEST = 300


def mem_path(project=None):
    return os.path.join(MEM, 'projects', project + '.md') if project else os.path.join(MEM, 'you.md')


def mem_head(project=None):
    if project:
        return f'# {project}\n\nFacts, decisions and gotchas SI has learned in {project}. One note per line; change or delete any.\n\n'
    return '# You\n\nHow you work, as SI has learned it. One note per line; change or delete any.\n\n'


def tilde(p):
    h = os.path.expanduser('~')
    return '~' + p[len(h):] if p.startswith(h + os.sep) else p


def project_name(v):
    v = os.path.basename(os.path.expanduser(v.rstrip('/'))) if '/' in v or v.startswith('~') else v
    if not PNAME.match(v):
        sys.exit(f"si: {v!r} isn't a project name. Use the project folder's name, like pixel-garden.")
    return v


def mem_projects():
    d = os.path.join(MEM, 'projects')
    return sorted(n[:-3] for n in os.listdir(d) if n.endswith('.md') and PNAME.match(n[:-3])) if os.path.isdir(d) else []


def is_project(w):
    return bool(PNAME.match(w)) and (os.path.exists(mem_path(w)) or os.path.isdir(os.path.join(os.path.expanduser('~'), w, '.git')))


def notes_of(project=None):
    '''The file's lines, and its notes as (line index, fact, date, source).'''
    try:
        with open(mem_path(project), encoding='utf-8') as f:
            lines = f.read().split('\n')
    except FileNotFoundError:
        return None, []
    out = []
    for i, l in enumerate(lines):
        m = NOTE.match(l)
        if m and m.group(1).strip():
            out.append((i, m.group(1).strip(), m.group(2) or '', (m.group(3) or '').strip()))
    return lines, out


def mem_write(project, text):
    p = mem_path(project)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=os.path.dirname(p), prefix='.' + os.path.basename(p) + '.')
    try:
        with os.fdopen(fd, 'w', encoding='utf-8') as f:
            f.write(text)
        try:
            os.chmod(tmp, os.stat(p).st_mode & 0o777)
        except FileNotFoundError:
            os.chmod(tmp, 0o644)
        os.replace(tmp, p)
    except BaseException:
        os.unlink(tmp)
        raise


class mem_lock:
    '''One change at a time, so two notes saved at once don't lose one.'''
    def __enter__(self):
        os.makedirs(MEM, exist_ok=True)
        self.f = open(os.path.join(MEM, '.lock'), 'w')
        fcntl.flock(self.f, fcntl.LOCK_EX)

    def __exit__(self, *_):
        self.f.close()


def note_line(n, fact, date, src):
    tail = f' ({date}, {src})' if date and src else f' ({date})' if date else ''
    return f'{n}. {fact}{tail}'


def where(project):
    return f'about {project}' if project else 'about you'


def mem_flags(rest, allowed):
    '''--project and --from, anywhere; the rest is words.'''
    o, words, i = {}, [], 0
    while i < len(rest):
        a = rest[i]
        key = {'--project': 'project', '-p': 'project', '--from': 'from'}.get(a)
        if key in allowed and i + 1 < len(rest):
            o[key] = rest[i + 1]
            i += 2
            continue
        if a.startswith('--') and len(a) > 2:
            sys.exit(f'si: {a} means nothing here. See si --help.')
        words.append(a)
        i += 1
    if 'project' in o:
        o['project'] = project_name(o['project'])
    return o, words


def remember(rest, raw):
    o, words = mem_flags(rest, ('project', 'from'))
    fact = re.sub(r'\s+', ' ', ' '.join(words)).strip()
    fact = re.sub(r'^[-*]\s+', '', fact)
    if not fact:
        sys.exit('si remember: give the fact to keep, like: si remember --project myapp "The tests need --release."')
    if len(fact) > LONGEST:
        sys.exit(f'si remember: keep a note to one short fact, under {LONGEST} characters. Nothing was saved.')
    if SECRET.search(fact):
        sys.exit("si remember: that looks like a secret or a token, and SI doesn't keep those. Nothing was saved.")
    project = o.get('project')
    src = re.sub(r'[()\n]', '', o.get('from') or 'you told me').strip()[:80] or 'you told me'
    with mem_lock():
        lines, notes = notes_of(project)
        if any(f == fact for _, f, _, _ in notes):
            print(json.dumps({'ok': True, 'saved': False, 'fact': fact}) if raw else f'Already remembered {where(project)}: {fact}')
            return 0
        date = time.strftime('%Y-%m-%d')
        text = '\n'.join(lines) if lines is not None else mem_head(project)
        if text and not text.endswith('\n'):
            text += '\n'
        mem_write(project, f'{text}- {fact} ({date}, {src})\n')
    print(json.dumps({'ok': True, 'saved': True, 'fact': fact, 'file': tilde(mem_path(project))}) if raw else f'Remembered {where(project)}: {fact}')
    return 0


def matches(fact, words):
    f = fact.casefold()
    return sum(1 for w in words if w.casefold() in f)


def recall(rest, raw):
    o, words = mem_flags(rest, ('project',))
    project = o.get('project')
    if not project and words and is_project(words[0]):
        project = project_name(words.pop(0))
    others = mem_projects()
    groups = [(None, notes_of(None)[1])]
    if project:
        groups.append((project, notes_of(project)[1]))
    elif words:
        groups += [(n, notes_of(n)[1]) for n in others]
    out, data, shown = [], {}, 0
    for g, notes in groups:
        num = [(k + 1, f, d, s) for k, (_, f, d, s) in enumerate(notes)]
        if words:
            num = sorted((x for x in num if matches(x[1], words)), key=lambda x: -matches(x[1], words))
        data['you' if g is None else g] = [{'n': n, 'fact': f, 'date': d, 'from': s} for n, f, d, s in num]
        if words and not num:
            continue
        head = ('About you' if g is None else g) + f' ({tilde(mem_path(g))})'
        if words and notes:
            head += f', {len(num)} of {len(notes)} match'
        out.append(head + ':')
        out += [note_line(*x) for x in num] or ['(no notes yet)']
        out.append('')
        shown += len(num)
    if not project and not words:
        counts = [(n, len(notes_of(n)[1])) for n in others]
        counts = [c for c in counts if c[1]]
        if counts:
            out.append('Projects with notes: ' + ', '.join(f'{n} ({c})' for n, c in counts) + '. Recall one with: si recall <project>')
    if words and not shown:
        out = [f'No notes {where(project) + " " if project else ""}match: {" ".join(words)}']
    if raw:
        print(json.dumps({'notes': data, 'shown': shown}, indent=2))
    else:
        print('\n'.join(out).rstrip())
    return 0


def forget(rest, raw):
    o, words = mem_flags(rest, ('project',))
    if not words:
        sys.exit('si forget: give the note\'s number from si recall, or words from it.')
    project = o.get('project')
    with mem_lock():
        if len(words) == 1 and words[0].isdigit():
            lines, notes = notes_of(project)
            k = int(words[0])
            if not 1 <= k <= len(notes):
                sys.exit(f'si forget: there is no note {k} {where(project)}. See si recall{" " + project if project else ""}.')
            hits = [(project, notes[k - 1])]
        else:
            scopes = [project] if project else [None] + mem_projects()
            hits = [(g, x) for g in scopes for x in notes_of(g)[1] if matches(x[1], words) == len(words)]
            if not hits:
                sys.exit(f'si forget: no note {where(project) if project else ""} has all of: {" ".join(words)}.'.replace('  ', ' '))
            if len(hits) > 1:
                print('More than one note matches. Give its number:', file=sys.stderr)
                for g, (_, f, d, s) in hits:
                    n = [x[1] for x in notes_of(g)[1]].index(f) + 1
                    print(f'  si forget {"--project " + g + " " if g else ""}{n}   {f}', file=sys.stderr)
                return 1
        g, (i, fact, _, _) = hits[0]
        lines, _ = notes_of(g)
        del lines[i]
        while i < len(lines) and lines[i][:1] in (' ', '\t') and lines[i].strip():
            del lines[i]
        text = '\n'.join(lines)
        if g and not notes_of_text(text) and text.strip() == mem_head(g).strip():
            os.unlink(mem_path(g))
        else:
            mem_write(g, text)
    print(json.dumps({'ok': True, 'fact': fact, 'project': g}) if raw else f'Forgot {where(g)}: {fact}')
    return 0


'''SI on your phone. The phone reaches this computer over SSH with a key SI added when it was paired; that key may run
only `si ssh`, which runs the command the phone asked for if it is one of SI's own. `si rpc` then joins the running
app on its control socket and passes JSON lines between it and the phone until either side closes.'''


def connect():
    s = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
    try:
        s.connect(sock_path())
        return s
    except OSError:
        s.close()
        return None


def relay(mode):
    s = connect()
    if not s:
        sys.stdout.write(json.dumps({'e': 'down', 'a': [{'why': "SI isn't running."}]}, separators=(',', ':')) + '\n')
        sys.stdout.flush()
        return 3
    s.sendall((json.dumps({'cmd': mode}) + '\n').encode())
    sel = selectors.DefaultSelector()
    sel.register(s, selectors.EVENT_READ, 'si')
    if mode == 'rpc':
        sel.register(sys.stdin.fileno(), selectors.EVENT_READ, 'in')
    out = sys.stdout.fileno()
    try:
        while True:
            for k, _ in sel.select():
                if k.data == 'si':
                    d = s.recv(1 << 16)
                    if not d:
                        return 0
                    while d:
                        d = d[os.write(out, d):]
                else:
                    d = os.read(k.fd, 1 << 16)
                    if not d:
                        return 0
                    s.sendall(d)
    except (BrokenPipeError, ConnectionResetError):
        return 0
    finally:
        s.close()


GUI = ('WAYLAND_DISPLAY', 'DISPLAY', 'XAUTHORITY', 'DBUS_SESSION_BUS_ADDRESS', 'HYPRLAND_INSTANCE_SIGNATURE',
       'XDG_CURRENT_DESKTOP', 'XDG_SESSION_TYPE', 'XDG_SESSION_DESKTOP', 'SWAYSOCK', 'NIRI_SOCKET')


def desktop_env():
    '''The desktop's environment, for opening SI from SSH: from the systemd user manager, where Hyprland, KDE and GNOME
    leave it, or else from the sockets in the runtime folder.'''
    rt = os.environ.get('XDG_RUNTIME_DIR') or f'/run/user/{os.getuid()}'
    env = {'XDG_RUNTIME_DIR': rt}
    try:
        out = subprocess.run(['systemctl', '--user', 'show-environment'], capture_output=True, text=True, timeout=5,
                             env={**os.environ, 'XDG_RUNTIME_DIR': rt}).stdout
    except (OSError, subprocess.SubprocessError):
        out = ''
    for l in out.splitlines():
        k, _, v = l.partition('=')
        if k in GUI and v:
            env[k] = v
    try:
        names = os.listdir(rt)
    except OSError:
        names = []
    if 'WAYLAND_DISPLAY' not in env:
        w = sorted(n for n in names if re.fullmatch(r'wayland-\d+', n))
        if w:
            env['WAYLAND_DISPLAY'] = w[0]
    h = os.path.join(rt, 'hypr')
    if 'HYPRLAND_INSTANCE_SIGNATURE' not in env and os.path.isdir(h):
        live = [n for n in os.listdir(h) if os.path.exists(os.path.join(h, n, '.socket.sock'))]
        if live:
            env['HYPRLAND_INSTANCE_SIGNATURE'] = max(live, key=lambda n: os.path.getmtime(os.path.join(h, n)))
    if 'DBUS_SESSION_BUS_ADDRESS' not in env and 'bus' in names:
        env['DBUS_SESSION_BUS_ADDRESS'] = f'unix:path={rt}/bus'
    return env if env.get('WAYLAND_DISPLAY') or env.get('DISPLAY') else None


def launch(raw):
    say = lambda o, code: (print(json.dumps(o)) if raw else print(o.get('error') or o.get('ok'), file=sys.stderr if o.get('error') else sys.stdout)) or code
    s = connect()
    if s:
        s.close()
        return say({'ok': 'SI is already open.', 'running': True}, 0)
    env = desktop_env()
    if not env:
        return say({'error': "Nobody is logged in to this computer's desktop, so SI has nowhere to open. Log in on it first."}, 1)
    cmd = shlex.split(os.environ['SI_LAUNCH']) if os.environ.get('SI_LAUNCH') else ['electron42', os.path.dirname(os.path.abspath(__file__))]
    # under the user's service manager, so SI stays open when the SSH connection that opened it ends
    if shutil.which('systemd-run') and not os.environ.get('SI_LAUNCH'):
        cmd = ['systemd-run', '--user', '--quiet', '--collect', f'--unit=si-app-{int(time.time())}',
               *(f'--setenv={k}={v}' for k, v in env.items()), *cmd]
    try:
        subprocess.Popen(cmd, env={**os.environ, **env}, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                         stderr=subprocess.DEVNULL, start_new_session=True)
    except OSError as e:
        return say({'error': f"SI couldn't be opened: {e.strerror or e}."}, 1)
    for _ in range(100):
        time.sleep(0.2)
        s = connect()
        if s:
            s.close()
            return say({'ok': 'SI is open.', 'running': True}, 0)
    return say({'error': "SI was opened but didn't answer within 20 seconds."}, 1)


def ssh_entry():
    '''What a paired phone's key runs, whatever it asked for: SI's own commands, and nothing else.'''
    cmd = os.environ.get('SSH_ORIGINAL_COMMAND', '').split()
    if cmd[:1] == ['si']:
        cmd = cmd[1:]
    if cmd == ['rpc']:
        return relay('rpc')
    if cmd == ['launch']:
        return launch(True)
    if cmd == ['hello']:
        s = connect()
        if s:
            s.close()
        print(json.dumps({'ok': True, 'running': bool(s)}))
        return 0
    print("This key only opens SI.", file=sys.stderr)
    return 1


def notes_of_text(text):
    return [l for l in text.split('\n') if NOTE.match(l)]


def sirun():
    """si run lives in sirun.py beside this file. python3 -I leaves this folder off the import path, so load it by name."""
    import importlib.util
    spec = importlib.util.spec_from_file_location('sirun', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'sirun.py'))
    m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
    return m


def main(argv):
    raw = '--json' in argv
    argv = [a for a in argv if a != '--json']
    if not argv or argv[0] in ('-h', '--help', 'help'):
        print(__doc__.strip())
        return 0
    cmd, rest = argv[0], argv[1:]
    need = lambda n, what: rest[n] if len(rest) > n else sys.exit(f'si {cmd}: give {what}. See si --help.')
    if cmd in ('remember', 'recall', 'forget'):
        return {'remember': remember, 'recall': recall, 'forget': forget}[cmd](rest, raw)
    if cmd == 'run':
        return sirun().main(rest)
    if cmd in ('rpc', 'watch'):
        return relay(cmd)
    if cmd == 'launch':
        return launch(raw)
    if cmd == 'ssh':
        return ssh_entry()
    wait = cmd in ('ask', 'answer') and '--wait' in rest
    rest = [a for a in rest if not (cmd in ('ask', 'answer') and a == '--wait')]
    if cmd == 'status':
        req = {'cmd': 'status'}
    elif cmd == 'peek':
        req = {'cmd': 'peek', 'id': need(0, 'a session'), 'lines': int(rest[1]) if len(rest) > 1 and rest[1].isdigit() else 40}
    elif cmd == 'transcript':
        after = rest[rest.index('--after') + 1] if '--after' in rest and rest.index('--after') + 1 < len(rest) else None
        rest = [a for i, a in enumerate(rest) if a != '--after' and (i == 0 or rest[i - 1] != '--after')]
        req = {'cmd': 'transcript', 'id': need(0, 'a session'), 'count': int(rest[1]) if len(rest) > 1 and rest[1].isdigit() else 10}
        if after is not None:
            req['after'] = int(after) if after.isdigit() else sys.exit('si transcript: --after takes a message number.')
    elif cmd == 'send':
        req = {'cmd': 'send', 'id': need(0, 'a session'), 'text': ' '.join(rest[1:]) or sys.exit('si send: give the text to send.')}
    elif cmd == 'open':
        req = {'cmd': 'open', 'id': need(0, 'a session')}
    elif cmd == 'notify':
        req = {'cmd': 'notify', 'text': ' '.join(rest) or sys.exit('si notify: give the text to show.')}
    elif cmd == 'choose':
        n = need(1, 'the number of an option')
        req = {'cmd': 'choose', 'id': need(0, 'a session'), 'n': int(n) if n.isdigit() else sys.exit('si choose: the option is a number, from 1.')}
    elif cmd == 'ask':
        o, words = ask_flags(rest)
        req = {'cmd': 'ask', 'text': ' '.join(words) or sys.exit('si ask: give the question.')}
        if o:
            return ask_agent(req, o, wait, raw)
    elif cmd == 'answer':
        req = {'cmd': 'answer', 'id': need(0, 'the ask id, from si ask')}
        return answer(req, wait, raw)
    elif cmd == 'projects':
        req = {'cmd': 'projects'}
    elif cmd == 'start':
        req, task, i = {'cmd': 'start'}, [], 0
        while i < len(rest):
            a = rest[i]
            if a in ('--agent', '-a', '--project', '-p') and i + 1 < len(rest):
                req['agent' if a in ('--agent', '-a') else 'project'] = rest[i + 1]
                i += 2
                continue
            if a in ('--worktree', '-w'):
                req['worktree'] = True
            else:
                task.append(a)
            i += 1
        req['task'] = ' '.join(task)
    else:
        sys.exit(f'si: no command called {cmd}. See si --help.')

    r = ask(req)
    if cmd == 'ask' and wait and not r.get('error'):
        r = wait_answer(r.get('after') or 0)
    if raw:
        print(json.dumps(r, indent=2))
        return 1 if r.get('error') else 0
    if r.get('error'):
        print(r['error'], file=sys.stderr)
        return 1
    if cmd == 'status':
        print(table(r.get('sessions', [])))
    elif cmd == 'peek':
        print(r.get('text', '').strip('\n'))
    elif cmd == 'transcript':
        for m in r.get('messages', []):
            who = {'user': 'You', 'agent': 'Agent', 'tool': 'Tool'}.get(m['who'], m['who'])
            print(f"{who}: {m['text'].strip()}\n")
    elif cmd == 'send':
        print(f"Sent to {r.get('title', req['id'])}.")
    elif cmd == 'start':
        print(f"Started {r.get('title', 'a session')} in {r.get('project', '')} (id {r.get('id')}).")
    elif cmd == 'open':
        print(f"Showing {r.get('title', req['id'])} in SI.")
    elif cmd == 'notify':
        print('Shown in SI.')
    elif cmd == 'choose':
        print(f"Chose “{r.get('chose')}” in {r.get('title', req['id'])}.")
    elif cmd == 'ask':
        if wait:
            for m in r.get('messages', []):
                print(m['text'].strip() + '\n')
        else:
            print('Asked SI. Its answer shows in its chat; add --wait to print it here.')
    elif cmd == 'projects':
        ps = r.get('projects', [])
        w = max([len(p['name']) for p in ps] + [7])
        print('\n'.join(f"{p['name'].ljust(w)}  {p.get('branch') or ''}{' (changed)' if p.get('dirty') else ''}".rstrip() for p in sorted(ps, key=lambda p: p['name'].lower())) or 'No projects in your home folder.')
    return 0


'''Asking another agent (app/asks.js). The question goes to a running session, or to a fresh read-only agent SI
starts; SI says who asked from SI_SESSION, the session this runs in. --wait asks SI where the answer is every moment,
for as long as SI says (about nine minutes, under Claude Code's ten-minute limit for a command). The ask's id comes
first, so it's there even if the wait is cut short.'''
SAYS = {'sending': 'the question is on its way', 'held': "it's waiting on the user to answer a question first, then yours goes in",
        'queued': "it's busy, and your question is queued", 'unsent': 'your question is in its input line, not sent yet',
        'asked': 'it has your question', 'answering': 'it is still answering', 'waiting': "it's waiting on the user to answer a question"}


def ask_flags(rest):
    '''--to, --agent and --project, before the question; the question's own words are left alone'''
    o, i = {}, 0
    keys = {'--to': 'to', '-t': 'to', '--agent': 'agent', '-a': 'agent', '--project': 'project', '-p': 'project'}
    while i < len(rest):
        a = rest[i]
        if a == '--':
            i += 1
            break
        if a in keys:
            if i + 1 >= len(rest):
                sys.exit(f'si ask: {a} needs a value. See si --help.')
            o[keys[a]] = rest[i + 1]
            i += 2
            continue
        break
    if o.get('to') and o.get('agent'):
        sys.exit('si ask: ask a session (--to) or a fresh agent (--agent), not both.')
    if o.get('project') and not o.get('agent'):
        sys.exit('si ask: --project goes with --agent.')
    return o, rest[i:]


def ask_agent(req, o, wait, raw):
    req.update(o)
    req['from'] = os.environ.get('SI_SESSION') or None
    try:
        req['cwd'] = os.getcwd()
    except OSError:
        pass
    if os.environ.get('SI_ASK_WAIT'):
        req['wait_s'] = os.environ['SI_ASK_WAIT']  # only a test run of SI goes by it
    r = ask(req)
    if r.get('error'):
        print(json.dumps(r, indent=2) if raw else r['error'], file=sys.stdout if raw else sys.stderr)
        return 1
    aid, who = r.get('ask'), r.get('to', 'it')
    if r.get('fresh'):
        head = f"Started {'Claude Code' if r.get('agent') == 'claude' else 'Codex'} in {r.get('project') or 'your folder'} to answer, as “{who}” (ask {aid})."
    else:
        head = f'Asked {who} (ask {aid}).'
    if not wait:
        if raw:
            print(json.dumps(r, indent=2))
        else:
            print(f'{head} Its answer shows in its chat; get it here with: si answer {aid} --wait')
        return 0
    if not raw:
        print(head + ' Waiting for its answer…', flush=True)
    return show(wait_ask(aid, r.get('wait')), raw)


def answer(req, wait, raw):
    if os.environ.get('SI_ASK_WAIT'):
        req['wait_s'] = os.environ['SI_ASK_WAIT']
    r = ask(req)
    if wait and not r.get('error') and r.get('state') not in ('answered', 'failed'):
        r = wait_ask(req['id'], r.get('wait'))
    return show(r, raw)


def wait_ask(aid, secs):
    t0, most = time.time(), float(secs or 540)
    while True:
        r = ask({'cmd': 'answer', 'id': aid})
        if r.get('state') in ('answered', 'failed') or (r.get('error') and not r.get('state')):
            return r
        if time.time() - t0 >= most:
            return {**r, 'timeout': True}
        time.sleep(1.5)


def show(r, raw):
    if raw:
        print(json.dumps(r, indent=2))
        return 1 if r.get('error') else 0
    if r.get('error'):
        print(r['error'], file=sys.stderr)
        return 1
    if r.get('state') == 'answered':
        print('\n\n'.join(m.strip() for m in r.get('messages', []) if m.strip()) or f"{r.get('to', 'It')} answered without words.")
        return 0
    say = SAYS.get(r.get('state'), 'no answer yet')
    print(f"{r.get('to', 'It')} hasn't answered yet: {say}. Get the answer later with: si answer {r.get('ask')} --wait")
    return 0


def wait_answer(after, most=300):
    '''SI's answer to what was just asked: its messages after that point, once it has stopped writing for a moment.'''
    seen, still, t0 = None, 0, time.time()
    while time.time() - t0 < most:
        time.sleep(1.5)
        r = ask({'cmd': 'transcript', 'id': 'main', 'after': after})
        if r.get('error'):
            return r
        got = [m for m in r.get('messages', []) if m['who'] == 'agent']
        key = json.dumps(r.get('messages', []))
        still = still + 1 if got and key == seen else 0
        seen = key
        if still >= 3:
            return {'messages': got}
    return {'error': "SI hasn't answered yet. Its answer will show in its chat."}


if __name__ == '__main__':
    try:
        sys.exit(main(sys.argv[1:]))
    except KeyboardInterrupt:
        sys.exit(130)
