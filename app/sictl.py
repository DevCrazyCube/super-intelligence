#!/usr/bin/env python3
"""Talk to the running SI app from a terminal. SI, the main agent, uses this to watch and steer the other sessions.

  si status                         every session and what it's doing
  si peek <id> [lines]              the last lines of a session's terminal
  si transcript <id> [count]        the last chat messages of a Claude Code or Codex session
  si send <id> <text>               type text into a session and press Enter
  si start [--agent claude|codex|shell] [--project <name or path>] [--worktree] [task]
  si open <id>                      show a session in SI
  si notify <text>                  show a short notice in SI

An id can be a session's id, its tmux name or its title. Add --json for the raw answer.
"""
import json, os, socket, sys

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


def main(argv):
    raw = '--json' in argv
    argv = [a for a in argv if a != '--json']
    if not argv or argv[0] in ('-h', '--help', 'help'):
        print(__doc__.strip())
        return 0
    cmd, rest = argv[0], argv[1:]
    need = lambda n, what: rest[n] if len(rest) > n else sys.exit(f'si {cmd}: give {what}. See si --help.')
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
