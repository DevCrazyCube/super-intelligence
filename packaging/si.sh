#!/bin/sh
# SI launcher. With no command it opens the app (or brings the running one forward);
# status, peek, transcript, send, start, open and notify talk to the running app instead.
case "${1:-}" in
  status|peek|transcript|send|start|open|notify|remember|recall|forget|run|help|-h|--help) exec python3 -I /usr/lib/si/sictl.py "$@" ;;
esac
exec electron42 /usr/lib/si "$@"
