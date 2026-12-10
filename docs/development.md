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
| `ui/vendor/` | GSAP, three.js, xterm.js and the Figtree and JetBrains Mono fonts, each with its license |
| `app/main.js` | The Electron main process: files, git, trash, tmux, transcripts, SI's control socket, the desktop window, Hyprland |
| `app/preload.js` | The `window.si` bridge between the page and the main process |
| `app/ptyhost.py` | The terminal helper (standard library only) |
| `app/sictl.py` | The `si status`, `si send` and other commands, and `si remember`, `recall` and `forget`, which work on SI's notes without the app (standard library only) |
| `app/ui/` | Made from `ui/` by `scripts/build.py`; not in the repository, don't edit it |
| `packaging/` | The launcher, desktop entry, icon and the Arch `PKGBUILD` |
| `scripts/build.py` | Copies `ui/` into `app/ui/` for the app |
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
profile, your compositor or your tmux. `tour.js` walks the screens; `finish.py` lays each frame over a generated
wallpaper with rounded corners and a soft shadow, and writes WebP files to `docs/`. Needs a Wayland session to draw
in, Pillow, and `img2webp` (libwebp) for the recordings.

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
