#!/usr/bin/env python3
"""A stand-in for an agent CLI, for the README's pictures. It never calls a real agent.

    agent.py idle <name>          waits, and echoes what SI types into it
    agent.py menu <spec.json>     draws a permission menu: arrow keys move, Enter picks; a yes carries on with the
                                  turns in the spec's "then", added to the conversation a moment apart
"""
import json, os, sys, termios, time, tty

def idle(name):
    print(f'{name} (stand-in for the README pictures)\n', flush=True)
    for line in sys.stdin:
        print(f'> {line.strip()}', flush=True)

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
    {'idle': lambda: idle(sys.argv[2]), 'menu': lambda: menu(sys.argv[2])}[sys.argv[1]]()
