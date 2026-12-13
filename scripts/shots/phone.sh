#!/bin/sh
# Tests SI on a phone from end to end, and takes its pictures, without a phone: the example world (world.py) and
# stand-in agents as in take.sh, SI offscreen, an SSH server of its own on a free port of 127.0.0.1 with its own host
# key and its own authorized_keys inside the world, relay.js standing in for the phone app's shell, and the phone's
# page in headless Chrome at a phone's size (phone-tour.js). Pings go to a stand-in for ntfy.sh, staying awake to a
# stand-in for systemd-inhibit. Nothing outside the temporary folder is touched, and no real agent runs.
#
#   sh scripts/shots/phone.sh          pictures go to $SI_SHOTS_OUT (default: docs/phone)
set -eu
cd "$(dirname "$0")/../.."
ROOT=$PWD
W=$(mktemp -d "${TMPDIR:-/tmp}/si-phone.XXXXXX")
OUT=${SI_SHOTS_OUT:-docs/phone}
PIDS=""
tmx() { env -i HOME="$W/home" USER=sam SHELL=/bin/bash PATH="$W/bin:/usr/bin" TERM=xterm-256color LANG=en_US.UTF-8 TMUX_TMPDIR="$W/tmux" tmux "$@"; }
bye() { for p in $PIDS; do kill "$p" 2>/dev/null || true; done; [ -f "$W/sshd/pid" ] && kill "$(cat "$W/sshd/pid")" 2>/dev/null || true
  pkill -f -- "--lang=en-US $ROOT/app\$" 2>/dev/null || true; tmx kill-server 2>/dev/null || true; sleep 1; rm -rf "$W" 2>/dev/null || { sleep 2; rm -rf "$W"; }; }
trap bye EXIT
free() { python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1",0)); print(s.getsockname()[1])'; }

python3 scripts/build.py phone >/dev/null
python3 scripts/shots/world.py "$W" >/dev/null
mkdir -p "$W/tmux" "$W/shots" "$W/phone-shots" "$W/sshd" "$W/home/.ssh" "$W/power/AC" "$W/home/.agents/si"
chmod 700 "$W/home/.ssh"
echo Mains > "$W/power/AC/type"; echo 1 > "$W/power/AC/online"
# pings on, to the stand-in ntfy; staying awake on, with the stand-in systemd-inhibit
printf '{"pings":true,"topic":"si-test-topic","awake":true}\n' > "$W/home/.agents/si/phone.json"
cat > "$W/bin/systemd-inhibit" <<E
#!/bin/sh
# like systemd-inhibit: holds while its command (cat, reading SI's end of a pipe) runs
echo "start \$*" >> "$W/inhibit.log"
cat > /dev/null
echo stop >> "$W/inhibit.log"
E
chmod +x "$W/bin/systemd-inhibit"

sock=$(tmx start-server \; display -p '#{socket_path}' 2>/dev/null || true)
case "$sock" in "$W"/*) ;; *) echo "tmux would not be isolated ($sock); stopping" >&2; exit 1 ;; esac
A="python3 -I $ROOT/scripts/shots/agent.py"
tmx new-session -d -s si-orb1 -x 132 -y 36 -c "$W/home/orbit" "$A idle claude"
tmx set -g status off
tmx new-session -d -s si-fld1 -x 132 -y 36 -c "$W/home/fieldnotes" "$A idle codex"
tmx new-session -d -s si-pix1 -x 132 -y 36 -c "$W/home/pixel-garden" "$A menu $W/menu.json"
tmx new-session -d -s si-dot1 -x 132 -y 36 -c "$W/home/dotfiles" "bash --norc --noprofile -i"
sleep 0.5
tmx send-keys -t si-dot1 -l "PS1='\[\e[38;5;141m\]~/dotfiles\[\e[0m\] \[\e[38;5;212m\]❯\[\e[0m\] '; clear"; tmx send-keys -t si-dot1 Enter; sleep 0.3
for c in 'git log --oneline --decorate --graph -6' 'git status -sb'; do tmx send-keys -t si-dot1 -l "$c"; tmx send-keys -t si-dot1 Enter; sleep 0.2; done

# the stand-in for ntfy.sh: keeps what it's sent
NP=$(free)
node -e 'require("http").createServer((q,r)=>{let b="";q.on("data",d=>b+=d);q.on("end",()=>{require("fs").appendFileSync(process.argv[1],JSON.stringify({url:q.url,click:q.headers["x-click"],title:q.headers.title,body:b})+"\n");r.end("{}")})}).listen(+process.argv[2],"127.0.0.1")' "$W/ntfy.log" "$NP" &
PIDS="$PIDS $!"

# an SSH server of the test's own: as you, on 127.0.0.1 only, with its own host key and the world's authorized_keys
SP=$(free)
ssh-keygen -q -t ed25519 -N '' -C test-host -f "$W/sshd/host"
cat > "$W/launch.sh" <<E
#!/bin/sh
# what \`si launch\` runs in this test in place of the app: SI offscreen again, on the same world
cd "$ROOT" && exec sh "$W/desk.sh" "$ROOT/scripts/shots/phone-desk2.js" >> "$W/desk2.log" 2>&1
E
chmod +x "$W/launch.sh"
cat > "$W/sshd/config" <<E
Port $SP
ListenAddress 127.0.0.1
HostKey $W/sshd/host
PidFile $W/sshd/pid
AuthorizedKeysFile $W/home/.ssh/authorized_keys
PubkeyAuthentication yes
PasswordAuthentication no
KbdInteractiveAuthentication no
UsePAM no
StrictModes no
AllowUsers $(id -un)
SetEnv SI_CTL=$W/ctl.sock SI_LAUNCH=$W/launch.sh
LogLevel ERROR
E
/usr/bin/sshd -f "$W/sshd/config" -E "$W/sshd/log"
sleep 0.5; [ -f "$W/sshd/pid" ] || { echo "the test SSH server didn't start:" >&2; cat "$W/sshd/log" >&2; exit 1; }

# SI itself, offscreen, as in take.sh, told where the test's SSH server, ntfy and power supply are
S=${SI_SCALE:-2} SZ=${SI_SIZE:-1440x900}
cat > "$W/desk.sh" <<E
#!/bin/sh
exec env -i HOME="$W/home" USER=sam PATH="$W/bin:/usr/bin" SHELL=/bin/bash LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 \\
  WAYLAND_DISPLAY="${WAYLAND_DISPLAY:?needs a Wayland session to draw in}" XDG_RUNTIME_DIR="${XDG_RUNTIME_DIR:?}" \\
  XDG_CONFIG_HOME="$W/home/.config" XDG_DATA_HOME="$W/home/.local/share" XDG_CACHE_HOME="$W/home/.cache" \\
  XDG_STATE_HOME="$W/home/.local/state" TMUX_TMPDIR="$W/tmux" SI_CTL_SOCK="$W/ctl.sock" \\
  SI_SHOT="$W/last.png" SI_SHOT_DIR="$W/shots" SI_SHOT_GLASS=1 SI_SHOT_HOST=workstation SI_SCALE="$S" SI_SIZE="$SZ" SI_FPS=15 \\
  SI_SYSTEMCTL="$W/bin/systemctl" SI_UNIT_DIR="$W/units" SI_NOTIFY_LOG="$W/notify.jsonl" SI_NOTIFY_SEND="$W/bin/notify-send" \\
  SI_PAIR_ADDR=127.0.0.1 SI_PAIR_HOST=workstation SI_SSH_PORT=$SP SI_SSH_HOSTKEY="$W/sshd/host.pub" \\
  SI_NTFY=http://127.0.0.1:$NP SI_POWER_DIR="$W/power" SI_TEST="\$1" \\
  /usr/lib/electron42/electron --ozone-platform=wayland --lang=en-US "$ROOT/app"
E
sh "$W/desk.sh" "$ROOT/scripts/shots/phone-desk.js" > "$W/desk1.log" 2>&1 &
DESK1=$!; PIDS="$PIDS $DESK1"

# the stand-in phone app, and the phone's page in headless Chrome
RP=$(free) TOK=$(python3 -c 'import secrets; print(secrets.token_hex(16))')
UI="$ROOT/phone/assets/ui" STATE="$W/phone" PAIR_LINK="$W/home/.pairlink" PORT=$RP TOKEN=$TOK SSH_HOST=127.0.0.1 SSH_USER=$(id -un) \
  node scripts/shots/relay.js > "$W/relay.log" 2>&1 &
PIDS="$PIDS $!"
CP=$(free)
google-chrome-stable --headless=new --remote-debugging-port=$CP --user-data-dir="$W/chrome" --no-first-run --no-default-browser-check \
  --disable-extensions --disable-sync --disable-background-networking --disable-component-update about:blank > "$W/chrome.log" 2>&1 &
PIDS="$PIDS $!"
for i in $(seq 50); do curl -s "http://127.0.0.1:$CP/json/version" >/dev/null 2>&1 && break; sleep 0.2; done

node scripts/shots/phone-tour.js "$CP" "http://127.0.0.1:$RP/index.html?t=$TOK" "$W/phone-shots" "$W" &
TOUR=$!
for i in $(seq 1800); do [ -f "$W/phone-step1" ] && break; sleep 0.5; done

# the commands the phone and SI use, against the same running SI
si() { env -i SI_CTL="$W/ctl.sock" HOME="$W/home" PATH=/usr/bin python3 -I app/sictl.py "$@"; }
{
  echo "== si projects"; si projects
  echo "== si transcript --after"; si transcript "Add a dark mode" --after 2 --json | python3 -c 'import json,sys; r=json.load(sys.stdin); print(len(r["messages"]), "after 2 of", r["total"], "first", r["messages"][0]["n"] if r["messages"] else None)'
  echo "== si watch (3 s)"; timeout 3 sh -c "env -i SI_CTL=$W/ctl.sock PATH=/usr/bin python3 -I app/sictl.py watch" | head -c 300; echo
  echo "== si ssh refuses other commands"; env -i SSH_ORIGINAL_COMMAND='cat /etc/passwd' SI_CTL="$W/ctl.sock" PATH=/usr/bin python3 -I app/sictl.py ssh 2>&1 || true
  echo "== si ssh hello"; env -i SSH_ORIGINAL_COMMAND='si hello' SI_CTL="$W/ctl.sock" PATH=/usr/bin python3 -I app/sictl.py ssh
  echo "== a refused call"; { printf '{"i":1,"c":"fs:open","a":["/etc"]}\n{"i":2,"c":"buddy","a":[true]}\n{"i":3,"c":"which","a":[]}\n{"i":4,"c":"update:install","a":[]}\n{"i":5,"c":"update:check","a":[]}\n{"i":6,"c":"update:get","a":[]}\n'; sleep 2; } | timeout 3 sh -c "env -i SI_CTL=$W/ctl.sock PATH=/usr/bin python3 -I app/sictl.py rpc" | python3 -c 'import json,sys
for l in sys.stdin:
    m=json.loads(l)
    if "i" in m: print(m["i"], json.dumps(m["r"])[:90])'
} > "$W/cli.txt" 2>&1 || true

# the phone app's own code (Dart, dartssh2) against the same SI: a second pairing code, then its live test
if command -v "${FLUTTER:-flutter}" >/dev/null; then
  si notify '§pair2' >/dev/null
  for i in $(seq 100); do [ -f "$W/home/.pairlink2" ] && break; sleep 0.2; done
  ( cd phone && SI_LIVE_LINK="$W/home/.pairlink2" SI_LIVE_ADDR=127.0.0.1 SI_LIVE_USER=$(id -un) "${FLUTTER:-flutter}" test test/live_test.dart ) > "$W/dart.txt" 2>&1 \
    && echo "dart live test: passed" >> "$W/dart.txt" || echo "dart live test: FAILED" >> "$W/dart.txt"
else echo "dart live test: skipped, no flutter (set FLUTTER)" > "$W/dart.txt"; fi
si notify '§done' >/dev/null
for i in $(seq 120); do kill -0 "$DESK1" 2>/dev/null || break; sleep 0.5; done
sleep 1; touch "$W/phone-step2"
set +e; wait $TOUR; TOURED=$?; set -e
si notify '§done' >/dev/null 2>&1 || true
sleep 3

echo "== desktop"; grep -E '^(SI_TEST>|console>)' "$W/desk1.log" | cut -c1-600 || true
echo "== desktop after si launch"; grep -E '^(SI_TEST>|console>)' "$W/desk2.log" 2>/dev/null | cut -c1-300 || true
echo "== cli"; cat "$W/cli.txt"
echo "== dart"; tail -15 "$W/dart.txt"
echo "== pings"; cat "$W/ntfy.log" 2>/dev/null || echo none
echo "== staying awake"; cat "$W/inhibit.log" 2>/dev/null || echo none
echo "== relay"; cat "$W/relay.log"
echo "== sshd"; cat "$W/sshd/log" 2>/dev/null | tail -5
mkdir -p "$OUT"
cp "$W"/phone-shots/* "$OUT/"
[ -n "$(ls "$W/shots" 2>/dev/null)" ] && SI_SCALE="$S" SI_SIZE="$SZ" python3 scripts/shots/finish.py "$W/shots" "$OUT" >/dev/null || true
echo "== tour exit $TOURED, pictures in $OUT"
exit $TOURED
