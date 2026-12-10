# Working on SI

## Layout

| Path | What it is |
| --- | --- |
| `ui/` | The interface: plain HTML, CSS and JavaScript, no framework and no bundler |
| `ui/app.js` | Routing, the SI tab, sessions, chat, dialogs, settings |
| `ui/fm.js` | The file manager |
| `ui/mascot.js` | SI, the mascot, drawn with three.js; `ui/buddy.html` is the page for its desktop window, `ui/spot.html` its launcher card |
| `ui/paint.js` | The marbled paint in SI's box and a session's reply box: a small WebGL2 fluid simulation |
| `ui/motion.js` | GSAP motion helpers |
| `ui/auto.js`, `ui/auto.css` | Connectors, sessions on a schedule and the morning briefing in SI's chat; `app.js` calls in at a few marked places |
| `ui/vendor/` | GSAP, three.js, xterm.js and the Figtree and JetBrains Mono fonts, each with its license |
| `app/main.js` | The Electron main process: files, git, trash, tmux, transcripts, SI's control socket, the desktop window, Hyprland |
| `app/preload.js` | The `window.si` bridge between the page and the main process |
| `app/connectors.js` | The connector list in `~/.agents/connectors.json`, written into each agent's settings with its own `mcp` command |
| `app/automations.js` | Sessions on a schedule in `~/.agents/si/automations`, and their systemd user timers |
| `app/autohost.js` | Builds both with the real system plugged in, and answers the page for them |
| `app/sirun.py` | `si run <name>`: one run of a session on a schedule, with SI open or closed (standard library only) |
| `app/ptyhost.py` | The terminal helper (standard library only) |
| `app/sictl.py` | The `si status`, `si send` and other commands, and `si remember`, `recall` and `forget`, which work on SI's notes without the app (standard library only); `si rpc`, `si launch` and `si ssh` for the phone |
| `app/remote.js` | The phone's way in: `si rpc` joins the app on its control socket and makes the window's calls, served by the same handlers |
| `app/phones.js` | Pairing a phone, pings to it through ntfy.sh, and keeping the computer awake while agents work |
| `phone/` | The Android app (Flutter): SI's own page in a WebView, reaching the computer over SSH; see `phone/README.md` |
| `app/ui/` | Made from `ui/` by `scripts/build.py`; not in the repository, don't edit it |
| `packaging/` | The launcher, desktop entry, icon and the Arch `PKGBUILD` |
| `scripts/build.py` | Copies `ui/` into `app/ui/` for the app, and into `phone/assets/ui/` for the phone (`build.py phone`) |
| `scripts/dist.sh` | Builds the app and packs `build/si-<version>.tar.gz`, the source the `PKGBUILD` installs |
| `scripts/shots/` | Makes the README's pictures and recordings (see below) |

The interface also runs as a browser preview with scripted sessions (`python3 scripts/build.py artifact`). Its
sample data is made from a real home folder, so it isn't in this repository, and the build skips the preview
without it.

## Run from source

```sh
python3 scripts/build.py app
electron42 app
```

`electron42` is Electron 42 as Arch packages it. SI also needs `python`, `git` and `tmux`, and finds the agents
on `PATH` (`claude`, `codex`, `gemini`).

## Build the Arch package

```sh
sh scripts/dist.sh                                   # writes build/si-<version>.tar.gz
mkdir -p /tmp/si-pkg && cp packaging/aur/PKGBUILD build/si-*.tar.gz /tmp/si-pkg/
cd /tmp/si-pkg && makepkg -si
```

This installs `/usr/bin/si`, the app in `/usr/lib/si`, and SI in your app launcher.

SI is not on the AUR yet. To publish it there: point `source` in the `PKGBUILD` at a tagged release tarball, run
`updpkgsums`, then `makepkg --printsrcinfo > .SRCINFO` and push both to `ssh://aur@aur.archlinux.org/si.git`.

## Testing offscreen

`SI_SHOT=out.png SI_TEST=script.js electron42 app` renders offscreen, runs `script.js` in the page, saves a
screenshot and quits. It skips the control socket unless you give it one with `SI_CTL_SOCK=<path>`, so it never
takes over a running SI's socket.

Run it with a home of its own (`HOME`, and `XDG_CONFIG_HOME` and the other `XDG_*` folders under it): otherwise it
opens your real SI profile in `~/.config/SI` and can change it, for example by saving a zoom level there.

| Variable | What it does |
| --- | --- |
| `SI_SHOT` | Where the final screenshot goes; turns on offscreen rendering |
| `SI_TEST` | A script to run in the page; what it returns is printed as `SI_TEST> …` |
| `SI_SHOT_DIR` | Lets the script save pictures: `console.log('si:shot <name>')` saves what's on screen, `si:rec <name> [x y w h]` … `si:rec` saves every frame in between, cut to that box, with the time of each |
| `SI_SCALE` | Renders at 2× (or more) for sharp pictures |
| `SI_SIZE` | The page size in CSS pixels, `1440x900` by default |
| `SI_FPS` | Frames a second while offscreen |
| `SI_SHOT_GLASS` | Draws the window as glass, as on Hyprland with blur on |
| `SI_SHOT_HOST` | The machine name the sidebar shows |

## The README's pictures

```sh
sh scripts/shots/take.sh                                         # the stills, at 2×
SI_SCALE=1 SI_FPS=30 sh scripts/shots/take.sh scripts/shots/clips.js   # the two recordings
```

`take.sh` builds an example world in a temporary folder (`world.py`: a made-up home with four projects, their git
history, Claude Code and Codex conversations, skills, SI's notes and session list), starts stand-in agents (`agent.py`)
on a tmux server of its own, and runs SI offscreen on it with an empty environment, so it can't reach your SI
profile, your compositor or your tmux. `tour.js` walks the screens, then adds two connectors, schedules a session
and runs the morning briefing once through the stand-ins (`clis.py`) for the pictures of those. `finish.py` lays each
frame over a generated wallpaper with rounded corners and a soft shadow, and writes WebP files to `docs/`. Needs a
Wayland session to draw in, Pillow, and `img2webp` (libwebp) for the recordings.

The phone's picture is four screens from `phone.sh` (see [phone/README.md](../phone/README.md#testing)), side by side
in the same frame:

```sh
python3 scripts/shots/phones.py docs/phone-dark.webp home.png drawer.png chat.png terminal.png
```

The stand-ins never call a real agent. The permission question in the collision session is drawn by `agent.py`;
answering yes makes it add two turns to that conversation, the way Claude Code would.

## Checks

```sh
SI_SHOTS_OUT=/tmp/si-checks sh scripts/shots/take.sh scripts/shots/mention.js
```

`mention.js` checks the `#` session mentions on the same example world: the list, picking with keys and the mouse,
`#<id>`, the chips, what goes out after a rename, and that nothing reaching SI's agent starts with `#`, `/`, `@` or
`!`. The stand-ins write what reached their input to the conversation, so it reads there what really arrived. It
prints `SI_TEST> {...}` with every check, and `fail` lists the ones that didn't pass. `SI_SHOTS_OUT` keeps its
pictures out of `docs/`.

```sh
node scripts/shots/auto_unit.mjs                  # connectors.js and automations.js, no Electron
python3 -I scripts/shots/auto_check.py            # si run, with SI closed and with a stand-in SI
SI_SHOTS_OUT=/tmp/si-checks sh scripts/shots/take.sh scripts/shots/auto.js
```

Connectors and scheduled sessions change other programs' settings and the system's timers, so their checks never
reach the real ones. The agents' CLIs, `systemctl` and `notify-send` are the stand-ins in `clis.py`: `mcp add`,
`remove` and `login` change made-up config files under the throwaway home the way the real commands would, and every
call is a line in `$SI_CALLS`. `auto_unit.mjs` runs the two modules in a throwaway home with systemd as a function
that writes down what it's asked. `auto_check.py` runs `si run` in an empty environment with a tmux server of its own,
first with SI closed (the session goes straight into tmux under a lock, and the desktop is told through the stand-in
`notify-send`), then with a small stand-in for SI's socket; it covers which run is due, the catch-up window, a day
skipped because the laptop slept, one run per slot, and what the briefing may do. `auto.js` drives SI itself: adding,
signing in to and removing connectors, a session scheduled from New session, changing, pausing and deleting it, and the
morning briefing run for real by Run now, through `si run`, to SI's chat, its buttons and a reply.

In a test run (`SI_SHOT`) SI schedules only through `SI_SYSTEMCTL` into `SI_UNIT_DIR`, keeps notifications in
`SI_NOTIFY_LOG` instead of showing them, and opens no browser; `take.sh` sets all three. `SI_RUN_SETTLE` and
`SI_RUN_WAIT` shorten how long `si run` waits for a briefing, and `SI_NOW` sets the time it thinks it is.
