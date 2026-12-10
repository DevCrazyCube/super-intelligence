#!/usr/bin/env python3
"""SI's terminal helper: runs one command in a pseudo-terminal and relays it over pipes.
   usage: ptyhost.py COLS ROWS CWD -- COMMAND [ARGS...]
   stdin is typed input, stdout is terminal output, fd 3 takes "COLS ROWS" lines to resize.
   Pure standard library, so SI needs no native Node modules."""
import errno, fcntl, os, pty, select, signal, struct, sys, termios

def main():
    cols, rows, cwd = int(sys.argv[1]), int(sys.argv[2]), sys.argv[3]
    argv = sys.argv[sys.argv.index('--') + 1:]
    pid, fd = pty.fork()
    if pid == 0:
        try:
            os.chdir(cwd)
        except OSError:
            pass
        os.environ['TERM'] = 'xterm-256color'
        os.environ['COLORTERM'] = 'truecolor'
        try:
            os.execvp(argv[0], argv)
        except OSError as e:
            sys.stderr.write(f'SI could not start {argv[0]}: {e.strerror}\r\n')
            os._exit(127)

    def setsize(c, r):
        fcntl.ioctl(fd, termios.TIOCSWINSZ, struct.pack('HHHH', r, c, 0, 0))

    setsize(cols, rows)
    try:
        os.fstat(3)
        ctl = 3
    except OSError:
        ctl = None
    watch = [0, fd] + ([ctl] if ctl is not None else [])
    pending = b''

    def write_all(f, data):
        while data:
            try:
                n = os.write(f, data)
                data = data[n:]
            except InterruptedError:
                continue

    while True:
        try:
            ready, _, _ = select.select(watch, [], [])
        except InterruptedError:
            continue
        if fd in ready:
            try:
                data = os.read(fd, 65536)
            except OSError as e:
                data = b'' if e.errno == errno.EIO else b''
            if not data:
                break
            write_all(1, data)
        if 0 in ready:
            data = os.read(0, 65536)
            if not data:
                os.kill(pid, signal.SIGHUP)
                break
            write_all(fd, data)
        if ctl is not None and ctl in ready:
            data = os.read(ctl, 4096)
            if not data:
                watch.remove(ctl)
            else:
                pending += data
                *lines, pending = pending.split(b'\n')
                for line in lines:
                    try:
                        c, r = (int(x) for x in line.split())
                        setsize(c, r)
                        os.kill(pid, signal.SIGWINCH)
                    except (ValueError, OSError):
                        pass
    try:
        _, status = os.waitpid(pid, 0)
        code = os.waitstatus_to_exitcode(status)
    except ChildProcessError:
        code = 0
    sys.exit(code if code >= 0 else 128 - code)

if __name__ == '__main__':
    main()
