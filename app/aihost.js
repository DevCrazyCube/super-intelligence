// The main process's side of AIs (app/ais.js): keys kept with safeStorage in userData, the agents' own sign-in
// commands, the network, and the page's requests. main.js asks it for the command line of a session on an AI.
//
// Adding, changing and removing keys, looking for servers on this computer and opening a key page answer only the
// window itself: a phone (app/remote.js) may list AIs and start a session on one, nothing more. A test run (SI_SHOT)
// reaches providers and servers only through SI_AI_STUB, and opens no browser.
const os = require('os');
const path = require('path');
const { app, ipcMain, shell, safeStorage } = require('electron');
const AIs = require('./ais');

module.exports = function host({ HOME, run, which, tenv, getWin }) {
  const test = !!process.env.SI_SHOT;
  const safe = {
    available: () => safeStorage.isEncryptionAvailable(),
    backend: () => typeof safeStorage.getSelectedStorageBackend === 'function' ? safeStorage.getSelectedStorageBackend() : 'unknown',
    encrypt: s => safeStorage.encryptString(s),
    decrypt: b => safeStorage.decryptString(b),
  };
  // the agents' sign-in checks see the sign-in they keep, not a key that happens to be in SI's own environment
  const env = () => { const e = tenv(); for (const k of ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'ANTHROPIC_BASE_URL', 'CLAUDE_CODE_OAUTH_TOKEN', 'OPENAI_API_KEY', 'CODEX_API_KEY']) delete e[k]; return e };
  const runDir = process.env.SI_AI_RUN || path.join(process.env.XDG_RUNTIME_DIR || os.tmpdir(), `si-ai-${process.getuid()}`);
  const ais = AIs.create({
    dir: app.getPath('userData'), safe, home: HOME, fetch: globalThis.fetch,
    exec: (c, a) => run(c, a, { cwd: HOME, env: env(), timeout: 10000 }),
    which: async () => ({ claude: await which('claude'), codex: await which('codex'), gemini: await which('gemini') }),
    runDir, airun: path.join(__dirname, 'airun.py'), python: process.env.SI_PYTHON || '/usr/bin/python3',
    stub: process.env.SI_AI_STUB || null, test,
  });
  // only the window: not a phone, and not SI's desktop windows
  const desk = e => { const w = getWin(); return !!(e && !e.remote && w && !w.isDestroyed() && e.sender === w.webContents) };
  const only = f => async (e, ...a) => desk(e) ? f(...a) : { error: 'That can only be done on the computer itself.' };

  ipcMain.handle('ai:list', () => ais.list());
  ipcMain.handle('ai:subs', (_e, fresh) => ais.subs(!!fresh));
  ipcMain.handle('ai:add', only(o => ais.add(o)));
  ipcMain.handle('ai:key', only((id, key) => ais.changeKey(id, key)));
  ipcMain.handle('ai:remove', only(id => ais.remove(id)));
  ipcMain.handle('ai:local', only(() => ais.found()));
  ipcMain.handle('ai:probe', only(u => ais.probe(u)));
  ipcMain.handle('ai:open', only(async id => {
    const u = ais.keyPage(id);
    if (!u) return { error: 'SI doesn’t know where to get that key.' };
    if (test) return { ok: true, test: true };
    await shell.openExternal(u); return { ok: true };
  }));
  app.on('before-quit', () => ais.clear());
  return { launch: (ref, args) => ais.launch(ref, args) };
};
