# SI on your phone

The Android app for SI. It shows SI exactly as on the computer: the same page (`ui/`), in a WebView, with the sidebar
as a drawer and a row of terminal keys (Esc, Tab, Ctrl, Alt, the arrows). Everything it shows and does happens on
the computer, through SSH over Tailscale.

## How it works

```
phone                                              computer
SI's page (WebView) ── /rpc ── this app ── SSH ── si rpc ── SI's control socket ── SI (app/remote.js)
```

- **The page** is `ui/`, built for the phone by `python3 scripts/build.py phone` into `assets/ui`. `page/bridge.js`
  runs first: it runs the desktop window's own `app/preload.js` against the app's line instead of Electron's, so
  `window.si` is the same API, call for call. Until SI answers it shows where things stand (pairing, reaching the
  computer, SI not open), in SI's own look.
- **The app** (`lib/`) serves that page on `127.0.0.1` with a one-time token, and passes the page's `/rpc` lines to
  `si rpc` on the computer over SSH (dartssh2). One SSH connection, pinned to the computer's host key; each page load
  gets its own `si rpc`. It also does what a page can't: the camera for pairing, the key in the Android keystore,
  the back button, links from pings, and reaching the computer again when the phone wakes.
- **On the computer**, `si rpc` joins the running app on its control socket. `app/remote.js` serves the phone's calls
  with the same handlers the window uses, and sends it the same events. Calls that only make sense at the computer
  (a desktop file opener, the folder picker, SI on the desktop, pairing) are refused.

## Pairing

On the computer: SI → Settings → Phone → Pair. SI shows a code holding the computer's Tailscale name, the SSH user,
the SSH host key's fingerprint, and a one-time secret. For five minutes SI listens on the computer's Tailscale address
only. The phone scans it, makes a new ed25519 key, and sends the public half with the secret. SI adds it to
`~/.ssh/authorized_keys` as

```
restrict,command="python3 -I /usr/lib/si/sictl.py ssh" ssh-ed25519 AAAA… si-phone:<id>:<added>:<phone>
```

so the key runs SI's own commands (`si rpc`, `si launch`) and nothing else: no shell, no port forwarding. Settings →
Phone lists paired phones and removes them.

The computer needs an SSH server (`sudo systemctl enable --now sshd`) and Tailscale on both ends.

## Pings and staying awake

Both are off until turned on in Settings → Phone on the computer.

- **Pings**: when a session needs you and SI's window isn't in front, SI posts "Something needs you in SI" to a random
  ntfy.sh topic, with a link that opens that session in the app. Nothing about the session is sent. Subscribe in the
  ntfy app (SI on the phone has a Subscribe button in its Settings).
- **Stay awake**: while an agent works and the computer is plugged in, SI holds a `systemd-inhibit` lock on sleep,
  idle and the lid switch, so the phone can still reach it. The lock ends with SI, however SI ends.

## Building

```sh
python3 scripts/build.py phone            # the page, into phone/assets/ui
cd phone && flutter build apk --release --target-platform android-arm64
```

The release key lives outside the repository: `key.properties` (storeFile, storePassword, keyAlias, keyPassword) in
`~/.agents/si/phone`, or wherever `SI_SIGNING` points. Without it a release build is signed with the debug key.

## Testing

- `flutter test`: pairing, the phone's key, the local server and the page's line, in plain Dart.
- `sh scripts/shots/phone.sh`: the whole thing without a phone. The example world and stand-in agents, SI offscreen,
  an SSH server of the test's own on a free port of 127.0.0.1, `scripts/shots/relay.js` standing in for this app's
  shell, and the phone's page in headless Chrome at 390×844 (`phone-tour.js`), which pairs, opens the drawer, answers
  a question from its card, types in a terminal with the key row, starts a session, and opens SI again after it quits.
  With `FLUTTER` set it also runs `test/live_test.dart`, this app's own code against the same SI over SSH.
