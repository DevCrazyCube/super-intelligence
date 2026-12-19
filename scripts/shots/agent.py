#!/usr/bin/env python3
"""A stand-in for an agent CLI, for the README's pictures. It never calls a real agent.

    agent.py idle <name> [args]   waits, and echoes what SI types into it. Like a busy agent it queues each message
                                  and takes it in a few seconds later, writing it to the conversation's transcript
                                  the way Claude Code (a queued_command) or Codex (a user message) does
                                  A Claude Code whose first message asks for the morning briefing writes one; one
                                  asked for SI's first look takes it (first_look), and says so in $SI_CALLS
                                  A line "::page <step> [session id]" acts out an agent opening pages instead (pages)
    agent.py menu <spec.json>     draws a permission menu: arrow keys move, Enter picks; a yes carries on with the
                                  turns in the spec's "then", added to the conversation a moment apart
    agent.py tui <name> [args]    draws Claude Code's or Codex's terminal where SI's chat meets it, for the chat's
                                  checks (scripts/shots/chatsend.js); see Tui. clis.py starts it in a folder that has
                                  a .standin.json
"""
import json, os, re, select, shlex, subprocess, sys, termios, threading, time, tty, uuid

TAKE_IN = 5  # seconds a message waits in the queue
FIRST_LOOK = 'First look at this computer.'  # how SI's first look begins (app/setup.js)
SICTL = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), 'app', 'sictl.py')

def record(o):
    f = os.environ.get('SI_CALLS')
    if f:
        with open(f, 'a') as out: out.write(json.dumps({**o, 't': time.time()}) + '\n')

def rows(path, tag='b'):
    """Writing a Claude Code conversation: put(rows), and tool(n, name, input, result) for a tool call and its result."""
    sid, n = os.path.basename(path)[:-6], [0]
    def row(kind, content):
        n[0] += 1
        return {'type': kind, 'uuid': f'{sid[:8]}-b{n[0]}', 'sessionId': sid, 'cwd': os.getcwd(), 'timestamp': time.strftime('%Y-%m-%dT%H:%M:%S.000Z', time.gmtime()), 'message': {'role': kind, 'content': content}}
    def put(*rs):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, 'a') as f:
            for r in rs: f.write(json.dumps(r) + '\n')
    def tool(i, name, inp, result, pause=0.4):
        put(row('assistant', [{'type': 'tool_use', 'id': f'toolu_{tag}{i}', 'name': name, 'input': inp}]), row('user', [{'type': 'tool_result', 'tool_use_id': f'toolu_{tag}{i}', 'content': result}]))
        time.sleep(pause)
    return row, put, tool

def transcript(name, args):
    """The conversation this stand-in belongs to: the session id SI passed, or else the newest one in this folder."""
    home, cwd = os.path.expanduser('~'), os.getcwd()
    if name == 'claude':
        d = os.path.join(home, '.claude/projects', re.sub(r'[^a-zA-Z0-9]', '-', cwd))
        sid = next((args[i + 1] for i, a in enumerate(args[:-1]) if a in ('--session-id', '--resume', '-r')), None)
        if sid: return os.path.join(d, sid + '.jsonl')
        fs = [os.path.join(d, f) for f in os.listdir(d) if f.endswith('.jsonl')] if os.path.isdir(d) else []
        return max(fs, key=os.path.getmtime) if fs else None
    if name == 'codex':
        best = None
        for root, _, files in os.walk(os.path.join(home, '.codex/sessions')):
            for f in files:
                p = os.path.join(root, f)
                try: meta = json.loads(open(p).readline()).get('payload', {})
                except Exception: continue
                if meta.get('cwd') == cwd and (best is None or os.path.getmtime(p) > os.path.getmtime(best)): best = p
        return best
    return None

def take_in(name, path, text):
    stamp = time.strftime('%Y-%m-%dT%H:%M:%S.000Z', time.gmtime())
    if name == 'claude':
        row = {'type': 'attachment', 'isSidechain': False, 'timestamp': stamp,
               'attachment': {'type': 'queued_command', 'prompt': text, 'commandMode': 'prompt', 'origin': {'kind': 'human'}, 'humanTurn': True}}
    else:
        row = {'timestamp': stamp, 'type': 'response_item', 'payload': {'type': 'message', 'role': 'user', 'content': [{'type': 'input_text', 'text': text}]}}
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'a') as f: f.write(json.dumps(row) + '\n')
    print(f'> {text}', flush=True)

def status():
    """The sessions, from SI's control socket, as si status gives them to the real agent. None when SI isn't running."""
    import socket
    s = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM); s.settimeout(10)
    try:
        s.connect(os.environ.get('SI_CTL', '')); s.sendall(b'{"cmd":"status"}\n'); buf = b''
        while True:
            d = s.recv(65536)
            if not d: break
            buf += d
        return json.loads(buf.decode()).get('sessions')
    except (OSError, ValueError):
        return None
    finally:
        s.close()

def briefing(path, prompt):
    """A morning briefing the way SI's agent writes one: it reads the sessions with si status (and, here, makes up what
    Sentry, GitHub and the calendar said), then answers with a tag at the end of each line there's something to do about."""
    row, put, tool = rows(path)
    put(row('user', prompt)); time.sleep(0.6)
    st = [x for x in (status() or []) if x.get('title') != 'Morning briefing']
    tool(1, 'Bash', {'command': 'si status', 'description': 'See every session'}, f'{len(st)} sessions')
    tool(2, 'mcp__sentry__search_issues', {'query': 'is:unresolved firstSeen:-24h'}, '1 new issue')
    tool(3, 'mcp__github__list_workflow_runs', {'branch': 'main', 'status': 'failure'}, '1 failed run')
    tool(4, 'mcp__claude_ai_Google_Calendar__list_events', {'timeMin': 'today'}, '2 events')
    need = [x for x in st if x.get('waiting')]
    out = ['Morning. One thing needs you first:' if len(need) == 1 else 'Morning. Here is what needs you first:']
    out += [f"**{x['title']}** in {x['project']} is waiting on you: {x['waiting'][0].lower() + x['waiting'][1:]}. [open: {x['id']}]" for x in need]
    out += [f"**{x['title']}** is ready for you to review. [review: {x['id']}]" for x in st if x.get('state') == 'Ready to review']
    out += ['New overnight in pixel-garden: `TypeError: seed is undefined`, 41 events from 12 users. [fix: pixel-garden | Fix the TypeError: seed is undefined that Sentry reports in the garden generator]',
            'CI failed on main in orbit: two date helper tests. [fix: orbit | Fix the two failing date helper tests on main]',
            'Today: design review at 10:00, and the dentist at 14:30.',
            "I couldn't read your mail: Gmail isn't connected for Claude Code."]
    put(row('assistant', [{'type': 'text', 'text': '\n'.join(out)}]))
    print('\n'.join(out), flush=True)

def first_look(path, prompt):
    """SI's first look, the way its agent takes one: it reads the list SI made of what's on the computer, recalls what it
    knows, reads the READMEs and notes the list names (those and nothing else), keeps what it learned with the real
    si remember, and answers. What it was asked goes into $SI_CALLS, so the checks can see it."""
    record({'cmd': 'first-look', 'prompt': prompt})
    row, put, tool = rows(path, 'f')
    put(row('user', prompt)); time.sleep(0.8)
    m = re.search(r'Read (\S+inventory\.json)', prompt)
    inv = json.load(open(m.group(1)))
    k = [0]
    def step(name, inp, result):
        k[0] += 1; tool(k[0], name, inp, result, 0.3)
    step('Read', {'file_path': m.group(1)}, f"{len(inv['projects'])} projects, {len(inv['notes'])} notes")
    si = lambda *a: subprocess.run([sys.executable, '-I', SICTL, *a], capture_output=True, text=True)
    step('Bash', {'command': 'si recall', 'description': 'What SI already knows'}, si('recall').stdout)
    for p in inv['projects'][:4]:
        if p.get('readme'): step('Read', {'file_path': p['readme']}, ''.join(open(p['readme']).readlines()[:150]))
    for nt in inv['notes'][:3]: step('Read', {'file_path': nt['path']}, ''.join(open(nt['path']).readlines()[:150]))
    and_ = lambda L: ', '.join(L[:-1]) + ' and ' + L[-1] if len(L) > 1 else (L[0] if L else '')
    s, facts, langs = inv['system'], [], {}
    for p in inv['projects']:
        for i, l in enumerate(p.get('languages', [])[:3]): langs[l] = langs.get(l, 0) + 3 - i
    top = sorted(langs, key=lambda l: -langs[l])[:3]
    if s.get('os'): facts.append((None, f"Works on {s['os']}{' with ' + s['desktop'] if s.get('desktop') else ''}, in {s.get('shell') or 'the shell'}."))
    if top: facts.append((None, f'Writes mostly {and_(top)}.'))
    if s.get('editors'): facts.append((None, f"Edits code in {and_(s['editors'])}."))
    if inv.get('vaults'): facts.append((None, f"Keeps notes in an Obsidian vault in ~/{os.path.relpath(inv['vaults'][0]['path'], inv['home'])}."))
    for p in inv['projects'][:4]:
        name = os.path.basename(p['path'])
        if not p.get('readme'): continue
        lines = [l.strip() for l in open(p['readme']).read().split('\n')]
        what = next((l for l in lines if l and not l.startswith(('#', '!', '[', '|', '`', '-', '<'))), '')
        if what: facts.append((name, what.split('. ')[0].rstrip('.') + '.'))
        if p.get('languages'): facts.append((name, f"Written in {and_(p['languages'][:3])}."))
    kept = 0
    for proj, fact in facts:
        a = (['--project', proj] if proj else []) + ['--from', 'First look', fact]
        r = si('remember', *a); kept += r.returncode == 0
        step('Bash', {'command': 'si remember ' + ' '.join(shlex.quote(x) for x in a), 'description': 'Keep what I learned'}, (r.stdout or r.stderr).strip())
    names = [os.path.basename(p['path']) for p in inv['projects'][:4]]
    say = (f"You build {and_(names)} here, mostly in {and_(top) or 'a few languages'}, on {s.get('os') or 'Linux'}.\n\n"
           f"I kept {kept} notes: about you, and what each project is and what it's written in. They're all on the Memory page, to change or delete.")
    put(row('assistant', [{'type': 'text', 'text': say}]))
    print(say, flush=True)


class Pages:
    """An agent opening pages, for the Browser tab's checks (scripts/shots/browser.js): a Claude Doc it writes and then
    edits, an HTML artifact it publishes and then changes, a dev server, and an HTML file in its folder. The pages are
    served here on 127.0.0.1, where the transcript's results point (a real one points at claude.ai). The doc's page
    fills itself in as the doc grows, the way a Claude Doc does; the artifact's page is a new version each time, which
    shows only when it's loaded again. What the pages were asked and what they found goes to ~/.pages.json."""
    def __init__(self, name):
        import http.server
        self.name, self.n, self.doc, self.ver, self.log = name, 0, 1, 1, {'hits': {}, 'probe': []}
        me = self
        class H(http.server.BaseHTTPRequestHandler):
            def log_message(self, *a): pass
            def do_GET(self):
                path, _, q = self.path.partition('?')
                me.log['hits'][path] = me.log['hits'].get(path, 0) + 1
                if path == '/probe': me.log['probe'].append(q)
                body, kind, extra = me.page(path)
                me.save()
                self.send_response(200 if body is not None else 404)
                self.send_header('Content-Type', kind); self.send_header('Cache-Control', 'no-store')
                for k, v in extra: self.send_header(k, v)
                self.end_headers(); self.wfile.write((body or 'Not here').encode())
        self.srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), H)
        self.base = f'http://127.0.0.1:{self.srv.server_address[1]}'
        threading.Thread(target=self.srv.serve_forever, daemon=True).start()

    def save(self):
        f = os.path.expanduser('~/.pages.json')
        open(f + '.tmp', 'w').write(json.dumps({**self.log, 'base': self.base, 'doc': self.doc, 'ver': self.ver})); os.replace(f + '.tmp', f)

    # what the page itself can reach, reported back: it should have none of SI's or Node's, and every permission refused
    PROBE = """<script>(async()=>{const q=new URLSearchParams({si:typeof window.si,req:typeof require,proc:typeof process,top:String(window.top===window)});
try{q.set('notify',await Notification.requestPermission())}catch(e){q.set('notify','error')}
try{await navigator.mediaDevices.getUserMedia({video:true});q.set('camera','granted')}catch(e){q.set('camera',e.name)}
try{await navigator.clipboard.readText();q.set('clip','read')}catch(e){q.set('clip',e.name)}
fetch('/probe?'+q)})()</script>"""
    CSS = """<style>:root{color-scheme:light}body{margin:0;font:500 15px/1.6 system-ui,sans-serif;color:#1d1b22;background:#fff}
main{max-width:680px;margin:0 auto;padding:44px 32px}h1{font-size:28px;line-height:1.2;margin:0 0 6px;font-weight:700}
.by{color:#76717f;font-size:13.5px;margin:0 0 28px}h2{font-size:17px;margin:28px 0 6px}p,li{color:#3a3642}
.new{animation:in .6s ease-out}@keyframes in{from{background:#efe9ff}to{background:transparent}}</style>"""
    SECTIONS = [
        ('Goal', 'Settings gets a theme switch: Light, Dark, or the system’s. It applies at once and stays across restarts.'),
        ('What changes', '<ul><li>A <code>theme</code> setting next to the others in <code>settings.ts</code></li><li>Colours move to CSS variables, one set per theme</li><li>The chart colours get a dark set with the same contrast</li></ul>'),
        ('Tests', 'One for each theme’s colours, one that the choice survives a restart, and a contrast check on every text colour.'),
        ('Open questions', 'Should the map tiles go dark too? They come from a server that only has a light style.'),
    ]

    def page(self, path):
        if path.startswith('/doc/') and path.endswith('.json'):
            return json.dumps({'n': self.doc}), 'application/json', []
        if path.startswith('/doc/'):
            # a Claude Doc updates itself: this page asks for the doc's sections every moment and adds the new ones
            return f"""<!doctype html><title>Dark mode plan</title>{self.CSS}<main><h1>Dark mode plan</h1><p class="by">A plan for orbit’s Settings</p><div id="d"></div></main>
<script>const S={json.dumps(self.SECTIONS)};let had=0;async function tick(){{try{{const r=await fetch(location.pathname+'.json');const j=await r.json();
const d=document.getElementById('d');for(let i=had;i<Math.min(j.n,S.length);i++){{const s=document.createElement('section');s.className=had?'new':'';s.innerHTML='<h2>'+S[i][0]+'</h2><p>'+S[i][1]+'</p>';d.append(s)}}had=Math.max(had,Math.min(j.n,S.length))}}catch(e){{}}setTimeout(tick,700)}}tick()</script>{self.PROBE}""", 'text/html; charset=utf-8', []
        if path.startswith('/artifact/'):
            v, dark = self.ver, self.ver > 1
            bg, card, ink, sub, line, acc = ('#16141b', '#211e29', '#ece9f3', '#a29dad', '#2e2a38', '#ab97ff') if dark else ('#f6f5f9', '#ffffff', '#1d1b22', '#76717f', '#e4e1ea', '#6a4fd3')
            seg = ''.join(f'<span class="{"on" if k == ("Dark" if dark else "Light") else ""}">{k}</span>' for k in ('Light', 'Dark', 'System'))
            return f"""<!doctype html><title>Settings preview</title><style>body{{margin:0;min-height:100vh;display:grid;place-items:center;background:{bg};color:{ink};font:500 15px/1.5 system-ui,sans-serif}}
.c{{width:420px;background:{card};border:1px solid {line};border-radius:14px;padding:22px 24px}}h1{{font-size:18px;margin:0 0 16px}}.r{{display:flex;align-items:center;justify-content:space-between;padding:12px 0;border-top:1px solid {line}}}
.r small{{display:block;color:{sub};font-size:13px}}.seg{{display:flex;gap:2px;padding:2px;border:1px solid {line};border-radius:8px}}.seg span{{padding:3px 10px;border-radius:6px;font-size:13px;color:{sub}}}.seg .on{{background:{acc};color:#fff}}
.t{{width:34px;height:20px;border-radius:10px;background:{acc};position:relative}}.t:after{{content:'';position:absolute;right:3px;top:3px;width:14px;height:14px;border-radius:50%;background:#fff}}.v{{margin-top:14px;color:{sub};font-size:12.5px}}</style>
<div class="c"><h1>Settings</h1><div class="r"><div>Theme<small>How orbit looks</small></div><div class="seg">{seg}</div></div><div class="r"><div>Show the orbit trails<small>Lines behind each planet</small></div><div class="t"></div></div><p class="v">Version {v}</p></div>{self.PROBE}""", 'text/html; charset=utf-8', []
        if path.startswith('/dev'):
            return f"""<!doctype html><title>orbit</title>{self.CSS}<main><h1>orbit</h1><p class="by">The dev server, on this computer</p><p>Three planets, and the trails behind them.</p></main>""", 'text/html; charset=utf-8', []
        if path == '/download':
            return 'a,b\n1,2\n', 'text/csv; charset=utf-8', [('Content-Disposition', 'attachment; filename="report.csv"')]
        if path == '/probe' or path == '/favicon.ico':
            return '', 'text/plain', []
        return None, 'text/plain', []

    def act(self, step, sid):
        """One step, as transcript rows and the agent's screen."""
        cwd = os.getcwd()
        if self.name != 'claude':
            if step == 'dev': print(f'  VITE ready in 312 ms\n\n  ➜  Local:   {self.base}/dev/\n', flush=True)
            return
        path = os.path.join(os.path.expanduser('~/.claude/projects'), re.sub(r'[^a-zA-Z0-9]', '-', cwd), sid + '.jsonl')
        def row(kind, content):
            self.n += 1
            return {'type': kind, 'uuid': f'{sid[:8]}-p{self.n}', 'sessionId': sid, 'cwd': cwd, 'timestamp': time.strftime('%Y-%m-%dT%H:%M:%S.000Z', time.gmtime()), 'message': {'role': kind, 'content': content}}
        def put(*rows):
            with open(path, 'a') as f:
                for r in rows: f.write(json.dumps(r) + '\n')
        def tool(name, inp, result):
            tid = f'toolu_p{self.n:03d}{step}'
            put(row('assistant', [{'type': 'tool_use', 'id': tid, 'name': name, 'input': inp}]))
            time.sleep(0.3)
            put(row('user', [{'type': 'tool_result', 'tool_use_id': tid, 'content': [{'type': 'text', 'text': result}]}]))
        say = lambda t: put(row('assistant', [{'type': 'text', 'text': t}]))
        doc = f'{self.base}/doc/dark-mode-plan'
        if step == 'doc':
            self.doc = 1
            tool('mcp__claude_ai_Claude_Docs__batch', {'container': {'kind': 'project', 'create': {'name': 'Dark mode plan', 'doc': {'markdown': '# Dark mode plan'}}}, 'batch': []},
                 json.dumps({'container': {'id': 'prj_darkmode01', 'url': doc}, 'acks': [{'minted': 'doc_darkmode01', 'rev': 1}]}))
            say('I started the plan as a doc. I’ll fill in the rest as I read the code.')
        elif step == 'docup':
            self.doc = min(self.doc + 1, len(self.SECTIONS))
            tool('mcp__claude_ai_Claude_Docs__update', {'container': {'kind': 'project', 'id': 'prj_darkmode01'}, 'ref': {'object': 'node', 'id': 'doc_darkmode01'}, 'payload': {'markdown': '…'}},
                 json.dumps({'rev': self.doc}))
        elif step == 'art':
            self.ver = 1
            tool('mcp__claude-artifacts__publish_version', {'title': 'Settings preview', 'content': '<!doctype html>…'},
                 'This artifact is private to you.\n' + json.dumps({'slug': 'a1b2c3d4-settings', 'version': 'v1', 'url': f'{self.base}/artifact/settings-preview', 'seq': 1}))
            say('Here is a preview of the new Settings page.')
        elif step == 'artup':
            self.ver += 1
            tool('mcp__claude-artifacts__edit_version', {'slug': 'a1b2c3d4-settings', 'base_version': f'v{self.ver - 1}', 'edits': [{'old_text': 'light', 'new_text': 'dark'}]},
                 json.dumps({'slug': 'a1b2c3d4-settings', 'version': f'v{self.ver}', 'url': f'{self.base}/artifact/settings-preview', 'seq': self.ver}))
            say('The preview now shows the dark theme.')
        elif step == 'dev':
            tool('Bash', {'command': 'npm run dev', 'description': 'Start the dev server', 'run_in_background': True},
                 f'  VITE v6.2.0  ready in 312 ms\n\n  ➜  Local:   {self.base}/dev/\n  ➜  press h + enter to show help')
            print(f'  ➜  Local:   {self.base}/dev/', flush=True)
            say('The dev server is up.')
        elif step == 'file':
            f = os.path.join(cwd, 'preview.html')
            # a dot of a picture in its own folder and one outside it: the page may load only the first
            dot = bytes.fromhex('89504e470d0a1a0a0000000d4948445200000001000000010806000000'
                                '1f15c4890000000d49444154789c63f8cf00000301010018dd8db00000000049454e44ae426082')
            open(os.path.join(cwd, 'dot.png'), 'wb').write(dot); open(os.path.expanduser('~/outside.png'), 'wb').write(dot)
            probe = (f"<script>const R={{}},go=()=>{{if(Object.keys(R).length===2)new Image().src='{self.base}/probe?'+new URLSearchParams(R)}};"
                     f"for(const[k,u]of[['inside','dot.png'],['outside','file://{os.path.expanduser('~/outside.png')}']]){{const i=new Image();i.onload=()=>{{R[k]='loaded';go()}};i.onerror=()=>{{R[k]='refused';go()}};i.src=u}}</script>")
            open(f, 'w').write(f'<!doctype html><title>preview.html</title>{self.CSS}<main><h1>Theme colours</h1><p class="by">preview.html, in orbit</p><p>Each colour in both themes, side by side.</p></main>{probe}')
            tool('Write', {'file_path': f, 'content': '<!doctype html>…'}, f'File created successfully at: {f}')
            say('I wrote the colours out to preview.html.')
        print(f'  ({step})', flush=True)


def idle(name, args=()):
    print(f'{name} (stand-in for the README pictures)\n', flush=True)
    path = transcript(name, list(args))
    if name == 'claude' and path and args and 'morning briefing' in args[0].lower():
        threading.Thread(target=briefing, args=(path, args[0]), daemon=True).start()
    if name == 'claude' and path and args and args[-1].startswith(FIRST_LOOK):
        threading.Thread(target=first_look, args=(path, args[-1]), daemon=True).start()
    # typed in later: a paste of several lines, which arrive one by one; the look starts once they stop coming
    look = {'buf': None, 't': None}
    def go():
        b, look['buf'] = look['buf'], None
        if b: threading.Thread(target=first_look, args=(path, '\n'.join(b)), daemon=True).start()
    pages = None
    for line in sys.stdin:
        text = line.rstrip('\n')
        if text.startswith('::page '):
            step, *sid = text.split()[1:]
            pages = pages or Pages(name)
            threading.Thread(target=pages.act, args=(step, sid[0] if sid else os.path.basename(path or 'x.jsonl')[:-6]), daemon=True).start()
            continue
        if name == 'claude' and path and (look['buf'] is not None or text.startswith(FIRST_LOOK)):
            look['buf'] = (look['buf'] or []) + [text]
            if look['t']: look['t'].cancel()
            look['t'] = threading.Timer(0.8, go); look['t'].start(); continue
        if not path: print(f'> {text.strip()}', flush=True); continue
        print(f'  queued: {text.strip()}', flush=True)
        threading.Timer(TAKE_IN, take_in, (name, path, text)).start()

class Tui:
    """Claude Code's or Codex's terminal, as far as SI's chat touches it. It draws the input line the way they do (the
    prompt mark, a no-break space, what's typed), takes keys in raw mode with bracketed paste, and writes the
    conversation in their shapes. Like Claude Code 2.1:
      - a message sent while it works is queued: a queue-operation enqueue in the transcript, and a line under the
        spinner. Between steps it takes the queue in (a queued_command, and remove absorbed_mid_turn); at the end of a
        turn, the next one (dequeue, then the message)
      - Esc while it works stops it, and what was queued goes back into the input line (popAll), unsent
      - a paste of three lines or more shows as [Pasted text #n +k lines], and an Enter that comes within 0.4 s of a
        paste or a burst of keys is taken as part of it
      - a permission question takes the input line's place: a number picks that option at once, Enter the highlighted
        one, Esc the last (No)
      - it can be slow to start: until it's ready there's no input line, and what was typed meanwhile is lost
    Codex is the same without the queue log: its transcript only has the messages it took in.
    What it does is set in .standin.json in its folder: slow (seconds to start), turns (seconds each turn takes, in
    order, the last one repeating), step (seconds between steps), absorb (take the queue in mid-turn, default yes),
    deaf (every key is lost), and do: [{n, busy: seconds} | {n, ask: 1 or 'plan'} | {n, si: [args], env: {}}], each run once,
    when its n is new; with for: <SI_SESSION>, only by that session (several can share a folder). si runs the si
    command in a turn, as an agent's Bash would (asking another agent: scripts/shots/ask.js), and the turn's reply is
    what it printed. A question from another agent (the framing line app/asks.js writes) is answered "Answer to “…”."
    What happened goes to .standin.log beside it, a JSON line per event, for the checks to read."""
    OPTS = ['Yes', "Yes, and don't ask again for rm commands in this folder", 'No, and tell Claude what to do differently (esc)']
    # Claude Code in plan mode, asking to leave it (ExitPlanMode)
    PLAN = ['Yes, and auto-accept edits', 'Yes, and manually approve edits', 'No, keep planning']
    SWALLOW = 0.4
    VALUED = {'--session-id', '--resume', '-r', '--add-dir', '--model', '--permission-mode', '--settings', '--mcp-config', '--append-system-prompt'}
    CVALUED = {'--sandbox', '-s', '--model', '-m', '-c', '--config', '--profile', '-p', '--ask-for-approval', '-a', '--cd', '-C', '-i', '--image'}
    ASKED = '[Question from another agent'

    def __init__(self, name, args):
        self.name, self.cwd, self.me = name, os.getcwd(), os.environ.get('SI_SESSION', '')
        self.ctl, self.logf = os.path.join(self.cwd, '.standin.json'), os.path.join(self.cwd, '.standin.log')
        self.o, self.mt = {}, 0
        self.read_ctl()
        self.ran = max([d.get('n', 0) for d in self.o.get('do', [])] or [0])  # what was asked before it started is done
        self.inp, self.pastes, self.npaste, self.burst, self.pasting, self.pbuf = '', {}, 0, 0.0, False, b''
        self.queue, self.hist, self.turn, self.menu, self.nturn, self.k, self.prompt = [], [], None, None, 0, 0, None
        self.jobs = []
        if name == 'claude':
            sid, words, skip = None, [], False
            for i, a in enumerate(args):
                if skip: skip = False; continue
                if a in self.VALUED:
                    skip = True
                    if a in ('--session-id', '--resume', '-r') and i + 1 < len(args): sid = args[i + 1]
                elif not a.startswith('-'): words.append(a)
            self.sid = sid or str(uuid.uuid4())
            # written the first time it has something to say, as Claude Code does
            self.path = os.path.join(os.path.expanduser('~/.claude/projects'), re.sub(r'[^a-zA-Z0-9]', '-', self.cwd), self.sid + '.jsonl')
            self.prompt = ' '.join(words) or None
        else:
            # codex [options] [PROMPT]: the prompt is its first message; codex [options] resume <id> picks one up
            while len(args) > 1 and args[0] in self.CVALUED: args = args[2:]
            if args[:1] != ['resume']:
                words, skip = [], False
                for a in args:
                    if skip: skip = False; continue
                    if a in self.CVALUED: skip = True
                    elif not a.startswith('-'): words.append(a)
                self.prompt = ' '.join(words) or None
            self.sid, self.path = (args[1], None) if args[:1] == ['resume'] and len(args) > 1 else (None, None)
            for root, _, files in os.walk(os.path.expanduser('~/.codex/sessions')) if self.sid else ():
                for f in files:
                    if self.sid in f: self.path = os.path.join(root, f)
            if not self.path:
                self.sid, d = self.sid or str(uuid.uuid4()), time.localtime()
                self.path = os.path.join(os.path.expanduser('~/.codex/sessions'), time.strftime('%Y/%m/%d', d), f"rollout-{time.strftime('%Y-%m-%dT%H-%M-%S', d)}-{self.sid}.jsonl")
                self.put({'timestamp': self.stamp(), 'type': 'session_meta', 'payload': {'id': self.sid, 'cwd': self.cwd, 'originator': 'codex_cli_rs'}})

    def stamp(self):
        t = time.time()
        return time.strftime('%Y-%m-%dT%H:%M:%S', time.gmtime(t)) + '.%03dZ' % (int(t * 1000) % 1000)

    def put(self, *rows):
        os.makedirs(os.path.dirname(self.path), exist_ok=True)
        with open(self.path, 'a') as f:
            for r in rows: f.write(json.dumps(r) + '\n')

    def log(self, ev, **k):
        with open(self.logf, 'a') as f: f.write(json.dumps({'ev': ev, 'me': self.me, 'agent': self.name, 'sid': self.sid, 't': time.time(), **k}) + '\n')

    def row(self, kind, content):
        self.k += 1
        if self.name == 'claude':
            return {'type': kind, 'uuid': f'{self.sid[:8]}-t{self.k}', 'sessionId': self.sid, 'cwd': self.cwd, 'timestamp': self.stamp(), 'message': {'role': kind, 'content': content}}
        return {'timestamp': self.stamp(), 'type': 'response_item', 'payload': {'type': 'message', 'role': kind, 'content': [{'type': 'input_text' if kind == 'user' else 'output_text', 'text': content}]}}

    def qop(self, op, content=None, **k):
        if self.name != 'claude': return  # Codex keeps no log of its queue
        r = {'type': 'queue-operation', 'operation': op, 'sessionId': self.sid, 'timestamp': self.stamp(), **k}
        if content is not None: r['content'] = content
        self.put(r)

    def tool(self, command, what):
        self.k += 1; tid = f'toolu_s{self.k}'
        if self.name == 'claude':
            self.put(self.row('assistant', [{'type': 'tool_use', 'id': tid, 'name': 'Bash', 'input': {'command': command, 'description': what}}]),
                     self.row('user', [{'type': 'tool_result', 'tool_use_id': tid, 'content': ''}]))
        else:
            self.put({'timestamp': self.stamp(), 'type': 'response_item', 'payload': {'type': 'function_call', 'name': 'shell', 'call_id': tid, 'arguments': json.dumps({'command': command.split()})}},
                     {'timestamp': self.stamp(), 'type': 'response_item', 'payload': {'type': 'function_call_output', 'call_id': tid, 'output': json.dumps({'output': '', 'metadata': {'exit_code': 0}})}})
        self.hist.append(f'● Bash({command})')

    def said(self, text):
        mark = '❯' if self.name == 'claude' else '›'
        self.hist += [(f'{mark} ' if i == 0 else '  ') + l for i, l in enumerate(text.split('\n'))] + ['']

    # turns
    def begin(self, about, secs=None):
        if secs is None:
            T = self.o.get('turns') or [self.o.get('turn', 1.2)]
            secs = float(T[min(self.nturn, len(T) - 1)]); self.nturn += 1
        now = time.time()
        self.turn = {'start': now, 'end': now + secs, 'next': now + float(self.o.get('step', 2.5)), 'about': about}

    def submit(self, text, how='submit'):
        self.log(how, text=text); self.said(text)
        self.put(self.row('user', text)); self.begin(text)

    def enqueue(self, text):
        self.log('enqueue', text=text); self.queue.append(text); self.qop('enqueue', text)

    def step(self):
        self.turn['next'] = time.time() + float(self.o.get('step', 2.5))
        self.tool('sleep 1', 'Wait a moment')
        if self.name == 'claude' and self.o.get('absorb', True) and self.queue:
            for x in self.queue:
                self.put({'type': 'attachment', 'isSidechain': False, 'timestamp': self.stamp(),
                          'attachment': {'type': 'queued_command', 'prompt': x, 'commandMode': 'prompt', 'origin': {'kind': 'human'}, 'humanTurn': True}})
                self.qop('remove', x, reason='absorbed_mid_turn'); self.log('absorb', text=x); self.said(x)
            self.queue = []

    def finish(self):
        turn, self.turn = self.turn, None
        about = turn['about']
        if turn.get('say') is not None: say = turn['say']
        elif about.startswith(self.ASKED) and '\n' in about:
            head, q = about.split('\n', 1)
            say = f'Answer to “{q.strip().splitlines()[0][:60]}”.'; self.log('asked', frame=head, q=q)
        else: say = f'Done with “{about.splitlines()[0][:48]}”.' if about else 'Done.'
        self.put(self.row('assistant', [{'type': 'text', 'text': say}] if self.name == 'claude' else say))
        self.hist += ['● ' + say, '']; self.log('reply', text=say)
        if self.queue:
            x = self.queue.pop(0); self.qop('dequeue'); self.submit(x, 'dequeue')

    def interrupt(self):
        self.turn = None
        if self.name == 'claude': self.put(self.row('user', [{'type': 'text', 'text': '[Request interrupted by user]'}]))
        self.hist += ['  ⎿  Interrupted · What should Claude do instead?', '']; self.log('interrupt')
        if self.queue:
            j, self.queue = '\n'.join(self.queue), []
            self.qop('popAll', j); self.log('popAll', text=j)
            self.inp = j + ('\n' + self.inp if self.inp else '')

    def ask(self, kind=1):
        if kind == 'plan': self.menu = {'cur': 0, 'plan': True}; self.log('plan-menu'); return
        if not self.turn: self.begin('Clear the build folder', 30)
        self.menu = {'cur': 0}; self.log('menu')

    def pick(self, i):
        if self.menu.get('plan'): self.menu = None; self.log(['plan-auto', 'plan-manual', 'plan-keep'][i]); return
        self.menu = None; self.log(['approved', 'approved-always', 'denied'][i], opt=i + 1)
        if i < 2:
            self.tool('rm -rf build', 'Clear the build folder')
            if self.turn: self.turn['end'] = time.time() + 1
            return
        if self.name == 'claude': self.put(self.row('user', [{'type': 'text', 'text': '[Request interrupted by user for tool use]'}]))
        self.hist += ['  ⎿  User rejected the command', '']; self.turn = None
        if self.queue:
            x = self.queue.pop(0); self.qop('dequeue'); self.submit(x, 'dequeue')

    # keys
    def keys(self, b):
        if self.o.get('deaf'): self.log('deaf', n=len(b)); return
        buf = b
        while buf:
            if self.pasting:
                i = buf.find(b'\x1b[201~')
                if i < 0: self.pbuf += buf; return
                self.pbuf += buf[:i]; buf = buf[i + 6:]; self.pasting = False
                self.pasted(self.pbuf.decode('utf-8', 'replace')); continue
            if buf.startswith(b'\x1b[200~'): self.pasting, self.pbuf, buf = True, b'', buf[6:]; continue
            m = re.match(rb'\x1b[\[O][0-9;]*([A-Za-z~])', buf)
            if m:
                buf = buf[m.end():]
                if self.menu and m.group(1) in (b'A', b'B'): self.menu['cur'] = max(0, min(2, self.menu['cur'] + (1 if m.group(1) == b'B' else -1)))
                continue
            c, buf = buf[:1], buf[1:]
            if c == b'\x1b': self.esc()
            elif c == b'\r': self.enter()
            elif c == b'\n': self.inp += '\n'  # Ctrl+J: a new line
            elif c in (b'\x7f', b'\x08'): self.inp = self.inp[:-1]
            elif c in (b'\x03', b'\x15'): self.inp, self.pastes = '', {}
            elif c >= b' ':
                m = re.match(rb'[^\x00-\x1f\x7f]*', buf); run, buf = c + m.group(0), buf[m.end():]
                t = run.decode('utf-8', 'replace')
                if self.menu:
                    # Claude Code's question takes a number as the answer at once; other keys do nothing
                    self.log('key-in-menu', text=t)
                    d = next((ch for ch in t if ch in '123'), None)
                    if d: self.pick(int(d) - 1)
                    continue
                self.inp += t
                if len(t) > 1: self.burst = time.time()

    def pasted(self, text):
        text, self.burst = text.replace('\r\n', '\n').replace('\r', '\n'), time.time()
        if self.menu: self.log('key-in-menu', text=text); return
        n = text.count('\n') + 1
        if n >= 3:
            self.npaste += 1; ph = f'[Pasted text #{self.npaste} +{n - 1} lines]'; self.pastes[ph] = text; self.inp += ph
        else: self.inp += text

    def enter(self):
        if self.menu: self.pick(self.menu['cur']); return
        if time.time() - self.burst < self.SWALLOW: self.log('swallowed'); return
        text = self.inp
        for ph, x in self.pastes.items(): text = text.replace(ph, x)
        text = text.strip()
        if not text: return
        self.inp, self.pastes = '', {}
        if self.turn: self.enqueue(text)
        else: self.submit(text)

    def esc(self):
        if self.menu: self.pick(2)
        elif self.turn: self.interrupt()

    def read_ctl(self):
        try:
            mt = os.path.getmtime(self.ctl)
            if mt == self.mt: return False
            self.o, self.mt = json.load(open(self.ctl)), mt; return True
        except (OSError, ValueError): return False

    def commands(self):
        for d in self.o.get('do', []):
            if d.get('n', 0) <= self.ran: continue
            self.ran = d['n']
            if d.get('for') and d['for'] != self.me: continue
            if d.get('si'): self.si(d)
            if d.get('busy'):
                if self.turn: self.turn['end'] = max(self.turn['end'], time.time() + d['busy'])
                else:
                    if self.name == 'claude': self.put(self.row('user', '<task-notification>\n<summary>A background task finished</summary>\n</task-notification>'))
                    self.begin('', d['busy'])
                self.log('busy', s=d['busy'])
            if d.get('ask'): self.ask(d['ask'])

    # the si command, run the way an agent's Bash tool runs it: the turn lasts until it's done, and says what it printed
    def si(self, d):
        args = [str(a) for a in d['si']]
        cmd = 'si ' + ' '.join(shlex.quote(a) for a in args)
        if not self.turn: self.begin(cmd, 3600)
        self.turn['end'] = self.turn['next'] = float('inf')
        self.tool(cmd, 'Ask another agent' if args[:1] == ['ask'] else 'Run si')
        job, env = {'args': args, 'res': None}, {**os.environ, **{k: str(v) for k, v in (d.get('env') or {}).items()}}
        def go():
            try: job['res'] = subprocess.run([sys.executable, '-I', SICTL, *args], capture_output=True, text=True, env=env, cwd=self.cwd, timeout=900)
            except Exception as e: job['res'] = subprocess.CompletedProcess(args, 1, '', str(e))
        threading.Thread(target=go, daemon=True).start()
        self.jobs.append(job); self.log('si-start', args=args)

    def si_done(self):
        for job in [j for j in self.jobs if j['res'] is not None]:
            self.jobs.remove(job); r = job['res']
            self.log('si', args=job['args'], code=r.returncode, out=r.stdout, err=r.stderr)
            if self.turn:
                self.turn['say'] = (r.stdout.strip() or r.stderr.strip() or 'Done.')
                if not self.jobs: self.turn['end'] = time.time(); self.turn['next'] = time.time() + float(self.o.get('step', 2.5))
            return True
        return False

    def draw(self):
        try: w, h = os.get_terminal_size(sys.stdout.fileno())
        except OSError: w, h = 120, 32
        top, mid = [f'{self.name} (stand-in for the checks)', ''], []
        if self.turn:
            mid = [f'✻ Working… ({int(time.time() - self.turn["start"])}s · esc to interrupt)']
            mid += [('  ⎿ ' if self.name == 'claude' else '  ↳ ') + q.split('\n')[0] for q in self.queue] + ['']
        if self.menu and self.menu.get('plan'):
            low = ['─' * (w - 1), ' Ready to code?', '', ' Here is Claude\'s plan:', '   Answer the question; change nothing.', '', ' Would you like to proceed?']
            low += [(' ❯ ' if i == self.menu['cur'] else '   ') + f'{i + 1}. {o}' for i, o in enumerate(self.PLAN)] + ['']
        elif self.menu:
            low = ['─' * (w - 1), ' Bash command', '', '   rm -rf build', '   Clear the build folder', '', ' Do you want to proceed?']
            low += [(' ❯ ' if i == self.menu['cur'] else '   ') + f'{i + 1}. {o}' for i, o in enumerate(self.OPTS)] + ['', ' Esc to cancel']
        else:
            L = self.inp.split('\n')
            box = [('❯' if self.name == 'claude' else '›') + ' ' + L[0]] + ['  ' + l for l in L[1:]]
            low = ['─' * (w - 1)] + box + ['─' * (w - 1), '  ? for shortcuts'] if self.name == 'claude' else box + ['', '  ⏎ send   ⌃J newline   ⌃C quit']
        room = max(0, h - len(top) - len(mid) - len(low))
        out = [l[:w - 1] for l in top + (self.hist[-room:] if room else []) + mid + low][-h:]
        sys.stdout.write('\x1b[H\x1b[2J' + '\r\n'.join(out)); sys.stdout.flush()

    def run(self):
        fd = sys.stdin.fileno(); self.log('start')
        slow = float(self.o.get('slow', 0))
        if slow:
            print(f'{self.name} (stand-in for the checks)\n\nStarting…', flush=True)
            time.sleep(slow)
            termios.tcflush(fd, termios.TCIFLUSH); self.log('flushed')  # what was typed while it started never reaches it
        old = termios.tcgetattr(fd); tty.setraw(fd)
        sys.stdout.write('\x1b[?2004h')  # bracketed paste
        self.log('ready')
        if self.prompt: self.submit(self.prompt)
        self.draw(); seen, drawn, lt = 0.0, 0.0, time.time()
        try:
            while True:
                r, _, _ = select.select([fd], [], [], 0.1)
                now, change = time.time(), False
                if r:
                    b = os.read(fd, 65536)
                    if not b: break
                    self.keys(b); change = True
                if now - seen > 0.25:
                    seen = now
                    if self.read_ctl(): self.commands(); change = True
                if self.jobs and self.si_done(): change = True
                if self.turn:
                    if self.menu: self.turn['end'] += now - lt; self.turn['next'] += now - lt
                    elif now >= self.turn['end']: self.finish(); change = True
                    elif now >= self.turn['next']: self.step(); change = True
                lt = now
                # a turn redraws its spinner, as the real ones do: the pane keeps showing activity while it works
                if change or (self.turn and now - drawn > 0.5): self.draw(); drawn = now
        finally:
            termios.tcsetattr(fd, termios.TCSADRAIN, old)


def menu(spec):
    m = json.load(open(spec)); opts = m['options']; fd = sys.stdin.fileno(); old = termios.tcgetattr(fd); cur = 0
    def draw():
        out = '\x1b[2J\x1b[H' + '\r\n'.join(m.get('above', [])) + '\r\n\r\n' + '─' * 72 + '\r\n'
        out += f" {m['kind']}\r\n\r\n" + ''.join(f'   {l}\r\n' for l in m['lines']) + f"\r\n {m['question']}\r\n"
        out += ''.join((' ❯ ' if i == cur else '   ') + f'{i + 1}. {o}\r\n' for i, o in enumerate(opts)) + '\r\n Esc to cancel\r\n'
        sys.stdout.write(out); sys.stdout.flush()
    tty.setraw(fd); draw()
    try:
        while True:
            b = os.read(fd, 16)
            if b'\x1b[A' in b: cur = max(0, cur - 1)
            elif b'\x1b[B' in b: cur = min(len(opts) - 1, cur + 1)
            elif b in (b'\r', b'\n'): break
            draw()
    finally: termios.tcsetattr(fd, termios.TCSADRAIN, old)
    sys.stdout.write('\x1b[2J\x1b[H' + '\n'.join(m.get('above', [])) + f"\n\n● {m['after'][cur]}\n"); sys.stdout.flush()
    then = m.get('then')
    if then and cur < 2:
        for step, line in zip(then['steps'], then['pane']):
            time.sleep(1.6)
            stamp = time.strftime('%Y-%m-%dT%H:%M:%S.000Z', time.gmtime())
            with open(then['transcript'], 'a') as f:
                for row in step: f.write(json.dumps({**row, 'timestamp': stamp}) + '\n')
            print(line, flush=True)
    idle_quiet()

def idle_quiet():
    for line in sys.stdin: print(f'> {line.strip()}', flush=True)

if __name__ == '__main__':
    {'idle': lambda: idle(sys.argv[2], sys.argv[3:]), 'menu': lambda: menu(sys.argv[2]), 'tui': lambda: Tui(sys.argv[2], sys.argv[3:]).run()}[sys.argv[1]]()
