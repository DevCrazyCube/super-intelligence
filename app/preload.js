// The bridge between SI's interface and the machine. Everything goes through ipc to main.js.
const { contextBridge, ipcRenderer, webUtils } = require('electron');
const inv = (c, ...a) => ipcRenderer.invoke(c, ...a);
const info = ipcRenderer.sendSync('si:info');
contextBridge.exposeInMainWorld('si', {
  home: info.home, version: info.version, host: info.host,
  list: p => inv('fs:list', p),
  readText: (p, max) => inv('fs:readText', p, max),
  readImage: p => inv('fs:image', p),
  writeText: (p, t) => inv('fs:writeText', p, t),
  move: (paths, dest, copy) => inv('fs:move', paths, dest, copy),
  rename: (p, name) => inv('fs:rename', p, name),
  create: (p, dir) => inv('fs:create', p, dir),
  trash: paths => inv('fs:trash', paths),
  trashList: () => inv('trash:list'),
  trashRestore: ids => inv('trash:restore', ids),
  trashEmpty: () => inv('trash:empty'),
  openPath: p => inv('fs:open', p),
  pathFor: f => { try { return webUtils.getPathForFile(f) } catch { return null } },
  projects: () => inv('projects'),
  gitDiff: cwd => inv('git:diff', cwd),
  worktree: (repo, branch, dir) => inv('git:worktree', repo, branch, dir),
  which: () => inv('which'),
  skills: () => inv('skills'),
  linkSkills: tool => inv('skills:link', tool),
  toggleSkill: (name, tool, on) => inv('skills:toggle', name, tool, on),
  skillCreate: o => inv('skills:create', o),
  skillScan: src => inv('skills:scan', src),
  skillInstall: (token, rels, tools) => inv('skills:install', token, rels, tools),
  skillForget: token => inv('skills:forget', token),
  skillRemove: name => inv('skills:remove', name),
  // SI's memory: notes about you and each project, in ~/.agents/si/memory
  memory: {
    list: () => inv('memory'), add: (p, x) => inv('memory:add', p, x), edit: (p, k, raw, x) => inv('memory:edit', p, k, raw, x),
    remove: (p, k, raw) => inv('memory:remove', p, k, raw), restore: (p, k, raw, u) => inv('memory:restore', p, k, raw, u), share: on => inv('memory:share', on),
    onChange: cb => ipcRenderer.on('memory:changed', () => cb()),
  },
  pickFolder: () => inv('pickFolder'),
  history: () => inv('history'),
  tmuxSessions: () => inv('tmux:sessions'),
  look: () => inv('look'),
  onLook: cb => ipcRenderer.on('look', (_e, l) => cb(l)),
  tmuxList: () => inv('tmux:list'),
  tmux: {
    start: o => inv('tmux:start', o), send: (name, text, o) => inv('tmux:send', name, text, o), peek: (name, text) => inv('tmux:peek', name, text),
    keys: (name, key) => inv('tmux:keys', name, key), scroll: (name, n) => inv('tmux:scroll', name, n),
    kill: name => inv('tmux:kill', name), choose: (name, i, label) => inv('tmux:choose', name, i, label), info: () => inv('tmux:info'), watch: list => ipcRenderer.send('tmux:watch', list),
    onState: cb => ipcRenderer.on('tmux:state', (_e, st) => cb(st)),
  },
  transcript: (agent, cwd, since, sid, have, file, qsince) => inv('transcript', agent, cwd, since, sid, have, file, qsince),
  // the Browser tab: a page in a view of its own over the tab's area, and the pages agents open (browser.js, pages.js)
  web: {
    open: (id, url, root, again) => inv('web:open', id, url, root, again), nav: (id, act) => inv('web:nav', id, act), reload: (id, url) => inv('web:reload', id, url),
    external: (id, url) => inv('web:external', id, url), close: id => inv('web:close', id), focused: () => inv('web:focused'),
    place: list => ipcRenderer.send('web:place', list), watch: list => ipcRenderer.send('pages:watch', list),
    onState: cb => ipcRenderer.on('web:state', (_e, id, st) => cb(id, st)), onFound: cb => ipcRenderer.on('web:found', (_e, id, p) => cb(id, p)),
  },
  sessions: { load: () => inv('sessions:load'), save: list => inv('sessions:save', list), onChange: cb => ipcRenderer.on('sessions:changed', (_e, d) => cb(d)) },
  // SI on your phone: pairing one, pings to it, and keeping this computer awake for it
  phone: {
    get: () => inv('phone:get'), set: o => inv('phone:set', o), pair: () => inv('phone:pair'), stop: () => inv('phone:stop'),
    remove: id => inv('phone:remove', id), test: () => inv('phone:test'), ping: id => ipcRenderer.send('phone:ping', id),
    onPaired: cb => ipcRenderer.on('phone:paired', (_e, p) => cb(p)),
  },
  // updates: whether a newer SI is out, and installing it (app/update.js); a phone may only read
  update: {
    get: () => inv('update:get'), check: () => inv('update:check'), install: () => inv('update:install'), open: () => inv('update:open'),
    onState: cb => ipcRenderer.on('update:state', (_e, s) => cb(s)),
  },
  // connectors every agent gets, and sessions on a schedule (app/autohost.js)
  conn: {
    list: () => inv('conn:list'), add: (spec, agents) => inv('conn:add', spec, agents), set: (n, ag, on) => inv('conn:set', n, ag, on), remove: n => inv('conn:remove', n),
    signIn: (n, ag) => inv('conn:signin', n, ag), cancel: (n, ag) => inv('conn:cancel', n, ag), geminiSigned: n => inv('conn:gemini', n), open: url => inv('conn:open', url),
    onSignIn: cb => ipcRenderer.on('conn:signin', (_e, ev) => cb(ev)),
  },
  // the ways to a model: each agent's own sign-in, API keys, and servers on this computer (app/aihost.js). A key goes
  // to the main process once, when it's added or changed; what comes back has only its last four characters
  ai: {
    list: () => inv('ai:list'), subs: fresh => inv('ai:subs', fresh), add: o => inv('ai:add', o), key: (id, key) => inv('ai:key', id, key), remove: id => inv('ai:remove', id),
    local: () => inv('ai:local'), probe: url => inv('ai:probe', url), open: id => inv('ai:open', id),
  },
  auto: {
    list: () => inv('auto:list'), save: o => inv('auto:save', o), on: (n, on) => inv('auto:on', n, on), remove: n => inv('auto:delete', n), run: n => inv('auto:run', n), done: (n, slot) => inv('auto:done', n, slot),
    onChange: cb => ipcRenderer.on('auto:changed', () => cb()), onOpen: cb => ipcRenderer.on('auto:open', (_e, k) => cb(k)), onNotified: cb => ipcRenderer.on('auto:notified', (_e, n) => cb(n)),
  },
  // SI's first look and its starter pack (app/setup.js)
  setup: { state: () => inv('setup:state'), record: o => inv('setup:record', o), install: () => inv('setup:install'), scan: () => inv('setup:scan'), ai: () => inv('setup:ai') },
  // SI, the main agent: its workspace, and the control socket it (and sictl) talk to
  mainPrep: sid => inv('main:prep', sid),
  onCtl: cb => ipcRenderer.on('ctl:req', async (_e, id, q) => { let r; try { r = await cb(q) } catch (e) { r = { error: String(e && e.message || e) } } ipcRenderer.send('ctl:res', id, r === undefined ? { ok: true } : r) }),
  // SI, the mascot: out on the desktop, and the cursor while it's outside the window
  buddy: on => inv('buddy', on),
  onBuddyBack: cb => ipcRenderer.on('buddy:back', () => cb()),
  // the desktop popup asks SI through this window, and shows the conversation it sends back
  onSpot: h => { ipcRenderer.on('spot:ask', (_e, q, f) => h.ask(q, f)); ipcRenderer.on('spot:act', (_e, a, v) => h.act(a, v)); ipcRenderer.on('spot:pull', () => h.pull()); ipcRenderer.on('spot:opened', () => h.opened()) },
  savePaste: (bytes, type) => inv('paste:save', bytes, type),
  saveFile: (bytes, name) => inv('paste:file', bytes, name),
  spotThread: d => ipcRenderer.send('spot:thread', d),
  lookTheme: th => ipcRenderer.send('look:theme', th),
  onCursor: cb => ipcRenderer.on('cursor', (_e, x, y) => cb(x, y)),
  pointerOut: out => ipcRenderer.send('pointer:out', !!out),
  pty: {
    spawn: o => inv('pty:spawn', o),
    write: (id, d) => ipcRenderer.send('pty:write', id, d),
    resize: (id, c, r) => ipcRenderer.send('pty:resize', id, c, r),
    kill: (id, endTmux) => inv('pty:kill', id, endTmux),
    onData: cb => ipcRenderer.on('pty:data', (_e, id, d) => cb(id, d)),
    onExit: cb => ipcRenderer.on('pty:exit', (_e, id, code) => cb(id, code)),
  },
});
