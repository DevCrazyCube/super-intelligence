# Contributing to SI

Thanks for wanting to help. SI is young and has only been run on Arch with Hyprland, so the most useful things
right now are:

- **Running it somewhere else** and saying what breaks: open a bug report with your distribution, desktop, Electron
  version and what you saw. A fix is even better.
- **The issues labelled [good first issue](https://github.com/DevCrazyCube/super-intelligence/labels/good%20first%20issue)
  and [help wanted](https://github.com/DevCrazyCube/super-intelligence/labels/help%20wanted).** Say in the issue that
  you're on it, so two people don't do the same work.

Questions go to [Discussions](https://github.com/DevCrazyCube/super-intelligence/discussions), and security problems
privately, as [SECURITY.md](SECURITY.md) says. Everyone follows the [Code of Conduct](CODE_OF_CONDUCT.md).

## Getting started

```sh
git clone https://github.com/DevCrazyCube/super-intelligence
cd super-intelligence
python3 scripts/build.py app
electron42 app        # or the command your Electron 42 installs as
```

There is nothing to install from npm. The interface is plain HTML, CSS and JavaScript in `ui/`, and the Electron
main process is `app/main.js`; the phone app is Flutter, in `phone/`. [docs/development.md](docs/development.md) has
the layout of the code, how to run SI offscreen for tests, and the checks.

## Pull requests

- One change per pull request. The template asks what changed, what you tested on, and which checks you ran.
- For a change you can see, add a screenshot of before and after.
- No npm dependencies and no build step. A library goes in `ui/vendor/` with its license next to it.
- Test with a home folder of its own (see *Testing offscreen* in the development guide), so a test never touches
  your real SI profile, and use the stand-ins in `scripts/shots/` (`agent.py` for the agents, `clis.py` for their
  command lines, systemctl and notify-send) rather than real ones.
- Keep your own data out: no real project names, paths or conversations in code, tests or pictures.

By contributing, you agree that your work is released under the [MIT license](LICENSE).
