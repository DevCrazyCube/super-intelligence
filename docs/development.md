# Working on SI

## Layout

| Path | What it is |
| --- | --- |
| `ui/` | The interface: plain HTML, CSS and JavaScript, no framework and no bundler |
| `ui/app.js` | Routing, the SI tab, sessions, chat, dialogs, the Settings page |
| `ui/fm.js` | The file manager |
| `ui/mascot.js` | SI, the mascot, drawn with three.js; `ui/buddy.html` is the page for its desktop window, `ui/spot.html` its launcher card |
| `ui/paint.js` | The marbled paint in SI's box and a session's reply box: a small WebGL2 fluid simulation |
| `ui/motion.js` | GSAP motion helpers |
| `ui/auto.js`, `ui/auto.css` | Connectors, sessions on a schedule and the morning briefing in SI's chat; `app.js` calls in at a few marked places |
| `ui/ai.js` | AIs: the AI section in Agents, Add AI, and the AI field in New session, with the providers' logos; `app.js` calls in at a few marked places |
| `ui/setup.js` | SI's first look: its question as the first message in SI's chat, the Memory page's Look around, and what the look did |
| `ui/web.js` | The Browser tab's bar and states, the View rows in the chat, and when a page is shown |
| `ui/vendor/` | GSAP, three.js, xterm.js and the Figtree and JetBrains Mono fonts, each with its license |
| `app/main.js` | The Electron main process: files, git, trash, tmux, transcripts, SI's control socket, the desktop window, Hyprland |
| `app/preload.js` | The `window.si` bridge between the page and the main process |
| `app/connectors.js` | The connector list in `~/.agents/connectors.json`, written into each agent's settings with its own `mcp` command |
| `app/automations.js` | Sessions on a schedule in `~/.agents/si/automations`, and their systemd user timers |
| `app/autohost.js` | Builds both with the real system plugged in, and answers the page for them |
| `app/setup.js` | The first look: the list of what's on the computer (`~/.agents/si/setup/inventory.json`, made without AI), the places SI never lists or reads (also its agent's Read deny rules), and installing the starter pack without replacing anything |
| `starter/` | The starter pack: an `AGENTS.md` of working rules for every agent and general skills; see `starter/README.md`. The app gets it as `app/starter/` |
| `app/sirun.py` | `si run <name>`: one run of a session on a schedule, with SI open or closed (standard library only) |
| `app/ais.js` | AIs: the providers and the servers on this computer, as data; where SI keeps your AIs and their keys; how a session starts on one |
| `app/aihost.js` | Builds it with Electron's `safeStorage` and the network plugged in, and answers the page for it |
| `app/airun.py` | Starts an agent on an AI: reads the hand-over file SI wrote, deletes it, and starts the agent with what was in it (standard library only) |
| `app/ptyhost.py` | The terminal helper (standard library only) |
| `app/sictl.py` | The `si status`, `si send` and other commands, and `si remember`, `recall` and `forget`, which work on SI's notes without the app (standard library only); `si rpc`, `si launch` and `si ssh` for the phone |
| `app/browser.js` | The Browser tab's pages: one view per session, placed over the tab, and what they may do (see below) |
| `app/pages.js` | Finds the pages an agent opens in its transcript and on its screen (no Electron, so it's tested in plain Node) |
| `app/remote.js` | The phone's way in: `si rpc` joins the app on its control socket and makes the window's calls, served by the same handlers |
| `app/phones.js` | Pairing a phone, pings to it through ntfy.sh, and keeping the computer awake while agents work |
| `phone/` | The Android app (Flutter): SI's own page in a WebView, reaching the computer over SSH, and pings, which it shows itself; see `phone/README.md` |
| `app/ui/`, `app/starter/` | Made from `ui/` and `starter/` by `scripts/build.py`; not in the repository, don't edit them |
| `packaging/` | The launcher, desktop entry, icon and the Arch `PKGBUILD` |
| `scripts/build.py` | Copies `ui/` into `app/ui/` and `starter/` into `app/starter/` for the app, and `ui/` into `phone/assets/ui/` for the phone (`build.py phone`) |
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
and runs the morning briefing once through the stand-ins (`clis.py`) for the pictures of those, and last adds an API
key and Ollama through the stand-in provider and server (`aistub.py`) for the pictures of Agents and Add AI.
`finish.py` lays each frame over a generated wallpaper with rounded corners and a soft shadow, and writes WebP files
to `docs/`. Needs a Wayland session to draw in, Pillow, and `img2webp` (libwebp) for the recordings.

The phone's picture is four screens from `phone.sh` (see [phone/README.md](../phone/README.md#testing)), side by side
in the same frame:

```sh
python3 scripts/shots/phones.py docs/phone-dark.webp home.png drawer.png chat.png terminal.png
```

The stand-ins never call a real agent. The permission question in the collision session is drawn by `agent.py`;
answering yes makes it add two turns to that conversation, the way Claude Code would.

## AIs and their keys

An AI is a way for an agent to reach a model: the agent's own sign-in, an API key, or a server on this computer. It
always runs in Claude Code, Codex or Gemini CLI. `PROVIDERS` in `app/ais.js` has a row per provider, each with the
page of the provider's or the agent's docs it was checked against, and the date: where to get a key, the one request
that checks a key, and how each agent that can reach it is started. A provider that isn't on that list can still be
added by its address, as Anthropic-compatible (Claude Code) or OpenAI-compatible (Codex).

- **Where keys are.** Only the main process holds them, in `ais.json` and `ai-keys.json` in Electron's userData folder
  (`~/.config/SI`, not `~/.agents`, which every agent reads), mode 0600 in a 0700 folder. When `safeStorage` has a real
  keyring (`gnome_libsecret`, `kwallet`) each key is encrypted with it; when it falls back to `basic_text` the key is
  kept as it is, and Add AI says so. The page sends a key once, on Add or Change key, and from then on only ever gets
  its last four characters.
- **How a session gets one.** Never on a command line (anyone on the computer can read those) and never in tmux's
  environment. The main process writes what the agent needs to a 0600 file in a 0700 folder under `$XDG_RUNTIME_DIR`
  and starts `python3 -I app/airun.py <file> -- <agent> …` in tmux. The wrapper checks the file is yours and closed to
  others, deletes it, and starts the agent with it. A file nobody picked up goes after a minute, and when SI quits.
- **In the agent.** Claude Code gets the key as `ANTHROPIC_AUTH_TOKEN`, with `CLAUDE_CODE_SUBPROCESS_ENV_SCRUB=1` so
  the commands it runs don't get it. Codex gets a provider of its own on the command line (`-c model_providers.…`)
  that names the variable `SI_AI_KEY`, and a filter that keeps it out of the commands it runs. Gemini CLI gets
  `GEMINI_API_KEY` and a home of its own in SI's folder (`GEMINI_CLI_HOME`), whose settings pick the key over your
  Google sign-in and hide the key from its tools.
- **What goes out.** Adding a key or changing it makes one request to the provider's own list of models (or key info)
  with it. Servers on this computer are looked for only when you open *On this computer*, only at `127.0.0.1`,
  `localhost` and `[::1]`, and only with GET requests that list models; SI never loads or runs a model.
- **The phone** lists AIs and starts sessions on them; adding, changing and removing them is kept for the computer.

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

```sh
node scripts/shots/ai_unit.mjs                       # ais.js, airun.py and the phone's refusals, no Electron
SI_SHOTS_OUT=/tmp/si-checks sh scripts/shots/ai.sh   # AIs from end to end
SI_SHOTS_KEYRING=1 SI_SHOTS_OUT=/tmp/si-checks sh scripts/shots/ai.sh   # the same, with a keyring
node scripts/shots/setup_unit.mjs                 # app/setup.js, no Electron
SI_WORLD=fresh SI_SHOTS_OUT=/tmp/si-checks sh scripts/shots/take.sh scripts/shots/firstlook.js scripts/shots/firstlook2.js
SI_WORLD=fresh SI_SIGNED_OUT=1 SI_SHOTS_OUT=/tmp/si-checks sh scripts/shots/take.sh scripts/shots/firstlook-out.js
SI_SHOTS_OUT=/tmp/si-checks sh scripts/shots/take.sh scripts/shots/firstlook-had.js
```

AIs reach providers and model servers and hand keys to agents, so their checks use only stand-ins and made-up keys
(`sk-test-si-…`). `ai_unit.mjs` turns every row of the provider table into a launch plan and checks the variables and
arguments each agent gets, then the key store, the hand-over through `airun.py` and the network's answers, with a
function for the network. `ai.sh` runs `take.sh` with `ai.js` and `ai_after.js`: it adds AIs through Add AI, starts
sessions on them from New session, quits, starts again and picks the sessions up, one of them after its AI was
removed. Meanwhile `ai_check.py` looks from outside: what each stand-in agent got (`clis.py` writes the names of the
variables, and of a key only whether it was the test key), that the key is in no command line, not in tmux's
environment and not on disk outside `ai-keys.json`, and that `si rpc` is refused adding, changing and removing.
Electron has no keyring in `take.sh`'s empty environment, so it keeps keys as plain text (0600), as on a desktop
without one. `SI_SHOTS_KEYRING=1` gives it a gnome-keyring of its own on a D-Bus of its own, with the keyring's files
and sockets in the test's folder; then the keys must be encrypted, and nowhere on disk as they are.

A test run reaches no provider or model server unless `SI_AI_STUB` points it at the stand-in (`aistub.py`, which
`take.sh` starts), and `SI_AI_RUN` moves the hand-over folder into the test's own folder.

The first look reads the home folder, so its checks never see a real one. `setup_unit.mjs` builds a throwaway home
with projects, notes, a vault, a network mount, a link out of the home folder, a repository whose config names a
program for git to run, and the places SI must never read (SSH keys, an `.env`, a browser profile, mail, the agents'
sign-ins, a password file), each holding the same made-up secret; it checks the caps, what's skipped, that the secret
is nowhere in the list or the prompt, the deny rules, and installing the starter pack twice, beside a skill and an
`AGENTS.md` of your own. `SI_WORLD=fresh` makes `take.sh`'s world the computer before SI (`world.py fresh`): no notes,
sessions or SI conversation, with notes, a vault and the same never-read files. `firstlook.js` checks SI's question and
Not now; `firstlook2.js`, after a restart, that it isn't asked again, then Look around from the Memory page, through to
the stand-in agent (`agent.py` takes the look the way SI's agent would, reading only what the list names and keeping
notes with the real `si remember`), and that the secret is in none of what SI or the agent wrote. `firstlook-out.js`
is the same with Claude Code signed out (`clis.py` answers `claude auth status`); `firstlook-had.js` checks that
someone who already has notes isn't asked. In a test run, `SI_OS_RELEASE` gives the list a made-up `/etc/os-release` and `SI_TOOLS_PATH` the only folders it looks
for tools in, so it describes the made-up computer, not yours.

In a test run (`SI_SHOT`) SI schedules only through `SI_SYSTEMCTL` into `SI_UNIT_DIR`, keeps notifications in
`SI_NOTIFY_LOG` instead of showing them, and opens no browser; `take.sh` sets all three. `SI_RUN_SETTLE` and
`SI_RUN_WAIT` shorten how long `si run` waits for a briefing, and `SI_NOW` sets the time it thinks it is.

```sh
node scripts/shots/phones_unit.mjs                # pings on the computer: app/phones.js, no Electron
sh scripts/shots/pings_unit.sh                    # pings on the phone: Pings.kt on a plain JVM
SI_SHOTS_OUT=/tmp/si-checks sh scripts/shots/phone.sh   # with FLUTTER set, the phone app's own code too
```

Pings go through ntfy.sh, so their checks never reach it. `phones_unit.mjs` points `app/phones.js` at a stand-in on
127.0.0.1 (`SI_NTFY`) and checks when a ping goes (pings on; the window not in front, or the computer idle two minutes
or locked; once a minute a session), what it sends (the generic line, `si://session/<id>`), Test, the errors, and that
phones hear pings turned on and off. `pings_unit.sh` compiles the phone app's reader for ntfy's JSON stream
(`phone/android/.../Pings.kt`, plain Kotlin with no Android in it) together with `pings_check.kt`, using the Kotlin
compiler Gradle fetched for the phone's build, so it needs no download; it checks the JSON, which lines become pings,
and the stream against a stand-in in the same JVM: keepalives, a dropped line and `?since=` after it, pings repeated,
waits that grow and start over, a network change, and no network. `phone.sh` (see
[phone/README.md](../phone/README.md#testing)) checks the rest without a phone: the app learning the topic from SI over
SSH, hearing pings turned off and on at once, Allow in the phone's Settings, and Test on the computer reaching the
stand-in. What only a phone can show (the foreground service, the notification, a tap on it, after a restart) has
its steps in [phone/README.md](../phone/README.md#pings).

```sh
node scripts/shots/pages_unit.mjs                 # pages.js, no Electron
SI_SHOTS_OUT=/tmp/si-checks sh scripts/shots/take.sh scripts/shots/browser.js
```

`pages_unit.mjs` feeds `pages.js` made-up transcript lines in Claude Code's and Codex's shapes. `browser.js` drives the
Browser tab on the example world: the stand-in agent in *Add a dark mode to Settings* acts out a Claude Doc, an HTML
artifact, a dev server and an HTML file when SI types `::page <step>` into it (`agent.py`), and serves the pages on
127.0.0.1, where its transcript's results point. The pages report back what they could reach. In a test run each page
draws offscreen in a window of its own, and `main.js` lays its frames over the window's for the pictures.

## The Browser tab's security

A page in the Browser tab is someone else's code, in a window that can type into every agent's terminal, so it gets
nothing of SI's (`app/browser.js`):

- Each session's page is a `WebContentsView` (not a `<webview>`, which SI refuses everywhere) in the
  `persist:si-browser` partition: its cookies, storage and sign-ins are its own, apart from SI's page.
- `sandbox`, `contextIsolation`, no `nodeIntegration` (in frames and workers too), no preload, no `webviewTag`, no
  devtools, `webSecurity` on, no insecure content. `window.si` and SI's IPC don't exist in the page, and the `web:*`
  calls answer only SI's own window (never a page or a phone).
- It loads `http` and `https`, and `file://` only for `.html` files inside the session's folder (real paths, so a
  symlink out doesn't count). What a local page loads is held to the same folder by a request filter. Everything else
  (`javascript:`, `data:`, `chrome:`, other folders) is refused; `mailto:` goes to the mail app.
- `will-navigate`, `will-redirect` and `will-frame-navigate` check every navigation; a link that opens a window opens
  in the same view, and the page can never open a window of its own.
- Every permission request and check is refused (camera, microphone, notifications, location, clipboard, MIDI, USB,
  HID, serial), and so is every download.
- The window's shortcuts don't reach SI from the page: reload and history act on the page, the devtools keys on
  nothing. The user agent leaves out SI and Electron.
- The page is hidden whenever something of SI's would be over it (a dialog, a menu, the drawer, a drag), so it never
  covers SI's controls.
- Google refuses to sign anyone in inside an app's browser, and SI doesn't try to pass for a browser it isn't: on
  `accounts.google.com` the tab says so, suggests the site's email sign-in (on Claude, the emailed link opened on a phone
  gives a code to type in SI), and opens the site that sent you there in your own browser. In test runs a stand-in
  answers for Google's sign-in, so the checks never reach Google.

SI's own window, in turn, only ever shows SI's page: a link to anything else opens in your browser.

