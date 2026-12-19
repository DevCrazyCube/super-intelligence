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
  the back button, pings and the links in them, reaching the computer again when the phone wakes, its own updates,
  and Android's picker for the paperclip in a session's box (`Picks.kt`: photos and files go to the computer, a HEIC
  or very large photo as a JPEG).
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

- **Pings**: when a session needs you and SI's window isn't in front (or it is, but the computer has been idle two
  minutes or is locked), SI posts "Something needs you in SI." to a random ntfy.sh topic, with a link that opens that
  session. Nothing about the session is sent. The app shows them itself; no other app is needed. See below.
- **Stay awake**: while an agent works and the computer is plugged in, SI holds a `systemd-inhibit` lock on sleep,
  idle and the lid switch, so the phone can still reach it. The lock ends with SI, however SI ends.

## Pings

The app learns the topic from the computer when it reaches it (`phone:topic`, and again the moment pings are turned on
or off there) and keeps it. While pings are on, a foreground service (`android/.../PingService.kt`) keeps a line open
to the topic, so pings come with the app closed and the phone asleep. It reads ntfy's JSON stream (`Pings.kt`): after
a drop it asks again with `?since=` the last ping, so none are lost, shows each ping once, waits a little longer each
time the line drops again soon (from a second to five minutes), and reaches the topic again at once when the network
changes. It starts when the app opens, after the phone restarts and after an update, and stops when pings are turned
off on the computer or the phone forgets it.

- A ping is a notification on the **Needs you** channel: SI, and the generic line (anything else someone might post to
  the topic shows as that line too, and opens no link). One a session; a tap opens that session.
- While it waits, Android shows **Ready for pings**, a silent notice on a channel of its own. Turn that channel off to
  hide it; pings still come.
- The service is of type `remoteMessaging`: it carries messages from your own computer to your phone, has no daily
  time limit (`dataSync` gets six hours a day from Android 15), needs no other permission first (`connectedDevice`
  does), and Android lets it start after a restart.
- On Android 13 and later SI asks to show notifications the first time pings are on, with the app open. If that's
  refused, the phone's Settings say so, and Allow asks again or opens Android's settings for SI.
- Some phones stop apps in the background to save battery. If pings stop coming, set SI's battery use to Unrestricted
  in Android's settings for SI.

Another device without the app (an iPhone, say) can still get them in the ntfy app, from the topic Settings shows on
the computer.

To check it on a phone: turn pings on in Settings → Phone on the computer, open SI on the phone and allow notifications,
close the app, and tap Test on the computer. A ping should come within seconds, and tapping it should open SI. Then
lock the phone for a few minutes, make a session ask something, and leave the computer's window: its ping should open
that session. After restarting the phone, Test should still come without opening SI first.

## Updates

The app updates itself from the same GitHub releases as SI on the computer. When it opens or comes back to the front,
once six hours have gone by since it last asked, it asks GitHub's API for the latest release (`Updater.kt`, from
`lib/core/shell.dart`), and takes the newest `si-phone-A.B.C-arm64.apk` in it if it's newer than its own version
(`Update.kt`, plain Kotlin, checked on a JVM by `scripts/shots/phone_update_unit.sh`). Never an older one, a draft or a
pre-release. Settings, under This phone, then show it with **Update** and **What's new** (the release's page, in the
browser), and the sidebar's version line says so.

Update downloads the APK into the app's cache, over https from GitHub only (a redirect anywhere else stops it), checks
it is the size and has the sha256 GitHub's API gives for it, and hands it to Android's `PackageInstaller` in a session.
Android shows its own dialog to confirm; the first time it asks to allow installs from SI (`REQUEST_INSTALL_PACKAGES`).
Android checks the APK is signed with the same key as the app, and replaces it in place: the pairing and the phone's
key stay. Android won't show its dialog to an app in the background, so if you leave SI while it downloads, the row
says Android asks you to confirm it and has **Confirm**, which brings the dialog back. Releases aren't signed, so this
trusts GitHub's checksum over TLS.

To check it on a phone: install the previous release's APK and pair it, then open SI. Settings → This phone should
say the newer app is out within seconds (or after Check now). Tap Update: it downloads, Android asks to allow installs
from SI the first time (allow it, then go back), then asks to confirm the update. After it installs, open SI again: it
should be the new version (Settings shows it) and still reach the computer without pairing again. Cancel Android's
dialog once to see Settings say so, with Try again, and switch to another app during a download once to see Confirm.

## Building

```sh
python3 scripts/build.py phone            # the page, into phone/assets/ui
cd phone && flutter build apk --release --target-platform android-arm64
```

The release key lives outside the repository: `key.properties` (storeFile, storePassword, keyAlias, keyPassword) in
`~/.agents/si/phone`, or wherever `SI_SIGNING` points. Without it a release build is signed with the debug key.

## Testing

- `flutter test`: pairing, the phone's key, the local server, the page's line, and what the app does with the
  computer's answer about pings and with Android's about its own update, in plain Dart.
- `sh scripts/shots/pings_unit.sh`: the reader for ntfy's stream (`Pings.kt`) on a plain JVM, against a stand-in.
- `sh scripts/shots/phone_update_unit.sh`: the app's updates (`Update.kt`) on a plain JVM, against a stand-in for
  GitHub: which APK counts as newer, how often it asks, and the download refused for the wrong checksum or size or a
  redirect elsewhere.
- `sh scripts/shots/phone.sh`: the whole thing without a phone. The example world and stand-in agents, SI offscreen,
  an SSH server of the test's own on a free port of 127.0.0.1, `scripts/shots/relay.js` standing in for this app's
  shell, and the phone's page in headless Chrome at 390×844 (`phone-tour.js`), which pairs, opens the drawer, answers
  a question from its card, types in a terminal with the key row, starts a session, and opens SI again after it quits.
  On the way it checks pings: the topic the phone learns, pings turned off and on at once, Allow in the phone's
  Settings (relay.js stands in for Android), and Test on the computer reaching a stand-in for ntfy.sh; and the app's
  own update in Settings (relay.js says a newer app is out), up to Android's dialog to confirm. With `FLUTTER` set it
  also runs `test/live_test.dart`, this app's own code against the same SI over SSH.
