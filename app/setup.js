// SI's first look and its starter pack.
//
// The first look: on first run (no notes in SI's memory and no record of a first look) SI's chat opens with SI asking
// whether it may look around. Only after the user says yes does anything happen: the starter pack goes in if they kept
// it ticked, this file lists what's on the computer (inventory.json, no AI involved), and SI's agent is asked to read
// what the list points at and keep notes. The choice is kept in ~/.agents/si/setup/state.json.
//
// The starter pack (starter/ in the repository, app/starter/ in the app): an AGENTS.md of working rules for every agent
// and a set of general skills. Installing never replaces a file or skill of the same name, and links only what it
// added into Claude Code's and Codex's skill folders.
//
// A skill that came to the pack later (LATER) reaches an SI that took its first look before it: the first time SI
// starts after the update, it goes in the same way, once (offer). The state keeps that it was offered, so a skill you
// delete stays deleted. An SI whose first look came after it offers it with the pack instead, and only there.
//
// Some places are never listed, read or handed to the AI, whatever else is going on: NEVER below. The same list goes
// into SI's agent's own settings as Read deny rules (denyRules), so it can't open them in any conversation either.
//
// No Electron here, so the checks can run it with plain node (scripts/shots/setup_unit.mjs); host() wires it up.
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');

/* never listed, never read: folders under the home folder, files of these names anywhere, and notes whose name says
   they hold a password, a key or recovery codes */
const NEVER = {
  dirs: [
    // keys, passwords and keyrings
    '.ssh', '.gnupg', '.password-store', '.local/share/keyrings', '.local/share/kwalletd', '.local/share/password-store',
    '.config/Bitwarden', '.config/1Password', '.1password', '.config/KeePassXC', '.pki',
    // cloud and developer sign-ins
    '.aws', '.azure', '.kube', '.docker', '.config/gcloud', '.config/gh', '.config/hub', '.config/doctl', '.oci',
    '.terraform.d', '.config/rclone', '.config/sops',
    // browsers, also as Flatpak and Snap apps
    '.mozilla', '.librewolf', '.waterfox', '.floorp', '.zen', '.config/google-chrome', '.config/google-chrome-beta',
    '.config/google-chrome-unstable', '.config/chromium', '.config/BraveSoftware', '.config/vivaldi',
    '.config/vivaldi-snapshot', '.config/microsoft-edge', '.config/microsoft-edge-beta', '.config/microsoft-edge-dev',
    '.config/opera', '.config/opera-beta', '.config/yandex-browser', '.config/epiphany', '.local/share/epiphany',
    '.config/falkon', '.local/share/qutebrowser', '.var/app', 'snap',
    // mail and messengers
    '.thunderbird', '.mozilla-thunderbird', '.local/share/evolution', '.config/evolution', '.local/share/geary',
    '.config/geary', '.mail', 'Mail', 'mail', 'Maildir', '.maildir', '.local/share/mail', '.mutt', '.config/mutt',
    '.config/neomutt', '.config/aerc', '.config/Signal', '.config/discord', '.config/Slack', '.local/share/TelegramDesktop',
    '.config/Element', '.config/Riot', '.config/WhatsApp', '.config/whatsapp-for-linux', '.config/teams-for-linux',
    '.config/skypeforlinux', '.purple', '.config/zulip',
    // crypto wallets
    '.bitcoin', '.ethereum', '.electrum', '.monero', '.config/solana', '.config/Exodus',
    // SI's own window profile
    '.config/SI',
  ],
  files: [
    '.netrc', '.git-credentials', '.npmrc', '.pypirc', '.vault-token', '.cargo/credentials', '.cargo/credentials.toml',
    '.mbsyncrc', '.msmtprc', '.offlineimaprc', '.fetchmailrc',
    // the agents' sign-ins and settings, and SI's own phone and connector settings
    '.claude.json', '.claude/.credentials.json', '.codex/auth.json', '.codex/.credentials.json', '.gemini/oauth_creds.json',
    '.gemini/google_accounts.json', '.gemini/mcp-oauth-tokens.json', '.agents/connectors.json', '.agents/si/phone.json',
  ],
  // gitignore patterns, so they say the same here and in the deny rules
  names: ['.env', '.env.*', '*.pem', '*.key', '*.kdbx', '*.kdb', '*.p12', '*.pfx', '*.jks', '*.keystore', '*.gpg',
    'id_rsa', 'id_rsa.pub', 'id_dsa', 'id_dsa.pub', 'id_ecdsa', 'id_ecdsa.pub', 'id_ed25519', 'id_ed25519.pub',
    'id_ecdsa_sk', 'id_ecdsa_sk.pub', 'id_ed25519_sk', 'id_ed25519_sk.pub', 'credentials', 'credentials.json',
    'credentials.toml', 'credentials.yml', 'credentials.yaml', '.credentials.json', 'client_secret*.json', 'secrets.json',
    'secrets.yml', 'secrets.yaml', 'token.json', 'tokens.json', '.netrc', '.git-credentials'],
};
// a name glob as a test: * within a name, nothing across folders
const glob = g => new RegExp('^' + g.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$');
const NAME_RX = NEVER.names.map(glob);
// any other key file by the name ssh-keygen gives it (id_<something> without a dot), and notes named for what they hold
const KEYISH = /^id_[^.]+(\.pub)?$/;
const SECRETISH = /(^|[^a-z])(pass|passwd|passwords?|pins?|tokens?)([^a-z]|$)|secret|recovery|backup[-_ ]?codes|2fa|mnemonic|seed[-_ ]?phrase|private[-_ ]?keys?|api[-_ ]?keys?|credential|wallet/i;
const neverName = n => NAME_RX.some(r => r.test(n)) || KEYISH.test(n);

// SI's agent may not open them either: Read deny rules for its .claude/settings.json (Claude Code's own path syntax:
// ~/ from the home folder, //** for a name anywhere). A Read rule also stops Grep and Glob there, and edits
function denyRules() {
  return [...NEVER.dirs.map(d => `Read(~/${d}/**)`), ...NEVER.files.map(f => `Read(~/${f})`), ...NEVER.names.map(n => `Read(//**/${n})`)];
}

/* what the inventory skips while it looks for projects and notes: dependencies, caches and build output, and tool
   installs that are full of other people's READMEs */
const SKIP = new Set(['node_modules', 'bower_components', 'vendor', '__pycache__', '.venv', 'venv', 'site-packages', 'target',
  'dist', 'build', 'out', '.next', '.nuxt', '.svelte-kit', '.turbo', '.parcel-cache', 'coverage', '.gradle', 'Pods',
  'DerivedData', '.terraform', '.tox', '.cache', 'tmp', 'temp', 'Trash', 'lost+found']);
// the usual folders of a home: never a project themselves, however much is in them
const NOT_PROJECT = new Set(['Documents', 'documents', 'Desktop', 'Downloads', 'Music', 'Pictures', 'Videos', 'Templates', 'Public', 'Notes', 'notes']);
const SKIP_TOP = new Set(['go', 'anaconda3', 'miniconda3', 'miniforge3', 'mambaforge', 'Android', 'Steam', 'VirtualBox VMs',
  'perl5', 'R', 'Calibre Library', 'Zotero']);
// network and FUSE file systems: never walked, however they're mounted under the home folder
const REMOTE = /^(nfs4?|cifs|smb3?|smbfs|sshfs|9p|ceph|glusterfs|afs|davfs|fuse(\..*)?|fuseblk)$/;
const README = /^readme(\.(md|markdown|txt|rst|org|adoc))?$/i;
const NOTE_EXT = /\.(md|markdown|txt|org)$/i;
const MANIFEST = {
  'package.json': 'JavaScript', 'tsconfig.json': 'TypeScript', 'deno.json': 'TypeScript', 'Cargo.toml': 'Rust',
  'go.mod': 'Go', 'pyproject.toml': 'Python', 'requirements.txt': 'Python', 'setup.py': 'Python', 'Pipfile': 'Python',
  'Gemfile': 'Ruby', 'pom.xml': 'Java', 'build.gradle': 'Java', 'build.gradle.kts': 'Kotlin', 'composer.json': 'PHP',
  'mix.exs': 'Elixir', 'pubspec.yaml': 'Dart', 'Package.swift': 'Swift', 'CMakeLists.txt': 'C++', 'build.zig': 'Zig',
  'stack.yaml': 'Haskell', 'flake.nix': 'Nix', 'default.nix': 'Nix', 'PKGBUILD': 'Shell', 'project.godot': 'GDScript',
};
const EXT = {
  ts: 'TypeScript', tsx: 'TypeScript', js: 'JavaScript', jsx: 'JavaScript', mjs: 'JavaScript', cjs: 'JavaScript',
  py: 'Python', rs: 'Rust', go: 'Go', rb: 'Ruby', java: 'Java', kt: 'Kotlin', swift: 'Swift', c: 'C', h: 'C',
  cc: 'C++', cpp: 'C++', hpp: 'C++', cs: 'C#', php: 'PHP', lua: 'Lua', sh: 'Shell', bash: 'Shell', zsh: 'Shell',
  dart: 'Dart', ex: 'Elixir', exs: 'Elixir', hs: 'Haskell', zig: 'Zig', nix: 'Nix', gd: 'GDScript', vue: 'Vue',
  svelte: 'Svelte', css: 'CSS', scss: 'CSS', html: 'HTML', sql: 'SQL', r: 'R', jl: 'Julia', scala: 'Scala',
  clj: 'Clojure', ml: 'OCaml', fs: 'F#', tf: 'Terraform', ipynb: 'Python',
};
const LOOK = {
  editors: ['nvim', 'vim', 'emacs', 'hx', 'helix', 'nano', 'micro', 'code', 'codium', 'cursor', 'zed', 'subl', 'kate', 'gedit', 'idea', 'pycharm', 'webstorm', 'goland', 'clion', 'rustrover', 'android-studio'],
  languages: ['python3', 'node', 'deno', 'bun', 'go', 'rustc', 'java', 'kotlin', 'ruby', 'php', 'perl', 'lua', 'dotnet', 'gcc', 'clang', 'swift', 'zig', 'ghc', 'elixir', 'julia', 'R', 'dart'],
  packageManagers: ['pacman', 'yay', 'paru', 'apt', 'dnf', 'zypper', 'apk', 'nix', 'flatpak', 'snap', 'brew', 'npm', 'pnpm', 'yarn', 'pip', 'pipx', 'uv', 'poetry', 'cargo', 'gem', 'composer', 'conda', 'mamba'],
  tools: ['git', 'gh', 'docker', 'podman', 'kubectl', 'tmux', 'make', 'cmake', 'terraform', 'ansible', 'ffmpeg', 'psql', 'sqlite3', 'redis-cli', 'blender', 'godot'],
  agents: ['claude', 'codex', 'gemini', 'aider', 'opencode', 'cursor-agent', 'goose', 'amp', 'copilot'],
};
// how much the inventory looks at, at most
const LIMITS = { seconds: 10, dirs: 6000, entries: 200000, projects: 100, notes: 60, gitProjects: 60, projectFiles: 2000, projectDirs: 300, perDir: 3000 };

const STARTER_LINE = { mark: /<!-- si:agents\b/ };
// skills added to the starter pack after its first release, offered once to installs that had it already
const LATER = ['ask-another-agent'];
const day = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` };
const exists = p => fsp.lstat(p).then(() => true, () => false);

function create({ HOME, run, which, starter, env = process.env }) {
  const HUB = path.join(HOME, '.agents'), STATE = path.join(HUB, 'si'), DIR = path.join(STATE, 'setup');
  const STATEF = path.join(DIR, 'state.json'), INV = path.join(DIR, 'inventory.json'), MEM = path.join(STATE, 'memory');
  const TOOLS = { claude: path.join(HOME, '.claude', 'skills'), codex: path.join(HOME, '.codex', 'skills') };
  const home = p => path.join(HOME, p);
  const neverPaths = [...NEVER.dirs, ...NEVER.files].map(home);
  // a path inside one of the places SI never looks
  const isNever = p => neverPaths.some(n => p === n || p.startsWith(n + path.sep)) || p.startsWith(STATE + path.sep) || p === STATE;

  async function readState() { try { return JSON.parse(await fsp.readFile(STATEF, 'utf8')) } catch { return null } }
  async function writeState(o) {
    // the first look on this version offers the whole pack: the later skills come with it, or not at all
    const cur = (await readState()) || { v: 1, offered: LATER.slice() }, next = { ...cur, ...o, v: 1 };
    await fsp.mkdir(DIR, { recursive: true, mode: 0o700 });
    const tmp = STATEF + '.' + process.pid + '.tmp'; await fsp.writeFile(tmp, JSON.stringify(next, null, 2) + '\n', { mode: 0o600 }); await fsp.rename(tmp, STATEF);
    return next;
  }
  // a note is a line "- <fact>"; any one in you.md or a project's file means SI has started learning
  async function hasNotes() {
    const files = [path.join(MEM, 'you.md'), ...(await fsp.readdir(path.join(MEM, 'projects')).catch(() => [])).filter(n => n.endsWith('.md')).map(n => path.join(MEM, 'projects', n))];
    for (const f of files) { const t = await fsp.readFile(f, 'utf8').catch(() => ''); if (/^- \S/m.test(t)) return true }
    return false;
  }

  /* the starter pack */
  async function starterDir() { for (const d of [].concat(starter)) if (d && await exists(path.join(d, 'skills'))) return d; return null }
  async function starterList() {
    const d = await starterDir(); if (!d) return { dir: null, skills: [], agents: false };
    const skills = (await fsp.readdir(path.join(d, 'skills'), { withFileTypes: true })).filter(e => e.isDirectory() && /^[a-z0-9][\w.-]{0,63}$/.test(e.name)).map(e => e.name).sort();
    return { dir: d, skills, agents: await exists(path.join(d, 'AGENTS.md')) };
  }
  async function starterState() {
    const L = await starterList(), have = new Set(await fsp.readdir(path.join(HUB, 'skills')).catch(() => []));
    const missing = L.skills.filter(n => !have.has(n));
    return { total: L.skills.length, missing: missing.length, add: missing, agents: L.agents && !(await exists(path.join(HUB, 'AGENTS.md'))), names: L.skills };
  }
  const linkState = async (dir, name) => { try { const s = await fsp.lstat(path.join(dir, name)); return s.isSymbolicLink() ? 'link' : 'copy' } catch { return null } };
  // one marked line in each agent's own instructions, so the AGENTS.md every agent shares reaches it. Claude Code
  // imports it (@~/...); Codex and Gemini CLI have no import that can reach outside their own folder, so a file of
  // theirs that doesn't exist yet becomes a link to it, and one that does gets a line telling them to read it
  const AGFILE = { claude: path.join(HOME, '.claude', 'CLAUDE.md'), codex: path.join(HOME, '.codex', 'AGENTS.md'), gemini: path.join(HOME, '.gemini', 'GEMINI.md') };
  const LINE = {
    claude: '@~/.agents/AGENTS.md <!-- si:agents: the instructions every agent on this computer shares. SI added this line; delete it to stop -->',
    other: "- Before you start, read `~/.agents/AGENTS.md`: the instructions every agent on this computer shares. <!-- si:agents: SI added this line; delete it to stop -->",
  };
  async function wire(tool) {
    const f = AGFILE[tool], agmd = path.join(HUB, 'AGENTS.md');
    if (!(await which(tool)) && !(await exists(path.dirname(f)))) return null;
    let st = null; try { st = await fsp.lstat(f) } catch { }
    if (st && st.isSymbolicLink()) { const to = await fsp.realpath(f).catch(() => null); if (to && to === await fsp.realpath(agmd).catch(() => agmd)) return 'had' }
    if (!st) {
      await fsp.mkdir(path.dirname(f), { recursive: true });
      if (tool === 'claude') await fsp.writeFile(f, LINE.claude + '\n', { flag: 'wx' }); else await fsp.symlink(agmd, f);
      return tool === 'claude' ? 'added' : 'linked';
    }
    const t = await fsp.readFile(f, 'utf8');
    if (STARTER_LINE.mark.test(t) || (tool === 'claude' && /(^|\s)@(~|\/[^\s]*?)\/\.agents\/AGENTS\.md(\s|$)/m.test(t))) return 'had';
    await fsp.writeFile(f, t.replace(/\n*$/, t.trim() ? '\n\n' : '') + (tool === 'claude' ? LINE.claude : LINE.other) + '\n');
    return 'added';
  }
  // the way Link missing skills does it, for the skills just added and nothing else
  async function linkNew(names) {
    const linked = {};
    for (const [t, dir] of Object.entries(TOOLS)) {
      if (!(await which(t)) && !(await exists(path.dirname(dir)))) continue;
      let n = 0;
      for (const name of names) { await fsp.mkdir(dir, { recursive: true }); if (!(await linkState(dir, name))) { await fsp.symlink(path.join(HUB, 'skills', name), path.join(dir, name)); n++ } }
      linked[t] = n;
    }
    return linked;
  }
  async function install() {
    const L = await starterList(); if (!L.dir) return { error: "SI's starter pack isn't in this copy of SI." };
    const out = { agents: null, skills: [], kept: [], linked: {}, wired: {} };
    await fsp.mkdir(path.join(HUB, 'skills'), { recursive: true });
    if (L.agents) {
      try { await fsp.copyFile(path.join(L.dir, 'AGENTS.md'), path.join(HUB, 'AGENTS.md'), fs.constants.COPYFILE_EXCL); out.agents = 'added' }
      catch (e) { if (e.code !== 'EEXIST') throw e; out.agents = 'kept' }
    }
    for (const name of L.skills) {
      const dst = path.join(HUB, 'skills', name);
      // lstat: a link of yours by that name, even a broken one, is yours
      if (await exists(dst)) { out.kept.push(name); continue }
      await fsp.cp(path.join(L.dir, 'skills', name), dst, { recursive: true, errorOnExist: true, force: false });
      out.skills.push(name);
    }
    out.linked = await linkNew(out.skills);
    // only once there's a shared AGENTS.md to point at
    if (await exists(path.join(HUB, 'AGENTS.md'))) for (const t of Object.keys(AGFILE)) { try { out.wired[t] = await wire(t) } catch (e) { out.wired[t] = 'failed' } }
    return out;
  }
  /* the skills that came to the pack after this SI's first look, each once, as SI starts. Not before a first look (the
     pack offered there has them), nor while an older SI's first look is still asking. Never over a skill of the same
     name */
  async function offer() {
    const L = await starterList(); if (!L.dir) return { added: [], kept: [], linked: {} };
    const rec = await readState(), was = new Set((rec && rec.offered) || []);
    const todo = LATER.filter(n => L.skills.includes(n) && !was.has(n));
    if (!todo.length) return { added: [], kept: [], linked: {} };
    if ((!rec && !(await hasNotes())) || (rec && rec.choice === 'offer')) return { added: [], kept: [], linked: {}, later: true };
    const out = { added: [], kept: [], linked: {} };
    await fsp.mkdir(path.join(HUB, 'skills'), { recursive: true });
    for (const name of todo) {
      const dst = path.join(HUB, 'skills', name);
      if (await exists(dst)) { out.kept.push(name); continue }
      await fsp.cp(path.join(L.dir, 'skills', name), dst, { recursive: true, errorOnExist: true, force: false });
      out.added.push(name);
    }
    out.linked = await linkNew(out.added);
    await writeState({ offered: [...was, ...todo] });
    return out;
  }

  /* the inventory: what's on this computer, without reading anything but the names of things, /etc/os-release, and
     git's own answers about a repository's history */
  async function scan(o = {}) {
    const lim = { ...LIMITS, ...(o.limits || {}) }, t0 = Date.now(), end = t0 + lim.seconds * 1000;
    let dirs = 0, entries = 0, cut = null;
    const over = () => { if (cut) return true; if (Date.now() > end) cut = 'time'; else if (dirs >= lim.dirs) cut = 'folders'; else if (entries >= lim.entries) cut = 'files'; return !!cut };
    // network and FUSE mounts inside the home folder
    const remote = [];
    try { for (const l of (await fsp.readFile(o.mounts || '/proc/self/mounts', 'utf8')).split('\n')) { const [, mp, type] = l.split(' '); if (mp && REMOTE.test(type || '')) { const p = mp.replace(/\\(\d{3})/g, (_, n) => String.fromCharCode(parseInt(n, 8))); if (p === HOME || p.startsWith(HOME + '/')) remote.push(p) } } } catch { }
    const offLimits = p => isNever(p) || remote.some(m => p === m || p.startsWith(m + '/'));
    const ls = async d => {
      if (over()) return null; dirs++;
      try { const e = (await fsp.readdir(d, { withFileTypes: true })).slice(0, lim.perDir); entries += e.length; return e } catch { return null }
    };
    // folders to go into: real folders only (never a link: that could lead out of the home folder), none we skip
    const kidsOf = (d, ents, depth) => ents.filter(e => e.isDirectory() && !e.isSymbolicLink() && !e.name.startsWith('.') && !SKIP.has(e.name) && !(depth === 0 && SKIP_TOP.has(e.name))).map(e => path.join(d, e.name)).filter(p => !offLimits(p));

    const projects = [], vaults = [], projRoots = new Set();
    // breadth first, three levels under the home folder
    let level = [HOME];
    for (let depth = 0; depth <= 3 && level.length && !over(); depth++) {
      const next = [];
      for (const d of level) {
        const ents = await ls(d); if (!ents) continue;
        const names = new Set(ents.map(e => e.name));
        if (d !== HOME) {
          if (names.has('.obsidian')) { vaults.push(d); continue }
          if (depth === 1 && NOT_PROJECT.has(path.basename(d))) { if (depth < 3) next.push(...kidsOf(d, ents, depth)); continue }
          const git = names.has('.git'), readme = ents.find(e => e.isFile() && README.test(e.name) && !neverName(e.name));
          const instr = ['AGENTS.md', 'CLAUDE.md', 'GEMINI.md'].filter(n => names.has(n));
          if (git || readme || instr.length) {
            const manifest = Object.keys(MANIFEST).some(m => names.has(m));
            projects.push({ dir: d, git, readme: readme ? path.join(d, readme.name) : null, instructions: instr, names: [...names] });
            projRoots.add(d);
            if (git || manifest || instr.length) continue;
          }
        }
        if (depth < 3) next.push(...kidsOf(d, ents, depth));
      }
      level = next;
    }

    // each project: its languages from its manifests and its files' extensions, and from git its history
    const langOf = async p => {
      const count = {}; let files = 0, ds = 0;
      for (const n of p.names) { if (MANIFEST[n]) count[MANIFEST[n]] = (count[MANIFEST[n]] || 0) + 1000 }
      let lv = [p.dir];
      for (let depth = 0; depth < 4 && lv.length && files < lim.projectFiles && !over(); depth++) {
        const nx = [];
        for (const d of lv) {
          if (++ds > lim.projectDirs) break;
          const ents = await ls(d); if (!ents) continue;
          for (const e of ents) {
            if (e.isFile() && !neverName(e.name)) { files++; const x = (/\.([^.]+)$/.exec(e.name) || [])[1]; const L = x && EXT[x.toLowerCase()]; if (L) count[L] = (count[L] || 0) + 1 }
            else if (e.isDirectory() && !e.isSymbolicLink() && !e.name.startsWith('.') && !SKIP.has(e.name)) nx.push(path.join(d, e.name));
          }
          if (files >= lim.projectFiles) break;
        }
        lv = nx.filter(x => !offLimits(x));
      }
      const total = Object.values(count).reduce((a, b) => a + (b % 1000), 0) || 1;
      return Object.entries(count).filter(([, n]) => n >= 1000 || n / total >= 0.1).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k]) => k);
    };
    const genv = { ...env, GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0', GIT_CONFIG_NOSYSTEM: '1' };
    // a repository's own config can name programs for git to run: switch the ones these commands could reach off
    const g = (dir, ...a) => run('git', ['-C', dir, '-c', 'core.fsmonitor=false', '-c', 'core.hooksPath=/dev/null', ...a], { timeout: 4000, env: genv });
    let gitN = 0;
    const out = [];
    let qi = 0;
    projects.splice(lim.projects);
    const work = async () => {
      while (qi < projects.length) {
        const p = projects[qi++]; if (over()) break;
        const r = { name: path.basename(p.dir), path: p.dir, git: p.git, readme: p.readme, instructions: p.instructions.map(n => path.join(p.dir, n)), languages: await langOf(p) };
        if (p.git && gitN++ < lim.gitProjects) {
          const [c, n] = await Promise.all([g(p.dir, 'log', '-1', '--format=%ct'), g(p.dir, 'rev-list', '--count', 'HEAD')]);
          const ct = parseInt(c.out); if (ct) r.lastCommit = day(ct * 1000); const cn = parseInt(n.out); if (cn) r.commits = cn;
        }
        if (!r.lastCommit) { const s = await fsp.stat(p.dir).catch(() => null); if (s) r.changed = day(s.mtimeMs) }
        out.push(r);
      }
    };
    await Promise.all(Array.from({ length: 4 }, work));
    const when = r => r.lastCommit || r.changed || '';
    out.sort((a, b) => when(b).localeCompare(when(a)) || a.name.localeCompare(b.name));

    // notes: Markdown and text files outside projects, in the usual places, in vaults, and at the top of the home folder
    const notes = [], seen = new Set();
    const addNote = async (f, vault) => {
      const n = path.basename(f); if (seen.has(f) || !NOTE_EXT.test(n) || neverName(n) || SECRETISH.test(n) || offLimits(f)) return;
      const s = await fsp.lstat(f).catch(() => null); if (!s || !s.isFile()) return;
      seen.add(f); notes.push({ path: f, modified: day(s.mtimeMs), bytes: s.size, ...(vault ? { vault: path.basename(vault) } : {}), t: s.mtimeMs });
    };
    const walkNotes = async (root, vault) => {
      let lv = [root];
      for (let depth = 0; depth < 4 && lv.length && !over(); depth++) {
        const nx = [];
        for (const d of lv) {
          if (d !== root && projRoots.has(d)) continue;
          const ents = await ls(d); if (!ents) continue;
          for (const e of ents) {
            const p = path.join(d, e.name);
            if (e.isFile()) await addNote(p, vault);
            else if (e.isDirectory() && !e.isSymbolicLink() && !e.name.startsWith('.') && !SKIP.has(e.name) && !offLimits(p)) nx.push(p);
          }
        }
        lv = nx;
      }
    };
    for (const v of vaults) await walkNotes(v, v);
    // the documents folder by its own name, which is in the language of the desktop (user-dirs.dirs)
    let docs = null;
    try { const m = /^XDG_DOCUMENTS_DIR="?\$HOME\/([^"\n]+)"?/m.exec(await fsp.readFile(path.join(env.XDG_CONFIG_HOME || home('.config'), 'user-dirs.dirs'), 'utf8')); if (m) docs = home(m[1]) } catch { }
    for (const p of [...new Set([docs, home('Documents'), home('documents'), home('Notes'), home('notes'), home('Obsidian')].filter(Boolean))]) if (!projRoots.has(p) && !vaults.includes(p) && await exists(p) && !offLimits(p)) await walkNotes(p);
    for (const e of (await ls(HOME)) || []) if (e.isFile()) await addNote(home(e.name));
    notes.sort((a, b) => b.t - a.t);
    const notesOut = notes.slice(0, lim.notes).map(({ t, ...x }) => x);

    // the system: names only; nothing is started to find out
    let os_ = null;
    try { const t = (await fsp.readFile(o.osRelease || '/etc/os-release', 'utf8')).slice(0, 4096); const m = /^PRETTY_NAME="?([^"\n]*)"?/m.exec(t) || /^NAME="?([^"\n]*)"?/m.exec(t); if (m) os_ = m[1] } catch { }
    const found = async list => { const r = []; for (const c of list) if (await which(c)) r.push(c); return r };
    const system = {
      os: os_, desktop: env.XDG_CURRENT_DESKTOP || env.XDG_SESSION_DESKTOP || (env.HYPRLAND_INSTANCE_SIGNATURE ? 'Hyprland' : null), session: env.XDG_SESSION_TYPE || null,
      shell: env.SHELL ? path.basename(env.SHELL) : null,
      editors: await found(LOOK.editors), languages: await found(LOOK.languages), packageManagers: await found(LOOK.packageManagers),
      tools: await found(LOOK.tools), agents: await found(LOOK.agents),
    };
    // the instructions people already give their agents, and the skills they have: where they are, not what's in them
    const instr = {};
    for (const [k, f] of Object.entries({ shared: path.join(HUB, 'AGENTS.md'), claude: AGFILE.claude, codex: AGFILE.codex, gemini: AGFILE.gemini })) if (await exists(f)) instr[k] = f;
    const skillNames = async d => (await fsp.readdir(d, { withFileTypes: true }).catch(() => [])).filter(e => e.isDirectory() || e.isSymbolicLink()).map(e => e.name).filter(n => !n.startsWith('.')).sort();
    const inv = {
      v: 1, made: new Date().toISOString(), home: HOME, tookMs: Date.now() - t0, cut,
      limits: { seconds: lim.seconds, folders: lim.dirs, projects: lim.projects, notes: lim.notes, depth: 3 },
      system, projects: out.slice(0, lim.projects), vaults: vaults.map(v => ({ name: path.basename(v), path: v, notes: notes.filter(n => n.vault === path.basename(v)).length })),
      notes: notesOut, agentInstructions: instr,
      skills: { shared: await skillNames(path.join(HUB, 'skills')), claude: await skillNames(TOOLS.claude), codex: await skillNames(TOOLS.codex) },
    };
    if (o.write !== false) {
      await fsp.mkdir(DIR, { recursive: true, mode: 0o700 });
      const tmp = INV + '.' + process.pid + '.tmp'; await fsp.writeFile(tmp, JSON.stringify(inv, null, 2) + '\n', { mode: 0o600 }); await fsp.chmod(tmp, 0o600); await fsp.rename(tmp, INV);
    }
    return inv;
  }
  const summary = inv => ({ projects: inv.projects.length, notes: inv.notes.length, tools: Object.values(inv.system).filter(Array.isArray).reduce((n, a) => n + a.length, 0), cut: inv.cut });

  // whether SI's agent can take the second half: Claude Code installed, and signed in by its own account
  async function aiState() {
    if (!(await which('claude'))) return { ok: false, why: 'missing' };
    const r = await run('claude', ['auth', 'status', '--json'], { timeout: 20000, cwd: HOME, env });
    let j = null; try { j = JSON.parse(r.out) } catch { }
    if ((j && (j.loggedIn === false || j.loggedIn === 'false')) || /not (logged|signed) in/i.test(r.out + r.err)) return { ok: false, why: 'signed-out' };
    return { ok: true };
  }

  // what SI's agent is asked to do with the inventory
  const HEAD = 'First look at this computer.';
  const prompt = () => `${HEAD} The user opened SI and chose Look around: learn whose computer this is and what they work on, and keep it as notes.

1. Read ${INV}. SI made it just now, without AI: the system, the projects with their READMEs, the user's notes and Markdown files, the instructions they give their agents, and their skills. It leaves out keys, passwords, .env files, SSH, browsers and mail.
2. Run \`si recall\` first, so you don't keep a note twice.
3. Read the agent instructions it lists, then the READMEs, newest project first, at most 20, and the notes, newest first, at most 20. The first 150 lines of a long file are enough. Open nothing the inventory doesn't list, and no file of keys, passwords, tokens or recovery codes even if it is listed.
4. Keep what will help you work with them, with \`si remember --from "First look"\`, one short fact per note:
   - about the user: what they build, their languages, tools and system, and how they like to work;
   - about each project worth knowing, with --project <folder name>: what it is, its stack, and how to run and test it.
   Their work, not their private life: nothing about health, money, family or where they live, and never a secret.
5. Answer in a few short lines: who they seem to be and what they work on, how many notes you kept, and that every note is on the Memory page to change or delete.`;

  async function state() {
    const rec = await readState();
    return { first: !rec && !(await hasNotes()), record: rec, starter: await starterState(), inventory: (await exists(INV)) ? INV : null, head: HEAD };
  }
  return { state, record: writeState, install, offer, scan, summary, aiState, prompt, HEAD, denyRules, paths: { DIR, STATEF, INV }, wire };
}

// the window's calls; main.js passes what it has
function host({ ipcMain, HOME, run, which, tenv, dir }) {
  // a test run looks for tools only in SI_TOOLS_PATH, so the list it makes is of a made-up computer, not this one
  const tp = process.env.SI_SHOT && process.env.SI_TOOLS_PATH;
  if (tp) which = async c => { for (const d of tp.split(':')) if (d && await fsp.access(path.join(d, c), fs.constants.X_OK).then(() => true, () => false)) return true; return false };
  const S = create({ HOME, run, which, starter: [path.join(dir, 'starter'), path.join(dir, '..', 'starter')], env: tenv() });
  ipcMain.handle('setup:state', () => S.state().catch(e => ({ error: e.message })));
  ipcMain.handle('setup:record', (_e, o) => {
    const k = ['choice', 'starter', 'anchor', 'steps', 'ai', 'sent', 'at'], x = {};
    for (const n of k) if (o && o[n] !== undefined) x[n] = o[n];
    return S.record(x).then(r => ({ ok: true, record: r }), e => ({ error: e.message }));
  });
  ipcMain.handle('setup:install', () => S.install().catch(e => ({ error: e.message })));
  // the scan, then what the chat says about it, and what SI's agent is asked
  // a test run reads a made-up os-release instead of this computer's
  const osRelease = process.env.SI_SHOT ? process.env.SI_OS_RELEASE : undefined;
  ipcMain.handle('setup:scan', async () => { try { const inv = await S.scan({ osRelease }); return { ...S.summary(inv), file: S.paths.INV, prompt: S.prompt() } } catch (e) { return { error: e.message } } });
  ipcMain.handle('setup:ai', () => S.aiState().catch(() => ({ ok: true })));
  // a skill an update brought, as SI starts (offer); the Skills page waits for it
  S.ready = S.offer().catch(e => ({ error: e.message }));
  return S;
}

module.exports = { create, host, NEVER, LATER, denyRules, neverName, SECRETISH };
