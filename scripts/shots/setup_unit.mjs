/* Checks for SI's first look and starter pack (app/setup.js), without Electron:
     node scripts/shots/setup_unit.mjs
   Everything happens in a throwaway home, filled with projects, notes, a vault, and the things SI must never list or
   read: keys, an .env, a browser profile, mail, the agents' sign-ins, a password file and a network mount, each holding
   the same made-up secret. The inventory, the prompt and every file the scan writes are searched for it. Prints one
   line per check and exits 1 if any failed. */
import { createRequire } from 'module';
import { execFile, execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const Setup = require(path.join(ROOT, 'app/setup.js'));

const T = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'si-setup-unit-'));
const HOME = path.join(T, 'home'); fs.mkdirSync(HOME);
const SECRET = 'MADE-UP-SECRET-7Q2X';
const put = (p, t = '', mtime) => { const f = path.join(HOME, p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); if (mtime) fs.utimesSync(f, mtime, mtime); return f };
const env = { HOME, PATH: '/usr/bin:/bin', LANG: 'C.UTF-8', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', XDG_CURRENT_DESKTOP: 'Hyprland', SHELL: '/bin/zsh', XDG_CONFIG_HOME: path.join(HOME, '.config') };
const git = (dir, ...a) => execFileSync('git', ['-C', path.join(HOME, dir), ...a], { env: { ...env, GIT_AUTHOR_NAME: 'Sam', GIT_AUTHOR_EMAIL: 'sam@example.com', GIT_COMMITTER_NAME: 'Sam', GIT_COMMITTER_EMAIL: 'sam@example.com' } });
const run = (cmd, args, o = {}) => new Promise(res => execFile(cmd, args, { timeout: 15000, ...o }, (e, out, err) => res({ code: e ? (e.code ?? 1) : 0, out: String(out || ''), err: String(err || '') })));
let have = new Set(['claude', 'codex', 'git', 'nvim', 'python3', 'node', 'cargo', 'pacman']);
const which = async c => have.has(c);
const fails = []; let n = 0;
const ok = (k, v, seen) => { n++; if (v) console.log('ok  ', k); else { fails.push(k); console.log('FAIL', k, seen === undefined ? '' : JSON.stringify(seen).slice(0, 600)) } };

/* the made-up home */
// projects: two git repositories, a README-only one, one three levels down, one too deep, and one in a skipped folder
put('orbit/README.md', '# orbit\n\nA habit tracker.\n'); put('orbit/package.json', '{}'); put('orbit/tsconfig.json', '{}');
for (let i = 0; i < 6; i++) put(`orbit/src/c${i}.tsx`, 'x'); put('orbit/src/theme.css', 'x');
put('orbit/.env', `STRIPE_KEY=${SECRET}\n`); put('orbit/.env.local', SECRET); put('orbit/certs/dev.pem', SECRET); put('orbit/node_modules/left-pad/README.md', '# dep');
git('orbit', 'init', '-q'); git('orbit', 'add', '-A'); git('orbit', 'commit', '-qm', 'one'); git('orbit', 'commit', '-q', '--allow-empty', '-m', 'two');
put('pixel-garden/Cargo.toml', '[package]'); put('pixel-garden/src/main.rs', 'fn main(){}'); put('pixel-garden/src/physics.rs', '');
git('pixel-garden', 'init', '-q'); git('pixel-garden', 'add', '-A'); git('pixel-garden', 'commit', '-qm', 'start');
// a repository whose config names a program for git to run: the scan must not run it
put('trap/README.md', '# trap'); git('trap', 'init', '-q'); git('trap', 'config', 'core.fsmonitor', `touch ${path.join(T, 'ran')}`); git('trap', 'config', 'core.hooksPath', path.join(T, 'hooks'));
put('code/README.md', '# my code folder'); put('code/tools/cli/README.md', '# a cli'); put('code/tools/cli/main.py', 'print()');
put('code/a/b/c/deep/README.md', '# too deep');
put('Downloads/build/thing/README.md', '# in a build folder');
put('go/pkg/mod/x/README.md', '# a dependency');
// a vault, notes, and notes that must not be listed
put('vault/.obsidian/app.json', '{}'); put('vault/Projects/orbit roadmap.md', '# Roadmap'); put('vault/Daily/2026-12-10.md', 'standup');
put('Documents/README.md', '# my documents'); put('Documents/reading-list.md', '# Reading'); put('Documents/garden-plan.txt', 'beds'); put('Documents/budget.csv', '1,2');
put('Documents/passwords.txt', SECRET); put('Documents/recovery-codes.md', SECRET); put('Documents/vault.kdbx', SECRET);
put('notes/ideas.md', '# Ideas'); put('todo.md', '- milk'); put('id_ed25519', SECRET);
// a documents folder in another language, from user-dirs.dirs
put('.config/user-dirs.dirs', 'XDG_DOCUMENTS_DIR="$HOME/Documenten"\n'); put('Documenten/plan.md', '# plan');
// never listed, never read
put('.ssh/id_ed25519', `-----BEGIN OPENSSH PRIVATE KEY-----\n${SECRET}\n`); put('.ssh/config', 'Host x');
put('.gnupg/private-keys-v1.d/a.key', SECRET); put('.aws/credentials', SECRET); put('.netrc', SECRET);
put('.mozilla/firefox/abcd.default-release/logins.json', SECRET); put('.config/google-chrome/Default/Login Data', SECRET);
put('.thunderbird/x.default/prefs.js', SECRET); put('Mail/inbox/1.eml', SECRET); put('.local/share/keyrings/login.keyring', SECRET);
put('.claude/.credentials.json', SECRET); put('.claude.json', SECRET); put('.codex/auth.json', SECRET); put('.gemini/oauth_creds.json', SECRET);
put('.agents/si/phone.json', SECRET); put('.config/SI/Local Storage/leveldb/1.log', SECRET); put('snap/firefox/common/x', SECRET);
// a network mount inside the home folder (said so by a made-up mounts table)
put('nas/README.md', '# on the network'); put('nas/project/README.md', '# remote');
const MOUNTS = path.join(T, 'mounts'); fs.writeFileSync(MOUNTS, `proc /proc proc rw 0 0\nserver:/x ${path.join(HOME, 'nas')} nfs4 rw 0 0\n`);
// a link that leads out of the home folder
fs.mkdirSync(path.join(T, 'outside', 'secretproj'), { recursive: true }); fs.writeFileSync(path.join(T, 'outside', 'secretproj', 'README.md'), SECRET); fs.symlinkSync(path.join(T, 'outside'), path.join(HOME, 'elsewhere'));
fs.writeFileSync(path.join(T, 'os-release'), 'NAME="Arch Linux"\nPRETTY_NAME="Arch Linux"\n');

/* the starter pack: the real one, from the repository */
const starter = path.join(ROOT, 'starter');
const S = Setup.create({ HOME, run, which, starter, env });

/* first run */
let st = await S.state();
ok('first-run', st.first === true && st.record === null, st);
ok('starter-known', st.starter.total >= 9 && st.starter.missing === st.starter.total && st.starter.agents === true, st.starter);
put('.agents/si/memory/you.md', '# You\n\nHow you work.\n\n');
ok('first-run-heading-only', (await S.state()).first === true);
put('.agents/si/memory/projects/orbit.md', '# orbit\n\n- The tests need --release. (2026-12-01, you told me)\n');
ok('not-first-with-notes', (await S.state()).first === false);
fs.rmSync(path.join(HOME, '.agents/si/memory'), { recursive: true });
await S.record({ choice: 'later', at: Date.now() });
st = await S.state();
ok('not-first-after-not-now', st.first === false && st.record.choice === 'later', st);
ok('state-private', (fs.statSync(S.paths.STATEF).mode & 0o777) === 0o600 && (fs.statSync(S.paths.DIR).mode & 0o777) === 0o700);

/* the scan */
const t0 = Date.now();
const inv = await S.scan({ mounts: MOUNTS, osRelease: path.join(T, 'os-release') });
const took = Date.now() - t0, txt = fs.readFileSync(S.paths.INV, 'utf8');
const P = Object.fromEntries(inv.projects.map(p => [path.relative(HOME, p.path), p]));
ok('inventory-private', (fs.statSync(S.paths.INV).mode & 0o777) === 0o600);
ok('inventory-quick', took < 8000, took);
ok('projects-found', ['orbit', 'pixel-garden', 'code', 'code/tools/cli', 'trap'].every(k => P[k]), Object.keys(P));
ok('projects-skipped', !['code/a/b/c/deep', 'Downloads/build/thing', 'go/pkg/mod/x', 'nas', 'nas/project', 'elsewhere/secretproj', 'orbit/node_modules/left-pad', 'Documents', 'vault'].some(k => P[k]) && !txt.includes('outside'), Object.keys(P));
ok('project-git', P.orbit.git && P.orbit.commits === 2 && /^\d{4}-\d\d-\d\d$/.test(P.orbit.lastCommit) && P.orbit.readme === path.join(HOME, 'orbit/README.md'), P.orbit);
ok('project-languages', P.orbit.languages.includes('TypeScript') && P.orbit.languages.includes('JavaScript') && P['pixel-garden'].languages[0] === 'Rust' && P['code/tools/cli'].languages.includes('Python'), [P.orbit.languages, P['pixel-garden'].languages]);
ok('git-ran-nothing', !fs.existsSync(path.join(T, 'ran')));
const N = inv.notes.map(x => path.relative(HOME, x.path));
ok('notes-found', ['vault/Projects/orbit roadmap.md', 'vault/Daily/2026-12-10.md', 'Documents/reading-list.md', 'Documents/garden-plan.txt', 'notes/ideas.md', 'todo.md', 'Documenten/plan.md', 'Documents/README.md'].every(k => N.includes(k)), N);
// a README in Documents is a note of yours; a project's README is the project's
ok('notes-not-listed', !N.some(k => /passwords|recovery|kdbx|budget|id_ed25519/.test(k) || /^(orbit|code|trap|pixel-garden)\//.test(k)), N);
ok('vault-found', inv.vaults.length === 1 && inv.vaults[0].name === 'vault' && inv.vaults[0].notes === 2, inv.vaults);
ok('system', inv.system.os === 'Arch Linux' && inv.system.desktop === 'Hyprland' && inv.system.shell === 'zsh' && inv.system.editors.join() === 'nvim' && inv.system.agents.join() === 'claude,codex' && inv.system.packageManagers.includes('pacman'), inv.system);
ok('agent-instructions', !('claude' in inv.agentInstructions) && Object.keys(inv.agentInstructions).length === 0, inv.agentInstructions);
// the made-up secret is nowhere, nor any path of a never-read place
const never = ['.ssh', '.gnupg', '.aws', '.netrc', '.mozilla', 'google-chrome', '.thunderbird', 'Mail/', 'keyrings', '.credentials.json', '.claude.json', 'auth.json', 'oauth_creds', 'phone.json', '.config/SI', 'snap/', '.env', 'dev.pem', 'passwords.txt', 'recovery-codes', '.kdbx', 'id_ed25519'];
ok('no-secret-in-inventory', !txt.includes(SECRET) && !never.some(k => txt.includes(k)), never.filter(k => txt.includes(k)));
const pr = S.prompt();
ok('prompt', pr.startsWith(S.HEAD) && pr.includes(S.paths.INV) && /si remember --from "First look"/.test(pr) && /si recall/.test(pr) && !pr.includes(SECRET));

/* caps and limits */
for (let i = 0; i < 80; i++) put(`notes/n${String(i).padStart(2, '0')}.md`, 'x', (Date.now() / 1000) - i * 60);
for (let i = 0; i < 30; i++) put(`many/p${i}/README.md`, '# p');
const capped = await S.scan({ mounts: MOUNTS, write: false, limits: { notes: 10, projects: 12 } });
ok('cap-notes', capped.notes.length === 10 && path.basename(capped.notes[0].path) === 'n00.md', capped.notes.map(x => path.basename(x.path)));
ok('cap-projects', capped.projects.length === 12, capped.projects.length);
const short = await S.scan({ mounts: MOUNTS, write: false, limits: { dirs: 5 } });
ok('cap-folders', short.cut === 'folders' && short.projects.length < 5, [short.cut, short.projects.length]);
const quick = await S.scan({ mounts: MOUNTS, write: false, limits: { seconds: 0 } });
ok('cap-time', quick.cut === 'time', quick.cut);
ok('summary', (() => { const s = S.summary(inv); return s.projects === inv.projects.length && s.notes === inv.notes.length && s.tools > 5 })(), S.summary(inv));

/* never-read names, and the deny rules SI's agent gets */
ok('never-names', ['.env', '.env.production', 'x.pem', 'id_rsa', 'id_github', 'id_ed25519.pub', 'vault.kdbx', 'credentials.json', 'client_secret_123.json'].every(Setup.neverName) && !['id_map.rs', 'env.ts', 'README.md', 'keys.md'].some(Setup.neverName));
ok('secret-names', ['passwords.txt', 'pass.md', 'Recovery codes.md', 'seed phrase.txt', 'api-keys.md', 'my tokens.md'].every(x => Setup.SECRETISH.test(x)) && !['compass.md', 'passport.md', 'reading-list.md', 'ideas.md'].some(x => Setup.SECRETISH.test(x)));
const D = Setup.denyRules();
ok('deny-rules', ['Read(~/.ssh/**)', 'Read(~/.gnupg/**)', 'Read(~/.password-store/**)', 'Read(~/.aws/**)', 'Read(~/.kube/**)', 'Read(~/.docker/**)', 'Read(~/.netrc)', 'Read(~/.mozilla/**)', 'Read(~/.config/google-chrome/**)', 'Read(~/.config/BraveSoftware/**)', 'Read(~/.thunderbird/**)', 'Read(//**/.env)', 'Read(//**/.env.*)', 'Read(//**/*.pem)', 'Read(//**/*.key)', 'Read(//**/id_ed25519)', 'Read(//**/*.kdbx)', 'Read(~/.claude/.credentials.json)', 'Read(~/.codex/auth.json)', 'Read(~/.gemini/oauth_creds.json)', 'Read(~/.config/SI/**)'].every(r => D.includes(r)) && D.every(r => /^Read\((~\/|\/\/\*\*\/)[^()\s]+\)$/.test(r)), D.filter(r => !/^Read\((~\/|\/\/\*\*\/)[^()\s]+\)$/.test(r)));

/* the starter pack */
put('.agents/skills/cold-read/SKILL.md', '---\nname: cold-read\ndescription: my own\n---\nmine\n');
fs.mkdirSync(path.join(HOME, '.claude/skills'), { recursive: true });
put('.codex/AGENTS.md', '# My Codex rules\n\n- Use tabs.\n');
have.add('gemini');
let I = await S.install();
const shared = fs.readdirSync(path.join(HOME, '.agents/skills'));
ok('install-skills', I.skills.length === st.starter.total - 1 && I.kept.join() === 'cold-read' && shared.length === st.starter.total, I);
ok('install-kept-own-skill', fs.readFileSync(path.join(HOME, '.agents/skills/cold-read/SKILL.md'), 'utf8').includes('my own'));
ok('install-agents-md', I.agents === 'added' && fs.readFileSync(path.join(HOME, '.agents/AGENTS.md'), 'utf8') === fs.readFileSync(path.join(starter, 'AGENTS.md'), 'utf8'));
const cl = fs.readdirSync(path.join(HOME, '.claude/skills')), cx = fs.readdirSync(path.join(HOME, '.codex/skills'));
ok('install-links-only-added', !cl.includes('cold-read') && !cx.includes('cold-read') && cl.length === I.skills.length && I.linked.claude === I.skills.length && I.linked.codex === I.skills.length && fs.lstatSync(path.join(HOME, '.claude/skills', I.skills[0])).isSymbolicLink(), [cl, I.linked]);
const CM = fs.readFileSync(path.join(HOME, '.claude/CLAUDE.md'), 'utf8'), CX = fs.readFileSync(path.join(HOME, '.codex/AGENTS.md'), 'utf8');
ok('wire-claude', I.wired.claude === 'added' && /^@~\/\.agents\/AGENTS\.md <!-- si:agents/.test(CM), [I.wired, CM]);
ok('wire-codex-keeps-yours', I.wired.codex === 'added' && CX.startsWith('# My Codex rules\n\n- Use tabs.\n\n') && /~\/\.agents\/AGENTS\.md.*si:agents/.test(CX), CX);
ok('wire-gemini-link', I.wired.gemini === 'linked' && fs.readlinkSync(path.join(HOME, '.gemini/GEMINI.md')) === path.join(HOME, '.agents/AGENTS.md'), I.wired);
// again: nothing changes, nothing doubles
const before = fs.readFileSync(path.join(HOME, '.codex/AGENTS.md'), 'utf8');
I = await S.install();
ok('install-twice', I.skills.length === 0 && I.agents === 'kept' && I.wired.claude === 'had' && I.wired.codex === 'had' && I.wired.gemini === 'had' && fs.readFileSync(path.join(HOME, '.codex/AGENTS.md'), 'utf8') === before && Object.values(I.linked).every(x => x === 0), I);
// an AGENTS.md of yours stays as it is
fs.writeFileSync(path.join(HOME, '.agents/AGENTS.md'), '# mine\n');
fs.rmSync(path.join(HOME, '.agents/skills/skill-keeper'), { recursive: true });
I = await S.install();
ok('install-keeps-your-agents-md', I.agents === 'kept' && fs.readFileSync(path.join(HOME, '.agents/AGENTS.md'), 'utf8') === '# mine\n' && I.skills.join() === 'skill-keeper', I);
// an agent that isn't installed and has no folder is left alone
const H2 = path.join(T, 'home2'); fs.mkdirSync(H2);
const S2 = Setup.create({ HOME: H2, run, which: async c => c === 'claude', starter, env: { ...env, HOME: H2 } });
I = await S2.install();
ok('install-only-what-is-there', I.wired.codex === null && I.wired.gemini === null && !fs.existsSync(path.join(H2, '.codex')) && !fs.existsSync(path.join(H2, '.gemini')) && I.linked.claude === I.skills.length && !('codex' in I.linked), I);
const S3 = Setup.create({ HOME: H2, run, which, starter: path.join(T, 'no-starter'), env });
ok('install-no-pack', !!(await S3.install()).error);

/* a skill that came to the pack after the first look (LATER): once, as SI starts, never over a skill of the same name,
   and not again after you delete it */
const NEW = 'ask-another-agent';
ok('later-in-the-pack', (Setup.LATER || []).includes(NEW) && fs.existsSync(path.join(starter, 'skills', NEW, 'SKILL.md')), Setup.LATER);
ok('update-offer', typeof S.offer === 'function');
if (typeof S.offer === 'function') {
  const home = k => { const h = path.join(T, 'upd-' + k); fs.mkdirSync(path.join(h, '.claude'), { recursive: true }); fs.mkdirSync(path.join(h, '.codex'), { recursive: true }); return h };
  const mk = h => Setup.create({ HOME: h, run, which: async c => c === 'claude' || c === 'codex', starter, env: { ...env, HOME: h } });
  const stOf = h => { try { return JSON.parse(fs.readFileSync(path.join(h, '.agents/si/setup/state.json'), 'utf8')) } catch { return null } };
  const putIn = (h, p, t) => { const f = path.join(h, p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t) };
  const skill = h => path.join(h, '.agents/skills', NEW);
  const links = h => ['.claude/skills', '.codex/skills'].map(d => { try { return fs.readlinkSync(path.join(h, d, NEW)) } catch { return null } });
  // an SI that took its first look before the skill existed
  const h1 = home('older'); putIn(h1, '.agents/si/setup/state.json', JSON.stringify({ v: 1, choice: 'look', starter: true, sent: true }));
  putIn(h1, '.agents/skills/pick-up-work/SKILL.md', 'one of the pack');
  let o = await mk(h1).offer();
  ok('update-adds-once', JSON.stringify(o.added) === JSON.stringify([NEW]) && fs.readFileSync(path.join(skill(h1), 'SKILL.md'), 'utf8') === fs.readFileSync(path.join(starter, 'skills', NEW, 'SKILL.md'), 'utf8'), o);
  ok('update-links', links(h1).every(l => l === skill(h1)) && o.linked.claude === 1 && o.linked.codex === 1, [links(h1), o.linked]);
  ok('update-recorded', (stOf(h1).offered || []).includes(NEW) && stOf(h1).choice === 'look' && stOf(h1).sent === true, stOf(h1));
  ok('update-leaves-the-rest', !fs.existsSync(path.join(h1, '.agents/skills/cold-read')) && fs.readFileSync(path.join(h1, '.agents/skills/pick-up-work/SKILL.md'), 'utf8') === 'one of the pack');
  o = await mk(h1).offer();
  ok('update-not-twice', o.added.length === 0 && o.kept.length === 0, o);
  fs.rmSync(skill(h1), { recursive: true }); for (const d of ['.claude/skills', '.codex/skills']) fs.rmSync(path.join(h1, d, NEW));
  o = await mk(h1).offer();
  ok('update-deleted-stays-deleted', o.added.length === 0 && !fs.existsSync(skill(h1)) && links(h1).every(l => l === null), o);
  // a skill of your own by that name
  const h2 = home('own'); putIn(h2, '.agents/si/setup/state.json', JSON.stringify({ v: 1, choice: 'later' }));
  putIn(h2, `.agents/skills/${NEW}/SKILL.md`, 'my own'); fs.mkdirSync(path.join(h2, '.claude/skills'), { recursive: true }); fs.symlinkSync('/nowhere', path.join(h2, '.claude/skills', NEW));
  o = await mk(h2).offer();
  ok('update-never-over-yours', o.added.length === 0 && o.kept.join() === NEW && fs.readFileSync(path.join(skill(h2), 'SKILL.md'), 'utf8') === 'my own' && fs.readlinkSync(path.join(h2, '.claude/skills', NEW)) === '/nowhere' && !fs.existsSync(path.join(h2, '.codex/skills', NEW)), [o, links(h2)]);
  ok('update-yours-recorded', (stOf(h2).offered || []).includes(NEW));
  // notes from before SI had a first look: an existing install too
  const h3 = home('notes'); putIn(h3, '.agents/si/memory/you.md', '# You\n\n- Uses Arch\n');
  o = await mk(h3).offer();
  ok('update-notes-no-record', o.added.join() === NEW && stOf(h3).offered.includes(NEW), o);
  // a new computer: the first look offers the pack, with the skill in it, and the update offers nothing
  const h4 = home('fresh');
  o = await mk(h4).offer();
  ok('fresh-waits-for-first-look', o.added.length === 0 && !fs.existsSync(skill(h4)) && stOf(h4) === null, o);
  await mk(h4).record({ choice: 'offer' });
  ok('first-look-counts-as-offered', (stOf(h4).offered || []).includes(NEW), stOf(h4));
  await mk(h4).record({ choice: 'later' });
  o = await mk(h4).offer();
  ok('not-now-means-not', o.added.length === 0 && !fs.existsSync(skill(h4)), o);
  const pack = (await mk(h4).state()).starter;
  ok('first-look-pack-has-it', pack.add.includes(NEW), pack);
  const I4 = await mk(h4).install();
  ok('look-around-adds-it', I4.skills.includes(NEW) && links(h4).every(l => l === skill(h4)), I4);
  // an older SI's first look still asking: the pack it offers comes first
  const h5 = home('asking'); putIn(h5, '.agents/si/setup/state.json', JSON.stringify({ v: 1, choice: 'offer' }));
  o = await mk(h5).offer();
  ok('open-question-waits', o.added.length === 0 && !fs.existsSync(skill(h5)) && !(stOf(h5).offered || []).length, o);
}

/* signed in or not: what Claude Code's own auth status says */
const fake = (out, code = 0) => async () => ({ code, out, err: '' });
const A = o => Setup.create({ HOME, run: o.run, which: async c => o.has !== false, starter, env });
ok('ai-missing', (await A({ has: false, run: fake('') }).aiState()).why === 'missing');
ok('ai-signed-out', (await A({ run: fake('{"loggedIn": false}', 1) }).aiState()).why === 'signed-out');
ok('ai-signed-out-text', (await A({ run: fake('Not logged in. Run claude auth login', 1) }).aiState()).why === 'signed-out');
ok('ai-ok', (await A({ run: fake('{"loggedIn": true, "authMethod": "claude.ai"}') }).aiState()).ok === true);

fs.rmSync(T, { recursive: true, force: true });
console.log(`${n - fails.length} of ${n} passed${fails.length ? '; failed: ' + fails.join(', ') : ''}`);
process.exit(fails.length ? 1 : 0);
