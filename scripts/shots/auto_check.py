#!/usr/bin/env python3
"""Checks for si run (app/sirun.py), the part of a scheduled session that runs from its systemd timer:
    python3 -I scripts/shots/auto_check.py
Each check runs si run in an empty environment: a throwaway home, the stand-in agents of clis.py first on PATH, a tmux
server of its own (TMUX_TMPDIR) and SI's control socket at a path of its own, which is either nothing (SI is closed)
or a small stand-in for SI that this script answers. The time is SI_NOW. No real agent, timer or notification is
involved. Prints one line per check and exits 1 if any failed."""
import datetime as dt, fcntl, importlib.util, json, os, shutil, socket, subprocess, sys, tempfile, threading, time

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CLIS = os.path.join(ROOT, 'scripts', 'shots', 'clis.py')
T = tempfile.mkdtemp(prefix='si-run-check-', dir=os.environ.get('TMPDIR'))
H, B, X = os.path.join(T, 'home'), os.path.join(T, 'bin'), os.path.join(T, 'tmux')
for d in (H, B, X): os.makedirs(d)
for n in ('claude', 'codex', 'gemini', 'notify-send', 'systemd-run', 'systemctl'):
    p = os.path.join(B, n); open(p, 'w').write(f'#!/bin/sh\nexec python3 -I "{CLIS}" {n} "$@"\n'); os.chmod(p, 0o755)
CALLS, SOCK = os.path.join(T, 'calls.jsonl'), os.path.join(T, 'ctl.sock')
DIR = os.path.join(H, '.agents', 'si', 'automations')
os.makedirs(DIR)
ENV = {'HOME': H, 'PATH': f'{B}:/usr/bin:/bin', 'LANG': 'C.UTF-8', 'TMUX_TMPDIR': X, 'SI_CTL': SOCK, 'SI_CALLS': CALLS,
       'SI_NOTIFY_SEND': os.path.join(B, 'notify-send'), 'SI_RUN_SETTLE': '1', 'SI_RUN_WAIT': '25', 'SHELL': '/bin/sh'}
fails, count = [], [0]


def ok(k, v, seen=None):
    count[0] += 1
    print(('ok   ' if v else 'FAIL ') + k + ('' if v or seen is None else '  ' + json.dumps(seen, default=str)[:600]))
    if not v: fails.append(k)


def tmux(*a):
    return subprocess.run(['tmux', *a], env=ENV, capture_output=True, text=True)


def si_run(name, now, *flags, extra=None):
    return subprocess.run(['python3', '-I', os.path.join(ROOT, 'app', 'sictl.py'), 'run', name, *flags], env={**ENV, 'SI_NOW': now, **(extra or {})}, capture_output=True, text=True, timeout=90)


def put(name, **a):
    a = {'title': name.replace('-', ' ').capitalize(), 'on': True, **a}
    json.dump(a, open(os.path.join(DIR, name + '.json'), 'w'))


def log(name):
    try:
        return [json.loads(l) for l in open(os.path.join(DIR, name + '.runs.jsonl')) if l.strip()]
    except OSError:
        return []


def calls(cmd=None):
    try:
        L = [json.loads(l) for l in open(CALLS) if l.strip()]
    except OSError:
        return []
    return [c for c in L if cmd is None or c['cmd'] == cmd]


def sessions():
    return [l for l in tmux('list-sessions', '-F', '#{session_name}').stdout.split() if l]


# the tmux server has to be ours, or nothing goes on
sock = tmux('start-server', ';', 'display', '-p', '#{socket_path}').stdout.strip()
if not sock.startswith(T):
    print(f'tmux would not be isolated ({sock}); stopping', file=sys.stderr); shutil.rmtree(T, ignore_errors=True); sys.exit(1)

# the pure parts first: which run, until when, what reaches the agent
spec = importlib.util.spec_from_file_location('sirun', os.path.join(ROOT, 'app', 'sirun.py'))
R = importlib.util.module_from_spec(spec); spec.loader.exec_module(R)
D = dt.datetime
wk = {'schedule': {'at': '08:30', 'days': [1, 2, 3, 4, 5]}, 'until': '11:00'}
ok('slot-today', R.last_slot(wk, D(2026, 12, 9, 9, 47)) == D(2026, 12, 9, 8, 30))
ok('slot-before-the-time-is-yesterday', R.last_slot(wk, D(2026, 12, 9, 8, 0)) == D(2026, 12, 8, 8, 30))
ok('slot-weekend-is-friday', R.last_slot(wk, D(2026, 12, 12, 9, 0)) == D(2026, 12, 11, 8, 30))
ok('slot-every', R.last_slot({'schedule': {'every': 120}}, D(2026, 12, 9, 15, 7)) == D(2026, 12, 9, 14, 0))
ok('window-until', R.window(wk, D(2026, 12, 9, 8, 30)) == D(2026, 12, 9, 11, 0))
ok('window-default', R.window({'schedule': {'at': '08:30', 'days': [3]}}, D(2026, 12, 9, 8, 30)) == D(2026, 12, 9, 11, 30))
ok('window-every', R.window({'schedule': {'every': 30}}, D(2026, 12, 9, 10, 0)) == D(2026, 12, 9, 10, 30))
ok('safe', [R.safe(x)[:1] for x in ('/clear', '#x', '@f', '!ls', '-v', 'Fine')] == ['​'] * 5 + ['F'])
ok('gist', R.gist('Morning.\n**Fix it** waits on you. [open: r1]\nCI failed. [fix: orbit | x]') == 'Fix it waits on you.', R.gist('Morning.\n**Fix it** waits on you. [open: r1]'))
tx = os.path.join(T, 'tx.jsonl')
json.dump({'type': 'user', 'message': {'content': 'go'}}, open(tx, 'w'))
with open(tx, 'a') as f:
    f.write('\n' + json.dumps({'type': 'assistant', 'message': {'content': [{'type': 'text', 'text': 'Looking.'}, {'type': 'tool_use', 'name': 'Bash'}]}}) + '\n')
ok('answer-waits-for-tools', R.answer(tx) is None)
with open(tx, 'a') as f:
    f.write(json.dumps({'type': 'user', 'message': {'content': [{'type': 'tool_result'}]}}) + '\n' + json.dumps({'type': 'assistant', 'message': {'content': [{'type': 'text', 'text': 'All quiet.'}]}}) + '\n')
ok('answer', R.answer(tx) == 'All quiet.', R.answer(tx))
argv = R.argv_for({'kind': 'briefing', 'agent': 'si', 'prompt': '/Write my briefing'}, 'sid-1', None)
ok('briefing-argv', argv[0] == 'claude' and argv[1].startswith('​/Write') and argv[2:4] == ['--session-id', 'sid-1'] and argv[4:6] == ['--permission-mode', 'dontAsk'], argv[:6])
allow, deny = argv[argv.index('--allowedTools') + 1:argv.index('--disallowedTools')], argv[argv.index('--disallowedTools') + 1:]
ok('briefing-reads', f'Bash({R.CTL} status:*)' in allow and 'Read' in allow and 'mcp__sentry__search_issues' in allow and not any('send' in x or 'Edit' == x for x in allow), allow)
ok('briefing-hands-off', all(f'Bash({R.CTL} {c}:*)' in deny for c in ('send', 'start', 'open', 'notify', 'remember', 'forget', 'run')) and 'Edit' in deny and 'Write' in deny, deny)
ok('briefing-first-time', 'This is the first briefing.' in argv[1] and '[open: <session id>]' in argv[1])
ok('briefing-since', 'The last briefing was on Tuesday 8 December at 08:31' in R.argv_for({'kind': 'briefing', 'agent': 'si', 'prompt': 'x'}, 's', D(2026, 12, 8, 8, 31))[1])
ok('others-argv', R.argv_for({'agent': 'claude', 'prompt': 'Fix it'}, 's2', None) == ['claude', '--session-id', 's2', 'Fix it'] and R.argv_for({'agent': 'codex', 'prompt': '!x'}, 's', None) == ['codex', '​!x'])

# SI closed: the briefing runs in tmux, is kept in the log, its session ends, and the desktop is told
put('morning-briefing', kind='briefing', agent='si', schedule=wk['schedule'], until='11:00', notify=True, message=True, title='Morning briefing',
    prompt='Write my morning briefing, as a short message to me.')
r = si_run('morning-briefing', '2026-12-09T09:47:00')
L = log('morning-briefing')
ok('closed-ran', r.returncode == 0 and [e['st'] for e in L] == ['start', 'done'], [r.returncode, r.stderr[-400:], L])
st = L[0] if L else {}
ok('closed-slot', st.get('slot') == '2026-12-09T08:30:00' and st.get('how') == 'tmux' and not st.get('manual'), st)
ag = [c for c in calls('claude') if c['args'][:1] != ['mcp']]
ok('closed-agent-args', len(ag) == 1 and ag[0]['args'][0].startswith('Write my morning briefing') and '--permission-mode' in ag[0]['args'] and ag[0]['cwd'] == os.path.join(H, '.agents', 'si', 'main'), [c['args'][:4] for c in ag])
done = L[1] if len(L) > 1 else {}
ok('closed-kept', 'design review at 10:00' in done.get('text', '') and done.get('gist'), done)
ok('closed-session-ended', st.get('tmux') not in sessions(), sessions())
listed = json.load(open(os.path.join(H, '.agents', 'si', 'sessions.json')))
ok('closed-listed-for-si', listed[0]['id'] == st.get('id') and listed[0]['t'] == 'Morning briefing' and listed[0]['sid'] == st.get('sid') and listed[0]['ag'] == 'claude' and listed[0]['tmux'] == st.get('tmux'), listed[:1])
ns = calls('notify-send')
ok('closed-notified', len(ns) == 1 and 'Your morning briefing is ready' in ns[0]['args'] and '-A' in ns[0]['args'], ns)

# the same slot again: nothing; the timer catching up a day the laptop slept through: skipped, said so
r = si_run('morning-briefing', '2026-12-09T10:30:00')
ok('dedupe', r.returncode == 0 and len(log('morning-briefing')) == 2 and len(calls('notify-send')) == 1, log('morning-briefing'))
r = si_run('morning-briefing', '2026-12-10T11:40:00')
L = log('morning-briefing')
ok('late-skipped', L[-1].get('st') == 'skip' and L[-1].get('why') == 'late' and L[-1].get('slot') == '2026-12-10T08:30:00' and L[-1].get('woke') == '2026-12-10T11:40', L[-1:])
ok('late-no-agent', len([c for c in calls('claude') if c['args'][:1] != ['mcp']]) == 1)
# the next briefing knows when the last one was
open(CALLS, 'w').close()
r = si_run('morning-briefing', '2026-12-11T08:31:00')
ag = [c for c in calls('claude') if c['args'][:1] != ['mcp']]
ok('since-last', ag and 'The last briefing was on' in ag[0]['args'][0], [c['args'][0][-300:] for c in ag])

# off: the timer does nothing; Run now still runs it
put('chores', agent='shell', cwd=H, prompt=f'echo done > "{H}/chores.txt"', schedule={'every': 60}, on=False)
r = si_run('chores', '2026-12-09T10:17:00')
ok('off-does-nothing', r.returncode == 0 and not log('chores'))
r = si_run('chores', '2026-12-09T10:17:00', '--now')
for _ in range(30):
    if os.path.exists(os.path.join(H, 'chores.txt')): break
    time.sleep(0.2)
L = log('chores')
ok('run-now-shell', L and L[0]['st'] == 'start' and L[0]['manual'] and open(os.path.join(H, 'chores.txt')).read().strip() == 'done', L)
ok('shell-stays-open', L and L[0]['tmux'] in sessions(), sessions())
if L: tmux('kill-session', '-t', '=' + L[0]['tmux'])

# one at a time
put('busy', agent='claude', cwd=H, prompt='x', schedule={'every': 15})
lk = open(os.path.join(DIR, 'busy.lock'), 'w'); fcntl.flock(lk, fcntl.LOCK_EX)
r = si_run('busy', '2026-12-09T10:17:00')
ok('locked', r.returncode == 1 and 'running already' in r.stderr and not log('busy'), r.stderr)
lk.close()
ok('unknown', si_run('nope', '2026-12-09T10:00:00').returncode == 1)
ok('bad-name', si_run('../x', '2026-12-09T10:00:00').returncode == 2)

# SI open: si run asks SI to start the session, and tells SI when it's done instead of the desktop
asked, done_evt = [], threading.Event()
srv = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM); srv.bind(SOCK); srv.listen(4)
def app():
    while not done_evt.is_set():
        try:
            srv.settimeout(0.5); c, _ = srv.accept()
        except OSError:
            continue
        buf = b''
        while b'\n' not in buf:
            d = c.recv(65536)
            if not d: break
            buf += d
        q = json.loads(buf.split(b'\n')[0]); asked.append(q); a = {'ok': True}
        if q['cmd'] == 'autorun':
            # what SI's page does: a session in tmux, with the command line it was given
            name = 'si-' + str(len(asked)).zfill(6)
            tmux('new-session', '-d', '-s', name, '-c', q['cwd'], '-e', f'SI_CTL={SOCK}', R.shlex.join(q['args']))
            a = {'id': 'r-test', 'tmux': name}
        elif q['cmd'] == 'status':
            a = {'sessions': [{'id': 'rpix1', 'title': 'Fix the collision bug', 'project': 'pixel-garden', 'waiting': 'Asking in the terminal', 'state': 'Needs approval'}]}
        c.sendall((json.dumps(a) + '\n').encode()); c.close()
th = threading.Thread(target=app, daemon=True); th.start()
open(CALLS, 'w').close()
r = si_run('morning-briefing', '2026-12-14T08:30:05')
done_evt.set(); th.join(2); srv.close()
L = log('morning-briefing')
cmds = [q['cmd'] for q in asked]
ok('open-asked-si', cmds[:1] == ['autorun'] and 'autodone' in cmds, cmds)
run = asked[0] if asked else {}
ok('open-request', run.get('name') == 'morning-briefing' and run.get('slot') == '2026-12-14T08:30:00' and run.get('agent') == 'claude' and run.get('args', [None])[0] == 'claude' and run.get('sid') in run.get('args', []), {k: v for k, v in run.items() if k != 'args'})
ok('open-logged', L[-2].get('how') == 'app' and L[-2].get('id') == 'r-test' and L[-1].get('st') == 'done', L[-2:])
ok('open-briefing-saw-sessions', '[open: rpix1]' in L[-1].get('text', ''), L[-1].get('text', '')[:300])
ok('open-no-desktop', not calls('notify-send'), calls('notify-send'))
ok('open-session-ended', not [s for s in sessions() if s.startswith('si-0')], sessions())

tmux('kill-server')
shutil.rmtree(T, ignore_errors=True)
print(f'{count[0] - len(fails)} of {count[0]} passed' + (f'; failed: {", ".join(fails)}' if fails else ''))
sys.exit(1 if fails else 0)
