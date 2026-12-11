#!/usr/bin/env python3
"""Starts an agent on an AI you added in SI: python3 -I airun.py <file> -- <agent> [args...]

SI's main process writes the variables the agent needs (an API key, a base URL) to <file>, readable only by you, in
a folder only you can open under $XDG_RUNTIME_DIR. tmux runs this with the file's name; it reads the file, deletes it
and starts the agent with those variables. So a key is never in an argument list (anyone on the computer can read
those) or in tmux's environment, and the file is gone before the agent says a word. Standard library only.
"""
import json, os, stat, sys


def fail(why):
    # never the file's contents: only what went wrong
    sys.stderr.write(f"SI couldn't start this session on its AI: {why}. Start it again from SI.\n")
    sys.stderr.flush()
    sys.exit(1)


def take(p):
    """The file's variables, after checking it's yours alone, and with the file gone."""
    me = os.getuid()
    try:
        d = os.lstat(os.path.dirname(p))
    except OSError:
        fail('its folder is gone')
    if not stat.S_ISDIR(d.st_mode) or d.st_uid != me or d.st_mode & 0o077:
        fail('its folder is open to others')
    try:
        fd = os.open(p, os.O_RDONLY | os.O_NOFOLLOW | os.O_CLOEXEC)
    except OSError:
        fail('the file it was handed is gone, so it was used already or SI restarted')
    try:
        s = os.fstat(fd)
        if not stat.S_ISREG(s.st_mode) or s.st_uid != me or s.st_mode & 0o077:
            fail('the file it was handed is open to others')
        os.unlink(p)
        raw = b''
        while True:
            b = os.read(fd, 65536)
            if not b:
                break
            raw += b
            if len(raw) > 1 << 20:
                fail('the file it was handed is too big')
    finally:
        os.close(fd)
    try:
        spec = json.loads(raw.decode('utf-8'))
        env, unset = spec.get('env') or {}, spec.get('unset') or []
        if not isinstance(env, dict) or not isinstance(unset, list):
            raise ValueError
        if not all(isinstance(k, str) and isinstance(v, str) and k and '=' not in k and '\0' not in v for k, v in env.items()):
            raise ValueError
    except ValueError:
        fail('the file it was handed is not what SI writes')
    return env, unset


def main(argv):
    if len(argv) < 3 or argv[1] != '--' or not os.path.isabs(argv[0]):
        fail('it was started the wrong way')
    env, unset = take(argv[0])
    out = dict(os.environ)
    for k in unset:
        out.pop(k, None)
    out.update(env)
    try:
        os.execvpe(argv[2], argv[2:], out)
    except OSError as e:
        fail(f'{argv[2]} could not be started ({e.strerror})')


if __name__ == '__main__':
    main(sys.argv[1:])
