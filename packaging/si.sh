#!/bin/sh
# SI launcher. With no command it opens the app (or brings the running one forward).
# Its commands (si help lists them) talk to the running app instead, or keep SI's notes.
case "${1:-}" in
  status|peek|transcript|send|start|open|notify|choose|ask|projects|watch|rpc|launch|ssh|remember|recall|forget|run|help|-h|--help) exec python3 -I /usr/lib/si/sictl.py "$@" ;;
esac
exec electron42 /usr/lib/si "$@"
