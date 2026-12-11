# Desktop app hardening (Electron and local IPC)

A desktop app's renderer often shows text it did not write: web pages, documents, messages, command output. If the
renderer can reach privileged IPC (files, processes, terminals), anyone who gets script into it controls the user's
machine with the app's rights. Treat the renderer as hostile, and give it only what it needs.

## Defaults to keep

Electron's own defaults are the safe ones (Electron security checklist): Node.js integration is off by default since
Electron 5, context isolation is on since 12, and renderer sandboxing is on since 20. Never turn them off, and set
them explicitly anyway so a reviewer sees them:

```js
new BrowserWindow({ webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, preload } })
```

## Checklist (from Electron's 20 items)

- [ ] Load only your own content, over `https` or a custom protocol. Never load remote content into a window that has
      a preload with privileged APIs. Show outside content as text, or in a window with no preload and no IPC.
- [ ] No `nodeIntegration`, no `contextIsolation: false`, no `sandbox: false`, no `webSecurity: false`, no
      `allowRunningInsecureContent`, no `enableBlinkFeatures` or experimental features. Avoid `<webview>`; if you use
      it, no `allowpopups`, and check its options before it is created.
- [ ] The preload exposes narrow, named functions through `contextBridge` (`readTextFile(path)`), never `ipcRenderer`
      itself, never a generic "send any channel" or "run this command".
- [ ] Every `ipcMain.handle` checks its arguments (type, length, pattern, allowed values) and the sender
      (`event.senderFrame`: is this one of your own pages?). Pass argument arrays to `spawn` or `execFile`, never a shell string.
- [ ] Deny navigation and new windows by default: a `will-navigate` handler that allows only your own pages, and a
      `setWindowOpenHandler` that denies and opens checked `http(s)` links in the system browser.
- [ ] `shell.openExternal` gets only URLs you parsed and whose protocol is `http:` or `https:`. With untrusted input
      it can be abused to compromise the user's machine.
- [ ] Define a strict Content Security Policy: no `unsafe-eval`, inline scripts only by hash or nonce. For pages loaded
      from `file://`, where no HTTP header can carry it, a `<meta http-equiv="Content-Security-Policy">` tag does.
- [ ] Prefer a custom protocol (`protocol.handle`) to `file://`. If you stay on `file://`, allow navigation only to
      the app's own files: any other local HTML file opened in the window would run with the full preload.
- [ ] Handle permission requests: `session.setPermissionRequestHandler` that denies camera, microphone,
      notifications, geolocation and the rest unless the feature needs them.
- [ ] Keep Electron current. Chromium's security fixes reach you only through Electron releases.

## Fuses

Fuses are switches compiled into the Electron binary you ship, flipped at package time with `@electron/fuses`:
- Turn off `runAsNode` (the `ELECTRON_RUN_AS_NODE` environment variable), `nodeOptions` (`NODE_OPTIONS`) and
  `nodeCliInspect` (`--inspect`): each lets someone start your signed binary as a plain Node.js runtime or debugger.
- Turn on `embeddedAsarIntegrityValidation` and `onlyLoadAppFromAsar` where your platform supports them.
- Turn off `grantFileProtocolExtraPrivileges` once the app no longer relies on `file://`.
- An app that runs on a system-wide Electron, rather than a binary it ships, cannot flip fuses.

## Local sockets, servers and terminals

- A Unix control socket lives in a directory only the user can open (mode `0700`, such as `$XDG_RUNTIME_DIR`). Set the
  umask before `listen`, not a `chmod` after it, and fail rather than fall back to a shared temp directory.
- A local HTTP server on `127.0.0.1` can be reached by any web page the user visits, and DNS rebinding can make it look
  same-origin. Require a random per-launch token on every request and check the `Host` header.
- A feature that sends keystrokes to a terminal is a way to run commands. Send only at the user's request, show what
  was sent, and treat text read back from a terminal as untrusted, never as a command to run.
- Point tests at a temporary home folder (set `HOME` to a fresh `mktemp -d`) and temporary socket paths, so a test run
  never reads or changes the real user's settings and files, or talks to a copy of the app that is already running.

## Updates and signing

- Sign the app for each platform you ship to, and deliver updates over HTTPS from a feed you control, with the update
  verified before it is installed.
