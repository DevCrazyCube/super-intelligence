#!/usr/bin/env python3
"""A stand-in for an agent CLI, for the README's pictures. It never calls a real agent.

    agent.py idle <name> [args]   waits, and echoes what SI types into it. Like a busy agent it queues each message
                                  and takes it in a few seconds later, writing it to the conversation's transcript
                                  the way Claude Code (a queued_command) or Codex (a user message) does
    agent.py menu <spec.json>     draws a permission menu: arrow keys move, Enter picks; a yes carries on with the
                                  turns in the spec's "then", added to the conversation a moment apart
"""
import json, os, re, sys, termios, threading, time, tty

TAKE_IN = 5  # seconds a message waits in the queue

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

def idle(name, args=()):
    print(f'{name} (stand-in for the README pictures)\n', flush=True)
    path = transcript(name, list(args))
    for line in sys.stdin:
        text = line.rstrip('\n')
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
