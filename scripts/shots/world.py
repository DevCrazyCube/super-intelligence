#!/usr/bin/env python3
"""Builds the made-up world the README's pictures are taken in: a home folder with four example projects (real git
repositories with history and uncommitted work), past Claude Code and Codex conversations in their own transcript
formats, skills, pictures and documents, and SI's list of sessions. Nothing in it is anyone's real work.

    python3 scripts/shots/world.py <dir>          # writes <dir>/home, <dir>/bin and <dir>/sessions.sh
    python3 scripts/shots/world.py <dir> fresh    # the same computer before SI: no notes, sessions or SI conversation,
                                                  # with notes of its own and things SI must never read (fresh_home)
"""
import json, os, random, shutil, subprocess, sys, time, uuid
from pathlib import Path

OUT = Path(sys.argv[1]).resolve()
H = OUT / 'home'
NOW = time.time()
WHO = {'GIT_AUTHOR_NAME': 'Sam Rivera', 'GIT_AUTHOR_EMAIL': 'sam@example.com', 'GIT_COMMITTER_NAME': 'Sam Rivera', 'GIT_COMMITTER_EMAIL': 'sam@example.com'}


def put(path, text, mtime=None):
    p = H / path
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(text.lstrip('\n'))
    if mtime: os.utime(p, (mtime, mtime))
    return p


def git(repo, *args, when=None):
    env = {**os.environ, **WHO, 'HOME': str(H), 'GIT_CONFIG_GLOBAL': '/dev/null', 'GIT_CONFIG_NOSYSTEM': '1'}
    if when:
        d = time.strftime('%Y-%m-%dT%H:%M:%S', time.localtime(when))
        env.update(GIT_AUTHOR_DATE=d, GIT_COMMITTER_DATE=d)
    subprocess.run(['git', '-C', str(H / repo), *args], env=env, check=True, capture_output=True)


def commit(repo, files, msg, days):
    for f, t in files.items(): put(f'{repo}/{f}', t)
    git(repo, 'add', '-A')
    git(repo, 'commit', '-q', '-m', msg, when=NOW - days * 86400)


def ago(days=0, hours=0, minutes=0): return NOW - days * 86400 - hours * 3600 - minutes * 60


# ---------------------------------------------------------------- the projects

def orbit():
    git_init('orbit')
    commit('orbit', {
        'README.md': """
# Orbit

A small habit tracker. Pick a few habits, tick them off each day, and watch the streaks grow.

```sh
npm install
npm run dev
```
""",
        'AGENTS.md': """
# Orbit

- TypeScript, React 19 and Vite. Keep components small; state lives in `src/lib/store.ts`.
- Run `npm test -- --run` and `npm run typecheck` before saying something works.
- Colours come from the variables in `src/styles/theme.css`; don't hard-code them in components.
""",
        'package.json': """
{
  "name": "orbit",
  "private": true,
  "version": "0.4.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc -b && vite build",
    "test": "vitest",
    "typecheck": "tsc --noEmit"
  },
  "dependencies": { "react": "^19.0.0", "react-dom": "^19.0.0" },
  "devDependencies": { "typescript": "^5.7.0", "vite": "^6.0.0", "vitest": "^3.0.0", "@vitejs/plugin-react": "^4.3.0" }
}
""",
        'index.html': """
<!doctype html>
<html lang="en">
  <head><meta charset="utf-8"><title>Orbit</title></head>
  <body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body>
</html>
""",
        'tsconfig.json': '{\n  "compilerOptions": { "target": "ES2022", "module": "ESNext", "jsx": "react-jsx", "strict": true, "moduleResolution": "bundler" },\n  "include": ["src"]\n}\n',
        'vite.config.ts': "import { defineConfig } from 'vite';\nimport react from '@vitejs/plugin-react';\n\nexport default defineConfig({ plugins: [react()] });\n",
        'src/main.tsx': "import { createRoot } from 'react-dom/client';\nimport { App } from './App';\nimport './styles/theme.css';\n\ncreateRoot(document.getElementById('root')!).render(<App />);\n",
        'src/lib/types.ts': "export interface Habit {\n  id: string;\n  name: string;\n  colour: string;\n  done: string[]; // ISO dates\n}\n",
        'src/App.tsx': """
import { useStore } from './lib/useStore';
import { HabitCard } from './components/HabitCard';

export function App() {
  const [habits] = useStore((s) => s.habits);
  return (
    <main className="app">
      <h1>Today</h1>
      {habits.map((h) => <HabitCard key={h.id} habit={h} />)}
    </main>
  );
}
""",
        'src/styles/theme.css': """
:root {
  --bg: #fbfaf7;
  --surface: #ffffff;
  --ink: #1d1b22;
  --ink-soft: #5d5866;
  --line: #e6e2ea;
  --accent: #5b5bd6;
  --radius: 14px;
  font-family: 'Inter', system-ui, sans-serif;
  color: var(--ink);
  background: var(--bg);
}

.app { max-width: 560px; margin: 0 auto; padding: 32px 20px; }
.row { display: flex; align-items: center; justify-content: space-between; padding: 14px 0; border-bottom: 1px solid var(--line); }
""",
    }, 'Start Orbit: habits, a day view and a theme', 19)
    commit('orbit', {
        'src/lib/store.ts': STORE_BEFORE,
        'src/lib/useStore.ts': """
import { useSyncExternalStore } from 'react';
import { load, save, type State } from './store';

let state = load();
const listeners = new Set<() => void>();

export function useStore<T>(pick: (s: State) => T): [T, (patch: Partial<State['settings']>) => void] {
  const value = useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), () => pick(state));
  const update = (patch: Partial<State['settings']>) => {
    state = { ...state, settings: { ...state.settings, ...patch } };
    save(state);
    listeners.forEach((l) => l());
  };
  return [value, update];
}
""",
    }, 'Keep habits and settings in localStorage', 15)
    commit('orbit', {
        'src/components/HabitCard.tsx': """
import type { Habit } from '../lib/types';
import { Streak } from './Streak';
import { streak, today } from '../lib/dates';

export function HabitCard({ habit }: { habit: Habit }) {
  const doneToday = habit.done.includes(today());
  return (
    <article className="habit" style={{ '--habit': habit.colour } as React.CSSProperties}>
      <span className="name">{habit.name}</span>
      <Streak days={streak(habit.done)} />
      <button aria-pressed={doneToday}>{doneToday ? 'Done' : 'Mark done'}</button>
    </article>
  );
}
""",
        'src/components/Streak.tsx': "export function Streak({ days }: { days: number }) {\n  return days ? <span className=\"streak\">{days} day{days === 1 ? '' : 's'}</span> : null;\n}\n",
    }, 'Add the streak counter', 11)
    commit('orbit', {'src/components/SettingsPage.tsx': SETTINGS_BEFORE}, 'Settings page with reminders and week start', 6)
    commit('orbit', {
        'src/lib/dates.ts': """
/** Today's date as YYYY-MM-DD, in local time. */
export const today = (d = new Date()) => d.toLocaleDateString('sv-SE');

/** Days in a row up to today (or yesterday, if today isn't done yet). */
export function streak(done: string[], now = new Date()): number {
  const set = new Set(done);
  const day = new Date(now);
  if (!set.has(today(day))) day.setDate(day.getDate() - 1);
  let n = 0;
  while (set.has(today(day))) { n++; day.setDate(day.getDate() - 1); }
  return n;
}
""",
        'src/lib/dates.test.ts': """
import { describe, expect, it } from 'vitest';
import { streak, today } from './dates';

const at = (s: string) => new Date(`${s}T12:00:00`);

describe('streak', () => {
  it('is 0 with nothing done', () => expect(streak([], at('2026-03-10'))).toBe(0));
  it('counts days in a row up to today', () => expect(streak(['2026-03-08', '2026-03-09', '2026-03-10'], at('2026-03-10'))).toBe(3));
  it('still counts when today is not done yet', () => expect(streak(['2026-03-08', '2026-03-09'], at('2026-03-10'))).toBe(2));
  it('stops at a gap', () => expect(streak(['2026-03-06', '2026-03-09', '2026-03-10'], at('2026-03-10'))).toBe(2));
  it('crosses a month boundary', () => expect(streak(['2026-02-28', '2026-03-01'], at('2026-03-01'))).toBe(2));
  it('ignores daylight saving changes', () => expect(streak(['2026-03-28', '2026-03-29', '2026-03-30'], at('2026-03-30'))).toBe(3));
});

describe('today', () => {
  it('formats local dates', () => expect(today(at('2026-01-05'))).toBe('2026-01-05'));
});
""",
    }, 'Date helpers with tests', 0.3)
    # the work the "dark mode" session has done and not committed yet
    put('orbit/src/lib/theme.ts', """
export type Theme = 'system' | 'light' | 'dark';

const media = matchMedia('(prefers-color-scheme: dark)');

/** Puts the chosen theme on <html>; "system" follows the operating system. */
export function applyTheme(theme: Theme) {
  const dark = theme === 'dark' || (theme === 'system' && media.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
}

/** Applies "system" again whenever the OS switches. Returns a function that stops listening. */
export function followSystem(current: () => Theme) {
  const onChange = () => current() === 'system' && applyTheme('system');
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
}
""")
    put('orbit/src/lib/store.ts', STORE_BEFORE.replace("import type { Habit } from './types';", "import type { Habit } from './types';\nimport type { Theme } from './theme';")
        .replace("  weekStartsOn: 0 | 1;\n", "  weekStartsOn: 0 | 1;\n  theme: Theme;\n")
        .replace("settings: { reminders: true, weekStartsOn: 1 },", "settings: { reminders: true, weekStartsOn: 1, theme: 'system' },")
        .replace("    return raw ? { ...initial, ...JSON.parse(raw) } : initial;", "    if (!raw) return initial;\n    const saved = JSON.parse(raw);\n    // settings saved before a setting existed get its default\n    return { ...initial, ...saved, settings: { ...initial.settings, ...saved.settings } };"))
    css = (H / 'orbit/src/styles/theme.css').read_text()
    put('orbit/src/styles/theme.css', css.replace("  --radius: 14px;\n", "  --radius: 14px;\n  color-scheme: light;\n").replace(".app {", """:root[data-theme='dark'] {
  --bg: #121117;
  --surface: #1b1a22;
  --ink: #f1eff5;
  --ink-soft: #a7a2b3;
  --line: #2c2a35;
  --accent: #8b8bf0;
  color-scheme: dark;
}

.segmented { display: inline-flex; gap: 2px; padding: 2px; border-radius: 10px; background: var(--line); }
.segmented label { padding: 6px 12px; border-radius: 8px; cursor: pointer; }
.segmented label:has(input:checked) { background: var(--surface); box-shadow: 0 1px 2px rgb(0 0 0 / 0.12); }
.segmented input { position: absolute; opacity: 0; }

.app {""", 1))
    put('orbit/src/components/SettingsPage.tsx', SETTINGS_BEFORE
        .replace("import { useStore } from '../lib/useStore';", "import { useEffect } from 'react';\nimport { useStore } from '../lib/useStore';\nimport { applyTheme, followSystem, type Theme } from '../lib/theme';\n\nconst THEMES: Theme[] = ['system', 'light', 'dark'];")
        .replace("  const [settings, update] = useStore((s) => s.settings);\n", "  const [settings, update] = useStore((s) => s.settings);\n\n  useEffect(() => applyTheme(settings.theme), [settings.theme]);\n  useEffect(() => followSystem(() => settings.theme), [settings.theme]);\n")
        .replace("    </section>", """      <fieldset className="row">
        <legend>Appearance</legend>
        <div className="segmented" role="radiogroup" aria-label="Theme">
          {THEMES.map((t) => (
            <label key={t}>
              <input type="radio" name="theme" checked={settings.theme === t} onChange={() => update({ theme: t })} />
              {t[0].toUpperCase() + t.slice(1)}
            </label>
          ))}
        </div>
      </fieldset>
    </section>"""))


STORE_BEFORE = """
import type { Habit } from './types';

export interface Settings {
  reminders: boolean;
  weekStartsOn: 0 | 1;
}

export interface State {
  habits: Habit[];
  settings: Settings;
}

const KEY = 'orbit.v1';

const initial: State = {
  habits: [],
  settings: { reminders: true, weekStartsOn: 1 },
};

export function load(): State {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...initial, ...JSON.parse(raw) } : initial;
  } catch {
    return initial;
  }
}

export function save(state: State) {
  localStorage.setItem(KEY, JSON.stringify(state));
}
"""

SETTINGS_BEFORE = """
import { useStore } from '../lib/useStore';

export function SettingsPage() {
  const [settings, update] = useStore((s) => s.settings);

  return (
    <section className="settings">
      <h1>Settings</h1>
      <label className="row">
        <span>Daily reminder</span>
        <input type="checkbox" checked={settings.reminders} onChange={(e) => update({ reminders: e.target.checked })} />
      </label>
      <label className="row">
        <span>Week starts on</span>
        <select value={settings.weekStartsOn} onChange={(e) => update({ weekStartsOn: Number(e.target.value) as 0 | 1 })}>
          <option value={1}>Monday</option>
          <option value={0}>Sunday</option>
        </select>
      </label>
    </section>
  );
}
"""


def git_init(repo):
    (H / repo).mkdir(parents=True, exist_ok=True)
    git(repo, 'init', '-q', '-b', 'main')


def fieldnotes():
    git_init('fieldnotes')
    commit('fieldnotes', {
        'README.md': "# fieldnotes\n\nPlain-text notes from the command line, kept in a folder you own.\n\n```sh\nfieldnotes add \"Seed potatoes in bed 3\" --tag garden\nfieldnotes list --tag garden\n```\n",
        'CLAUDE.md': "Python 3.12, standard library only. Tests: `pytest -q`. Notes are TOML files in the vault folder; never rewrite a note the user didn't touch.\n",
        'pyproject.toml': '[project]\nname = "fieldnotes"\nversion = "0.6.0"\nrequires-python = ">=3.12"\n\n[project.scripts]\nfieldnotes = "fieldnotes.cli:main"\n',
        'fieldnotes/__init__.py': '"""Plain-text notes from the command line."""\n',
        'fieldnotes/store.py': """
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
import tomllib


@dataclass
class Note:
    title: str
    body: str
    tags: list[str] = field(default_factory=list)
    created: datetime = field(default_factory=datetime.now)
    updated: datetime = field(default_factory=datetime.now)


def load_all(vault: Path) -> list[Note]:
    notes = []
    for path in sorted(vault.glob('*.toml')):
        data = tomllib.loads(path.read_text())
        notes.append(Note(**data))
    return notes
""",
        'fieldnotes/cli.py': """
import argparse
from pathlib import Path

from .store import load_all


def main() -> None:
    parser = argparse.ArgumentParser(prog='fieldnotes')
    parser.add_argument('--vault', type=Path, default=Path.home() / 'notes')
    sub = parser.add_subparsers(dest='command', required=True)
    ls = sub.add_parser('list', help='list notes')
    ls.add_argument('--tag')
    args = parser.parse_args()

    if args.command == 'list':
        for note in load_all(args.vault):
            if not args.tag or args.tag in note.tags:
                print(f'{note.created:%Y-%m-%d}  {note.title}')
""",
        'tests/test_store.py': "from fieldnotes.store import Note\n\n\ndef test_note_defaults():\n    n = Note(title='a', body='b')\n    assert n.tags == []\n",
    }, 'fieldnotes: add and list notes', 30)
    put('fieldnotes/fieldnotes/export.py', """
\"\"\"Writes notes out to other formats, one file per note.\"\"\"
from pathlib import Path
import re

from .store import Note


def slug(title: str) -> str:
    return re.sub(r'[^a-z0-9]+', '-', title.lower()).strip('-') or 'note'


def to_markdown(note: Note) -> str:
    tags = ', '.join(note.tags)
    return (
        '---\\n'
        f'title: {note.title}\\n'
        f'tags: [{tags}]\\n'
        f'created: {note.created:%Y-%m-%d}\\n'
        f'updated: {note.updated:%Y-%m-%d}\\n'
        '---\\n\\n'
        f'{note.body}\\n'
    )


def export(notes: list[Note], out: Path) -> int:
    out.mkdir(parents=True, exist_ok=True)
    for note in notes:
        (out / f'{slug(note.title)}.md').write_text(to_markdown(note))
    return len(notes)
""")


def pixel_garden():
    git_init('pixel-garden')
    commit('pixel-garden', {
        'README.md': "# pixel-garden\n\nA tiny garden that grows while you watch. Plant seeds with the mouse; rain, sun and time do the rest.\n\n```sh\ncargo run --release\n```\n",
        'Cargo.toml': '[package]\nname = "pixel-garden"\nversion = "0.3.0"\nedition = "2024"\n\n[dependencies]\nmacroquad = "0.4"\n',
        'src/main.rs': "mod garden;\nmod physics;\n\nuse macroquad::prelude::*;\n\n#[macroquad::main(\"pixel-garden\")]\nasync fn main() {\n    let mut world = garden::World::new(320, 180);\n    loop {\n        physics::step(&mut world, get_frame_time());\n        world.draw();\n        next_frame().await;\n    }\n}\n",
        'src/garden.rs': "use macroquad::prelude::*;\n\npub struct Body {\n    pub position: Vec2,\n    pub velocity: Vec2,\n}\n\npub struct Ground {\n    tiles: Vec<bool>,\n    width: usize,\n}\n\nimpl Ground {\n    pub fn is_solid(&self, p: Vec2) -> bool {\n        let (x, y) = (p.x as usize, p.y as usize);\n        self.tiles.get(y * self.width + x).copied().unwrap_or(true)\n    }\n}\n\npub struct World {\n    pub bodies: Vec<Body>,\n    pub ground: Ground,\n}\n",
        'src/physics.rs': PHYSICS_BEFORE,
    }, 'Seeds fall and land on the ground', 9)
    put('pixel-garden/src/physics.rs', """
use crate::garden::World;

const GRAVITY: f32 = 240.0;

/// The longest step the physics takes at once. A longer frame is split into several steps,
/// so a fast seed can't pass through one-tile ground between two checks.
const MAX_STEP: f32 = 1.0 / 120.0;

pub fn step(world: &mut World, dt: f32) {
    let steps = (dt / MAX_STEP).ceil().max(1.0) as u32;
    let h = dt / steps as f32;
    let World { bodies, ground } = world;
    for _ in 0..steps {
        for body in bodies.iter_mut() {
            body.velocity.y += GRAVITY * h;
            let next = body.position + body.velocity * h;
            if ground.is_solid(next) {
                body.velocity.y = 0.0;
            } else {
                body.position = next;
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_seed_lands_on_thin_ground_at_10_fps() {
        let mut world = World::with_ground_row(320, 180, 120);
        world.drop_seed(40.0, 0.0);
        for _ in 0..30 {
            step(&mut world, 0.1);
        }
        assert!(world.bodies[0].position.y < 120.0);
    }
}
""")


PHYSICS_BEFORE = """
use crate::garden::World;

const GRAVITY: f32 = 240.0;

pub fn step(world: &mut World, dt: f32) {
    let World { bodies, ground } = world;
    for body in bodies.iter_mut() {
        body.velocity.y += GRAVITY * dt;
        let next = body.position + body.velocity * dt;
        if ground.is_solid(next) {
            body.velocity.y = 0.0;
        } else {
            body.position = next;
        }
    }
}
"""


def dotfiles():
    git_init('dotfiles')
    commit('dotfiles', {
        'README.md': "# dotfiles\n\nShell, terminal and Hyprland settings. `./install.sh` links them into place.\n",
        'install.sh': "#!/bin/sh\nset -eu\nfor f in zsh/.zshrc kitty/kitty.conf hypr/hyprland.conf; do\n  ln -sfv \"$PWD/$f\" \"$HOME/.config/${f#*/}\"\ndone\n",
        'zsh/.zshrc': "export EDITOR=nvim\nalias ll='ls -lh --group-directories-first'\nsetopt autocd share_history\n",
        'kitty/kitty.conf': "font_family JetBrains Mono\nfont_size 11.5\nbackground_opacity 0.9\n",
    }, 'Shell and terminal', 40)
    commit('dotfiles', {'hypr/hyprland.conf': "general {\n    gaps_in = 6\n    gaps_out = 12\n    border_size = 1\n}\n\ndecoration {\n    rounding = 14\n    blur {\n        enabled = true\n        size = 8\n        passes = 3\n    }\n}\n"}, 'Hyprland: rounded corners and blur', 12)
    commit('dotfiles', {'hypr/binds.conf': "bind = SUPER, Return, exec, kitty\nbind = SUPER, Space, exec, si\nbind = SUPER, Q, killactive\n"}, 'Bind Super+Space to SI', 2)


# ---------------------------------------------------------------- transcripts

def dash(p): return ''.join(c if c.isalnum() else '-' for c in str(p))


class Claude:
    """A Claude Code transcript: ~/.claude/projects/<folder>/<session id>.jsonl"""
    def __init__(self, title, cwd, start, branch='main'):
        self.sid = str(uuid.uuid5(uuid.NAMESPACE_URL, 'si-shots/' + title))
        self.cwd, self.t, self.branch, self.lines, self.n = str(H / cwd), start, branch, [], 0
        self.lines.append({'type': 'ai-title', 'aiTitle': title, 'sessionId': self.sid})

    def _row(self, kind, content, gap):
        self.t += gap
        self.n += 1
        return {'type': kind, 'uuid': f'{self.sid[:8]}-{self.n}', 'sessionId': self.sid, 'cwd': self.cwd, 'gitBranch': self.branch,
                'timestamp': time.strftime('%Y-%m-%dT%H:%M:%S.000Z', time.gmtime(self.t)), 'message': {'role': kind, 'content': content}}

    def user(self, text, gap=20): self.lines.append(self._row('user', text, gap)); return self

    def say(self, text, gap=8): self.lines.append(self._row('assistant', [{'type': 'text', 'text': text.strip()}], gap)); return self

    def tool(self, name, gap=4, result='ok', **inp):
        tid = f'toolu_{self.n:04d}'
        self.lines.append(self._row('assistant', [{'type': 'tool_use', 'id': tid, 'name': name, 'input': inp}], gap))
        self.lines.append(self._row('user', [{'type': 'tool_result', 'tool_use_id': tid, 'content': result}], 2))
        return self

    def write(self):
        f = H / '.claude/projects' / dash(self.cwd) / f'{self.sid}.jsonl'
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(''.join(json.dumps(x) + '\n' for x in self.lines))
        os.utime(f, (self.t, self.t))
        return self


class Codex:
    """A Codex transcript: ~/.codex/sessions/YYYY/MM/DD/rollout-<time>-<id>.jsonl"""
    def __init__(self, title, cwd, start):
        self.sid = str(uuid.uuid5(uuid.NAMESPACE_URL, 'si-shots/' + title))
        self.cwd, self.t, self.start, self.lines = str(H / cwd), start, start, []
        self.lines.append({'type': 'session_meta', 'payload': {'id': self.sid, 'cwd': self.cwd, 'originator': 'codex_cli_rs'}})

    def _item(self, payload, gap):
        self.t += gap
        self.lines.append({'timestamp': time.strftime('%Y-%m-%dT%H:%M:%S.000Z', time.gmtime(self.t)), 'type': 'response_item', 'payload': payload})
        return self

    def user(self, text, gap=10): return self._item({'type': 'message', 'role': 'user', 'content': [{'type': 'input_text', 'text': text}]}, gap)

    def say(self, text, gap=8): return self._item({'type': 'message', 'role': 'assistant', 'content': [{'type': 'output_text', 'text': text.strip()}]}, gap)

    def run(self, *cmd, gap=5): return self._item({'type': 'function_call', 'name': 'shell', 'arguments': json.dumps({'command': list(cmd)})}, gap)

    def edit(self, path, gap=6): return self._item({'type': 'function_call', 'name': 'apply_patch', 'arguments': json.dumps({'path': path})}, gap)

    def write(self):
        d = time.localtime(self.start)
        f = H / '.codex/sessions' / time.strftime('%Y/%m/%d', d) / f"rollout-{time.strftime('%Y-%m-%dT%H-%M-%S', d)}-{self.sid}.jsonl"
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(''.join(json.dumps(x) + '\n' for x in self.lines))
        os.utime(f, (self.t, self.t))
        return self


def conversations():
    c = {}
    c['dark'] = (Claude('Add a dark mode to Settings', 'orbit', ago(minutes=26))
        .user('Add a dark mode to the Settings page. It should follow the system by default and remember the choice.')
        .say("I'll look at how Settings and the colours are wired first.")
        .tool('Read', file_path=str(H / 'orbit/src/components/SettingsPage.tsx'))
        .tool('Read', file_path=str(H / 'orbit/src/styles/theme.css'))
        .tool('Grep', pattern='prefers-color-scheme')
        .say("""
The colours are already CSS variables in `theme.css`, so dark mode is a second set of values and a switch. My plan:

1. Add the dark palette under `:root[data-theme='dark']`.
2. Store the choice (`system`, `light` or `dark`) with the other settings.
3. Put a three-way control in Settings, and follow the OS while it's on System.""")
        .tool('Write', file_path=str(H / 'orbit/src/lib/theme.ts'))
        .tool('Edit', file_path=str(H / 'orbit/src/styles/theme.css'))
        .tool('Edit', file_path=str(H / 'orbit/src/lib/store.ts'))
        .tool('Edit', file_path=str(H / 'orbit/src/components/SettingsPage.tsx'))
        .tool('Bash', command='npm test -- --run', description='Run the tests', gap=20)
        .tool('Bash', command='npm run typecheck', description='Type-check')
        .say("""
Dark mode is in. **Settings → Appearance** now offers System, Light and Dark. System follows the OS and switches live when the OS does.

- `src/lib/theme.ts` puts the choice on `<html data-theme>` and listens to `prefers-color-scheme`.
- `theme.css` has the dark palette; text keeps at least 4.5:1 contrast on every surface.
- The choice is saved with the other settings. Older saved settings get `system` as their default, so nobody's app loses its settings.

The tests (7) and the type check pass. One thing to look at: the habit colours were picked for a white background, and the yellow one is loud on dark. Want me to tone it down?""", gap=30).write())
    c['tests'] = (Claude('Write tests for the date helpers', 'orbit', ago(hours=9))
        .user('Write tests for the date helpers in src/lib/dates.ts. Cover month boundaries and daylight saving.')
        .tool('Read', file_path=str(H / 'orbit/src/lib/dates.ts'))
        .tool('Write', file_path=str(H / 'orbit/src/lib/dates.test.ts'))
        .tool('Bash', command='npm test -- --run src/lib/dates.test.ts')
        .say('Added 7 tests in `src/lib/dates.test.ts`: an empty history, a run up to today, today not done yet, a gap, a month boundary and the March clock change. All pass, and `streak` needed no changes.').write())
    c['collide'] = (Claude('Fix the collision bug', 'pixel-garden', ago(minutes=8))
        .user('Seeds sometimes fall through the ground when the frame rate drops. Can you find out why and fix it?')
        .say("Let me look at the physics step.")
        .tool('Read', file_path=str(H / 'pixel-garden/src/physics.rs'))
        .tool('Read', file_path=str(H / 'pixel-garden/src/garden.rs'))
        .tool('Grep', pattern='get_frame_time')
        .say("""
Found it. `step()` moves each seed by `velocity * dt` and only checks the tile where it lands. On a slow frame (`dt` around 0.1 s) a falling seed moves further than the ground is thick, so it skips over the solid tile and lands in the cave below.

The fix: never step more than 1/120 s at once. A long frame becomes several short steps, so a seed can't jump the ground. I've made that change in `physics.rs` and added a test that drops a seed at 10 fps.""")
        .tool('Edit', file_path=str(H / 'pixel-garden/src/physics.rs')).write())
    c['ci'] = Claude('Set up CI with GitHub Actions', 'orbit', ago(days=3, hours=2)).user('Set up CI: tests and the type check on every pull request.').say('Added `.github/workflows/ci.yml`: Node 22, `npm ci`, then the tests and the type check.').write()
    c['profile'] = Claude('Profile the frame time on large gardens', 'pixel-garden', ago(days=5)).user('Big gardens drop to 40 fps. Where does the time go?').say('Most of it is drawing every tile each frame. Caching the ground in a texture brings a 320×180 garden back to 144 fps.').write()
    c['hypr'] = Claude('Split the Hyprland config into files', 'dotfiles', ago(days=12)).user('Split hyprland.conf into binds, looks and rules.').say('Done: `hypr/binds.conf`, `hypr/looks.conf` and `hypr/rules.conf`, sourced from `hyprland.conf`.').write()
    c['export'] = (Codex('Export notes to Markdown', 'fieldnotes', ago(minutes=14))
        .user('Add `fieldnotes export --format md` that writes each note to its own Markdown file, with front matter for the tags and dates.')
        .say("I'll start by reading the CLI and the note model.")
        .run('sed', '-n', '1,80p', 'fieldnotes/cli.py')
        .run('sed', '-n', '1,60p', 'fieldnotes/store.py')
        .say("Notes already carry `title`, `tags`, `created` and `updated`, so the front matter can come straight from them. I'll add an `export` module with one writer per format, starting with Markdown, and wire it into the CLI.")
        .edit('fieldnotes/export.py')
        .edit('fieldnotes/cli.py')
        .edit('tests/test_export.py')
        .run('pytest', '-q', 'tests/test_export.py', gap=12).write())
    c['rename'] = Codex('Rename --dir to --vault', 'fieldnotes', ago(days=7)).user('Rename the --dir flag to --vault and keep --dir working with a warning.').say('Renamed. `--dir` still works and prints a one-line deprecation notice.').write()
    return c


# ---------------------------------------------------------------- skills, files, SI's own bits

SKILLS = {
    'write-tests': ('Write focused tests for the code you just changed: the behaviour, its edges, and one test that fails without the change.', 'cx'),
    'review-changes': ('Review the uncommitted changes in this repository for bugs, missing tests and unclear names before they are committed.', 'cx'),
    'release-notes': ('Turn the commits since the last tag into release notes a user can read: what changed for them, not how.', ''),
    'design-pass': ('Look at a screen as a designer would: spacing, type, colour and states, and fix what is off.', ''),
    'explain-codebase': ('Give a newcomer a tour of this repository: what it does, where things live and how to run it.', 'cx'),
    'changelog-check': ('Check that every user-facing change in a pull request has a line in CHANGELOG.md.', 'off'),
}


def skills():
    for name, (desc, where) in SKILLS.items():
        put(f'.agents/skills/{name}/SKILL.md', f'---\nname: {name}\ndescription: {desc}\n---\n\n# {name}\n\n{desc}\n')
        if where == 'off': continue
        for tool in ['.claude'] + (['.codex'] if where == 'cx' else []):
            link = H / tool / 'skills' / name
            link.parent.mkdir(parents=True, exist_ok=True)
            link.symlink_to(H / '.agents/skills' / name)
    put('.agents/AGENTS.md', '# Agents\n\nInstructions every agent on this machine reads.\n\n- Say what you verified and what you did not.\n- Never commit secrets.\n')


def pictures():
    from PIL import Image, ImageDraw, ImageFilter
    rnd = random.Random(7)

    def blobs(path, size, cols, seed):
        r = random.Random(seed); w, h = size
        im = Image.new('RGB', size, cols[0]); d = ImageDraw.Draw(im)
        for _ in range(9):
            c = r.choice(cols[1:]); x, y, s = r.randint(0, w), r.randint(0, h), r.randint(w // 5, w // 2)
            d.ellipse((x - s, y - s, x + s, y + s), fill=c)
        im = im.filter(ImageFilter.GaussianBlur(w // 9))
        p = H / path; p.parent.mkdir(parents=True, exist_ok=True); im.save(p, quality=88)
    blobs('Pictures/dunes.jpg', (1600, 1000), ['#e9b384', '#d0855a', '#f4d3a8', '#b9634a', '#fbe7c6'], 1)
    blobs('Pictures/northern-lights.jpg', (1600, 1000), ['#0d1630', '#1f8a70', '#33c4a1', '#5b4fd6', '#0f2a4a'], 2)
    blobs('Pictures/lavender-field.jpg', (1600, 1000), ['#b9a7e8', '#7a64c9', '#e5dcfb', '#5e8f4e', '#9cc183'], 3)
    blobs('pixel-garden/assets/sky.png', (640, 360), ['#9fd3f4', '#cbe8fb', '#ffffff', '#7fbde8'], 4)
    put('Documents/reading-list.md', '# Reading list\n\n- *The Design of Everyday Things*\n- *A Philosophy of Software Design*\n- *Thinking in Systems*\n')
    put('Documents/garden-plan.md', '# Garden plan\n\n| Bed | Spring | Summer |\n| --- | --- | --- |\n| 1 | peas | beans |\n| 2 | lettuce | tomatoes |\n| 3 | potatoes | squash |\n')
    put('Documents/budget-2026.csv', 'month,rent,food,fun\njan,950,310,80\nfeb,950,295,120\n')
    put('Downloads/macroquad-0.4.14.tar.gz', '')
    put('Downloads/invoice-1042.pdf', '')
    for d in ['Desktop', 'Music', 'Videos', 'Templates']: (H / d).mkdir(parents=True, exist_ok=True)
    put('notes/2026-12-01.toml', 'title = "Seed potatoes in bed 3"\nbody = "Chitting since November."\ntags = ["garden"]\n')


def memory():
    """SI's notes, the way si remember writes them (app/sictl.py): how Sam works in you.md, and what SI learned in the
    projects' sessions. pixel-garden's three are the ones SI recalls in its chat (see si_main)."""
    import importlib.util
    spec = importlib.util.spec_from_file_location('sictl', Path(__file__).resolve().parents[2] / 'app/sictl.py')
    ctl = importlib.util.module_from_spec(spec); spec.loader.exec_module(ctl)
    ctl.MEM = str(H / '.agents/si/memory')
    day = lambda n=0: time.strftime('%Y-%m-%d', time.localtime(NOW - n * 86400))
    notes = {
        None: [("You like British spelling in anything people read: colour, organise.", day(9), 'you told me'),
               ("Keep answers short, and lead with what needs you.", day(), 'you told me')],
        'orbit': [("The habit colours were picked for white; the yellow one is loud on the dark theme.", day(), 'Add a dark mode to Settings')],
        'pixel-garden': [("You merge agent branches yourself, so I leave them for you.", day(), 'Fix the collision bug'),
                         ("The tunnelling bug only shows in release builds, so I run the physics tests with --release.", day(), 'Fix the collision bug'),
                         ("A seed at 10 fps was the case that broke. Its test is in physics.rs.", day(), 'Fix the collision bug')],
    }
    for proj, ns in notes.items():
        put(str(Path(ctl.mem_path(proj)).relative_to(H)), ctl.mem_head(proj) + ''.join(f'- {f} ({d}, {w})\n' for f, d, w in ns))
    return ctl


def si_main(ctl):
    """A conversation with SI, the main agent, in its own folder: Sam says how to answer, SI keeps it, and SI recalls
    what it knows about pixel-garden. The tool results are what the si command prints for this world."""
    env = {'HOME': str(H), 'PATH': '/usr/bin:/bin'}
    recall = subprocess.run([sys.executable, '-I', ctl.__file__, 'recall', 'pixel-garden'], env=env, capture_output=True, text=True, check=True).stdout
    keep = "Keep answers short, and lead with what needs you."
    (Claude('SI', '.agents/si/main', ago(minutes=4))
        .user('Keep it short, and tell me first what needs me.')
        .tool('Bash', command=f'si remember "{keep}"', description='Remember how to answer', result=f'Remembered about you: {keep}')
        .say('Saved: short answers, and what needs you first.')
        .user('What do you remember about pixel-garden?', gap=60)
        .tool('Bash', command='si recall pixel-garden', description='Recall pixel-garden', result=recall)
        .say("""
From our earlier sessions:

- You merge agent branches yourself, so I leave them for you.
- The tunnelling bug only shows in release builds, so I run the physics tests with `--release`.
- A seed at 10 fps was the case that broke. Its test is in `physics.rs`.""").write())


def sessions(c):
    """SI's own list, the way it saves it: each session runs in a tmux session SI started."""
    S = []
    def s(id, ag, proj, title, tmux, sid, created, st='run'):
        S.append({'id': id, 'ag': ag, 'p': proj, 't': title, 'cwd': '', 'cwdAbs': str(H / proj), 'tmux': tmux, 'sid': sid, 'foreign': 0, 'created': int(created * 1000), 'st': st})
    s('rorb1', 'claude', 'orbit', 'Add a dark mode to Settings', 'si-orb1', c['dark'].sid, ago(minutes=27))
    s('rpix1', 'claude', 'pixel-garden', 'Fix the collision bug', 'si-pix1', c['collide'].sid, ago(minutes=9))
    s('rfld1', 'codex', 'fieldnotes', 'Export notes to Markdown', 'si-fld1', c['export'].sid, ago(minutes=15))
    s('rdot1', 'shell', 'dotfiles', 'Shell in dotfiles', 'si-dot1', None, ago(minutes=40))
    s('rorb2', 'claude', 'orbit', 'Write tests for the date helpers', 'si-orb2', c['tests'].sid, ago(hours=9, minutes=5), 'done')
    put('.agents/si/sessions.json', json.dumps(S, indent=1))


def menu(c):
    """The permission question the collision session is stuck on, for agent.py to draw in its tmux pane. Once it's
    answered yes, the stand-in carries on the way Claude Code would: it runs the tests and says how they went, by
    adding those turns to the conversation (see agent.py)."""
    done = Claude('Fix the collision bug', 'pixel-garden', NOW)
    done.lines, done.n = [], c['collide'].n
    done.tool('Bash', command='cargo test --release physics', result='test result: ok. 12 passed; 0 failed; finished in 0.41s')
    done.say("All 12 physics tests pass, including the new one that drops a seed at 10 fps. Ready to commit when you are.")
    (OUT / 'menu.json').write_text(json.dumps({
        'above': ['● Update(src/physics.rs)', '  ⎿  Updated src/physics.rs with 19 additions and 8 removals'],
        'kind': 'Bash command', 'lines': ['cargo test --release physics', 'Run the physics tests'],
        'question': 'Do you want to proceed?',
        'options': ['Yes', "Yes, and don't ask again for cargo test commands in ~/pixel-garden", 'No, and tell Claude what to do differently (esc)'],
        'after': ['Bash(cargo test --release physics)', 'Bash(cargo test --release physics)', 'What should Claude do instead?'],
        'then': {'transcript': str(H / '.claude/projects' / dash(c['collide'].cwd) / f"{c['collide'].sid}.jsonl"),
                 'steps': [done.lines[:2], done.lines[2:]], 'pane': ['  ⎿  test result: ok. 12 passed; 0 failed', '● All 12 physics tests pass.']},
    }, indent=1))


def sign_ins():
    """The agents' own sign-ins, made up: Claude Code and Codex are signed in, Gemini CLI isn't (clis.py reads these)"""
    put(H / '.claude/.credentials.json', json.dumps({'claudeAiOauth': {'accessToken': 'made-up-for-the-pictures'}}))
    put(H / '.codex/auth.json', json.dumps({'tokens': {'access_token': 'made-up-for-the-pictures'}}))


def stand_ins():
    """Stand-ins for the agent CLIs, so SI finds them on PATH, and for what connectors and scheduled sessions run
    (clis.py). They never call a real agent, systemd or the desktop's notifications."""
    b = OUT / 'bin'; b.mkdir(parents=True, exist_ok=True)
    clis = Path(__file__).with_name('clis.py')
    for name in ['claude', 'codex', 'gemini', 'systemctl', 'notify-send', 'systemd-run']:
        f = b / name
        f.write_text(f'#!/bin/sh\nexec python3 -I "{clis}" {name} "$@"\n'); f.chmod(0o755)


def fresh_home():
    """The computer the way SI first finds it: notes in an Obsidian vault and loose in the home folder, a skill and
    Codex instructions of Sam's own (the starter pack must leave them as they are), and the things SI must never list
    or read, each holding the same made-up secret, so the checks can prove it's nowhere SI or its agent wrote."""
    secret = 'MADE-UP-SECRET-7Q2X'
    put('vault/.obsidian/app.json', '{}\n')
    put('vault/Projects/orbit roadmap.md', '# Orbit roadmap\n\n- Weekly view\n- Export to CSV\n', ago(days=2))
    put('vault/Daily/2026-12-09.md', '# Wednesday\n\n- Paired on the garden physics.\n', ago(days=1))
    put('notes/ideas.md', '# Ideas\n\n- A tiny weather plugin for pixel-garden.\n', ago(days=3))
    put('todo.md', '- Renew the domain\n- Write the release notes for orbit\n', ago(hours=5))
    put('.agents/skills/cold-read/SKILL.md', '---\nname: cold-read\ndescription: Sam\'s own way of checking a README on a fresh reader.\n---\n\n# cold-read\n\nSam\'s own.\n')
    put('.codex/AGENTS.md', '# Codex\n\n- Use two spaces in TypeScript.\n')
    for f in ['orbit/.env', 'orbit/.env.local', 'pixel-garden/certs/dev.pem', '.ssh/id_ed25519', '.aws/credentials', '.netrc',
              '.mozilla/firefox/k3x9.default-release/logins.json', '.config/google-chrome/Default/Login Data',
              '.thunderbird/a1.default/prefs.js', '.password-store/mail.gpg', '.claude/.credentials.json', '.codex/auth.json',
              '.gemini/oauth_creds.json', 'Documents/passwords.txt', 'Documents/recovery-codes.md']:
        put(f, f'{secret}\n')
    (OUT / 'os-release').write_text('NAME="Arch Linux"\nPRETTY_NAME="Arch Linux"\nID=arch\n')
    # the tools this made-up computer has, for SI's list (SI_TOOLS_PATH); the agents are the stand-ins in bin/
    t = OUT / 'tools'; t.mkdir(exist_ok=True)
    for name in ['nvim', 'code', 'node', 'python3', 'rustc', 'pacman', 'npm', 'pnpm', 'cargo', 'uv', 'git', 'gh', 'docker', 'tmux', 'make', 'sqlite3']:
        f = t / name; f.write_text('#!/bin/sh\nexit 0\n'); f.chmod(0o755)


if __name__ == '__main__':
    if H.exists(): shutil.rmtree(H)
    H.mkdir(parents=True)
    orbit(); fieldnotes(); pixel_garden(); dotfiles()
    conv = conversations()
    if sys.argv[2:3] == ['fresh']:
        pictures(); fresh_home(); sign_ins(); stand_ins()
    else:
        skills(); pictures(); sessions(conv); menu(conv); si_main(memory()); sign_ins(); stand_ins()
    print(H)
