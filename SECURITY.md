# Security

SI runs your coding agents and can type into their terminals, so a hole in it can be serious. If you find one,
please report it privately, not in an issue.

## Reporting

Use **Report a vulnerability** on the repository's Security tab:
[report one here](https://github.com/DevCrazyCube/super-intelligence/security/advisories/new). Say what you found, how
to reproduce it, and what someone could do with it. It's answered as soon as possible and fixed as fast as its
severity calls for, and you're credited in the release notes if you'd like to be.

Only the latest release gets fixes.

## The sensitive parts

- **Pairing a phone.** For five minutes SI listens on the computer's Tailscale address for a phone holding the
  one-time secret from the code it shows, then adds the phone's key to `~/.ssh/authorized_keys`, restricted to SI's
  own commands (`app/phones.js`, `ssh_entry` in `app/sictl.py`). Anything that lets another device pair, or lets a
  paired key do more than that, is in scope.
- **`si rpc`.** A paired phone reaches SI's handlers through `si rpc` and the control socket (`app/remote.js`), and
  can do what the window can, except the calls kept for the computer. A way around that list, or into SI without a
  paired key, is in scope.
- **The control socket.** Only your user can open it. Anything that lets another user, or a web page, reach it is in
  scope.
- **API keys.** Keys you add under Agents → AI are kept by the main process in `~/.config/SI/ai-keys.json` (mode
  0600, and encrypted with Electron's `safeStorage` when it has a real keyring), and reach an agent only through a
  file in `$XDG_RUNTIME_DIR` that `app/airun.py` reads and deletes as it starts the agent (`app/ais.js`). A way for a
  key to reach the page beyond its last four characters, a command line, tmux's environment, a log, a transcript,
  `~/.agents` or a phone, or for another user to read it, is in scope.
- **What reaches the agents.** SI types into agents' terminals, and the morning briefing runs Claude Code with a
  read-only list of tools. Text that gets SI to send something you didn't ask for, or the briefing to do more than
  read, is in scope.

The agents themselves (Claude Code, Codex, Gemini CLI), MCP servers you add as connectors, Tailscale and ntfy.sh have
their own security policies; report problems in them there.
