#!/usr/bin/env python3
"""Talk to the running SI app from a terminal. SI, the main agent, uses this to watch and steer the other sessions.

  si status                         every session and what it's doing
  si peek <id> [lines]              the last lines of a session's terminal
  si transcript <id> [count]        the last chat messages of a Claude Code or Codex session
  si send <id> <text>               type text into a session and press Enter
  si start [--agent claude|codex|shell] [--project <name or path>] [--worktree] [task]
  si open <id>                      show a session in SI
  si notify <text>                  show a short notice in SI

  si remember [--project <name>] [--from <session>] <fact>   keep a note about you, or about a project
  si recall [<project>] [words]     your notes, and a project's, filtered by the words
  si forget [--project <name>] <words or number>              drop a note

  si run <automation> [--now]       one run of a session on a schedule; its systemd timer calls this

An id can be a session's id, its tmux name or its title. Add --json for the raw answer.
Notes live in ~/.agents/si/memory, one file for you and one per project. They're plain files, so remember, recall
and forget work whether SI is open or not, and SI shows a change as soon as it's made.
"""
import fcntl, json, os, re, socket, sys, tempfile, time

STATES = {'Needs approval': 0, 'Waiting for your reply': 0, 'Working': 1, 'Ready to review': 2, 'Done': 3}


def sock_path():
    if os.environ.get('SI_CTL'):
        return os.environ['SI_CTL']
    return os.path.join(os.environ.get('XDG_RUNTIME_DIR') or '/tmp', 'si-ctl.sock')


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
        if r.get('waiting'):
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
    if cmd == 'status':
        req = {'cmd': 'status'}
    elif cmd == 'peek':
        req = {'cmd': 'peek', 'id': need(0, 'a session'), 'lines': int(rest[1]) if len(rest) > 1 and rest[1].isdigit() else 40}
    elif cmd == 'transcript':
        req = {'cmd': 'transcript', 'id': need(0, 'a session'), 'count': int(rest[1]) if len(rest) > 1 and rest[1].isdigit() else 10}
    elif cmd == 'send':
        req = {'cmd': 'send', 'id': need(0, 'a session'), 'text': ' '.join(rest[1:]) or sys.exit('si send: give the text to send.')}
    elif cmd == 'open':
        req = {'cmd': 'open', 'id': need(0, 'a session')}
    elif cmd == 'notify':
        req = {'cmd': 'notify', 'text': ' '.join(rest) or sys.exit('si notify: give the text to show.')}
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
    return 0


if __name__ == '__main__':
    try:
        sys.exit(main(sys.argv[1:]))
    except KeyboardInterrupt:
        sys.exit(130)
