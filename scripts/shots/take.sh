#!/bin/sh
# Takes the README's pictures: builds the example world (world.py) in a temporary folder, starts stand-in agents
# (agent.py) on a tmux server of its own, drives SI through its screens offscreen (tour.js), and writes the
# pictures to docs/. No real agent runs and nothing outside the temporary folder is touched.
#
#   sh scripts/shots/take.sh [tour.js [after.js]]
#
# With a second script, SI quits after the first and starts again on the same world and tmux server, then runs it:
# for checking what lasts across a restart. SI_SHOTS_DURING=<script> runs that script alongside SI, with the
# temporary folder as its argument (ai_check.py looks at the running sessions from outside SI).
#
# GitHub is a stand-in too (ghstub.mjs, reached through SI_UPDATE_API), serving a made-up release, with a stand-in
# pkexec (SI_PKEXEC) that runs nothing; SI counts as installed from the package (SI_UPDATE_INSTALLED, default 1; set it
# empty for SI from source).
# The AI providers and model servers are stand-ins too (aistub.py), reached through SI_AI_STUB; the only keys are
# made up, and SI_TEST_KEY_SHA256 lets the stand-in agents tell them apart without writing them down. Electron has no
# keyring here, so it keeps keys as plain text (0600), as on a desktop without one; SI_SHOTS_KEYRING=1 gives it a
# gnome-keyring of its own, on a D-Bus of its own, with its files and sockets in the temporary folder.
# SI_WORLD=fresh makes it the computer before SI (world.py fresh): no sessions, notes or SI conversation.
set -eu
cd "$(dirname "$0")/../.."
ROOT=$PWD
W=$(mktemp -d "${TMPDIR:-/tmp}/si-shots.XXXXXX")
STUB_PID= DUR_PID= GH_PID=
trap 'tmx kill-server 2>/dev/null || true; for p in $STUB_PID $DUR_PID $GH_PID; do kill "$p" 2>/dev/null || true; done; sleep 1; rm -rf "$W" 2>/dev/null || { sleep 2; rm -rf "$W"; }' EXIT
python3 scripts/build.py app >/dev/null
python3 scripts/shots/world.py "$W" ${SI_WORLD:-} >/dev/null
mkdir -p "$W/tmux" "$W/shots" "$W/stub"
python3 -I scripts/shots/aistub.py "$W/stub" & STUB_PID=$!
for _ in $(seq 50); do [ -s "$W/stub/stub.port" ] && break; sleep 0.1; done
STUB="http://127.0.0.1:$(cat "$W/stub/stub.port")"
node scripts/shots/ghstub.mjs "$W/gh" & GH_PID=$!
for _ in $(seq 100); do [ -s "$W/gh/port" ] && break; sleep 0.1; done
GH="http://127.0.0.1:$(cat "$W/gh/port")"
KEYS=$(for k in sk-test-si-0000 sk-test-si-4f2a sk-test-si-bad1; do printf '%s' "$k" | sha256sum | cut -c1-64; done | paste -sd,)

# a tmux server of its own, with the made-up home; tmux falls back to your real server if its folder is missing
tmx() { env -i HOME="$W/home" USER=sam SHELL=/bin/bash PATH="$W/bin:/usr/bin" TERM=xterm-256color LANG=en_US.UTF-8 TMUX_TMPDIR="$W/tmux" tmux "$@"; }
sock=$(tmx start-server \; display -p '#{socket_path}' 2>/dev/null || true)
case "$sock" in "$W"/*) ;; *) echo "tmux would not be isolated ($sock); stopping" >&2; exit 1 ;; esac

A="python3 -I $ROOT/scripts/shots/agent.py"
if [ "${SI_WORLD:-}" != fresh ]; then
tmx new-session -d -s si-orb1 -x 132 -y 36 -c "$W/home/orbit" "$A idle claude"
tmx set -g status off
# what the stand-ins SI starts in tmux are asked to do goes into the same log as the rest (clis.py)
tmx set-environment -g SI_CALLS "$W/calls.jsonl"
tmx set-environment -g SI_TEST_KEY_SHA256 "$KEYS"
tmx new-session -d -s si-fld1 -x 132 -y 36 -c "$W/home/fieldnotes" "$A idle codex"
tmx new-session -d -s si-pix1 -x 132 -y 36 -c "$W/home/pixel-garden" "$A menu $W/menu.json"
tmx new-session -d -s si-dot1 -x 132 -y 36 -c "$W/home/dotfiles" "bash --norc --noprofile -i"
sleep 0.5
# a prompt like a real one; ls -go leaves out the owner, which would be your login
tmx send-keys -t si-dot1 -l "PS1='\[\e[38;5;141m\]~/dotfiles\[\e[0m\] \[\e[38;5;212m\]❯\[\e[0m\] '; clear"; tmx send-keys -t si-dot1 Enter; sleep 0.3
for c in 'git log --oneline --decorate --graph -6' 'git status -sb' 'ls -go --color=always hypr'; do
  tmx send-keys -t si-dot1 -l "$c"; tmx send-keys -t si-dot1 Enter; sleep 0.2
done
fi

# SI itself, offscreen: an empty environment apart from the Wayland connection it draws through, so it can't reach
# your SI profile (~/.config/SI), your compositor's controls or your tmux; everything it writes stays in the temporary folder
S=${SI_SCALE:-2} SZ=${SI_SIZE:-1440x900}
KR= KS=
if [ -n "${SI_SHOTS_KEYRING:-}" ]; then
  mkdir -p "$W/rt"; chmod 700 "$W/rt"
  printf '%s\n' '#!/bin/sh' 'rt=$1; shift' \
    'printf made-up | XDG_RUNTIME_DIR="$rt" gnome-keyring-daemon --unlock --components=secrets >/dev/null' 'exec "$@"' > "$W/keyring.sh"
  KR="dbus-run-session -- sh $W/keyring.sh $W/rt" KS=--password-store=gnome-libsecret
fi
launch() { env -i HOME="$W/home" USER=sam PATH="$W/bin:/usr/bin" SHELL=/bin/bash LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 \
  WAYLAND_DISPLAY="${WAYLAND_DISPLAY:?needs a Wayland session to draw in}" XDG_RUNTIME_DIR="${XDG_RUNTIME_DIR:?}" \
  XDG_CONFIG_HOME="$W/home/.config" XDG_DATA_HOME="$W/home/.local/share" XDG_CACHE_HOME="$W/home/.cache" \
  XDG_STATE_HOME="$W/home/.local/state" TMUX_TMPDIR="$W/tmux" SI_CTL_SOCK="$W/ctl.sock" \
  SI_SHOT="$W/last.png" SI_SHOT_DIR="$W/shots" SI_SHOT_GLASS=1 SI_SHOT_HOST=workstation SI_SCALE="$S" SI_SIZE="$SZ" \
  SI_FPS="${SI_FPS:-15}" SI_TEST="$1" SI_CALLS="$W/calls.jsonl" SI_SYSTEMCTL="$W/bin/systemctl" SI_UNIT_DIR="$W/units" \
  SI_NOTIFY_LOG="$W/notify.jsonl" SI_NOTIFY_SEND="$W/bin/notify-send" SI_RUN_SETTLE=1 SI_RUN_WAIT=90 \
  SI_AI_STUB="$STUB" SI_AI_RUN="$W/run" SI_UPDATE_API="$GH" SI_PKEXEC="$W/gh/pkexec" SI_UPDATE_INSTALLED="${SI_UPDATE_INSTALLED-1}" \
  SI_OS_RELEASE="$W/os-release" SI_TOOLS_PATH="$W/tools:$W/bin" SI_SIGNED_OUT="${SI_SIGNED_OUT:-}" XDG_CURRENT_DESKTOP=Hyprland \
  $KR /usr/lib/electron42/electron --ozone-platform=wayland --lang=en-US $KS app 2>&1 | grep -E '^(SI_TEST>|console>)' || true; }
if [ -n "${SI_SHOTS_DURING:-}" ]; then python3 -I "$SI_SHOTS_DURING" "$W" & DUR_PID=$!; fi
launch "${1:-scripts/shots/tour.js}"
if [ -n "${2:-}" ]; then launch "$2"; fi
SI_SCALE="$S" SI_SIZE="$SZ" python3 scripts/shots/finish.py "$W/shots" "${SI_SHOTS_OUT:-docs}"
