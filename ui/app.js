/* SI core: routing, home, sessions, agents. In the browser preview the sessions are scripted;
   inside the SI app (window.si) sessions are real terminals and the file manager uses the disk. */
const APP=window.si||null;
// SI on a phone: the same page in the phone app, which reaches this computer's SI over SSH (see phone/)
const PHONE=document.documentElement.classList.contains('phone');
/* on the phone the top bar is the page's one header: in a session it carries the session's logo, name, state and menu
   (topPaint), and its own header keeps only the tabs */
if(PHONE){const t=document.getElementById('ttl'),w=document.createElement('div');w.className='tw';t.before(w);
  w.innerHTML='<div class="tr"></div><small id="tsub" hidden></small>';w.firstChild.append(t);t.insertAdjacentHTML('afterend','<span id="tdot"></span>');
  w.insertAdjacentHTML('beforebegin','<span id="tlogo" hidden></span>');w.insertAdjacentHTML('afterend',`<button type="button" class="ib" id="tmenu" data-a="menu" aria-label="More actions" aria-haspopup="menu" hidden>${ic('dots')}</button>`)}
function topPaint(){if(!PHONE)return;const r=R(),s=r.v==='s'&&!r.g?r.s:null,sub=$('#tsub');
  $('#tlogo').hidden=$('#tmenu').hidden=!s;$('#tlogo').innerHTML=s?logo(s.ag):'';$('#tdot').innerHTML=s?stDot(s):'';
  // the session's agent, folder and branch, on one small line when it fits there
  if(s){const p=PJ[s.p];sub.textContent=`${AG[s.ag].n} in ${s.cwd&&s.cwd!==p.path?s.cwd:p.n}${s.br?`, on ${s.br}`:''}`;sub.hidden=false;sub.hidden=sub.scrollWidth>sub.clientWidth+1||sub.textContent===s.t}else sub.hidden=true;
  // a page that says where you are itself (a title, the path of a folder): the top bar doesn't say it again
  document.body.classList.toggle('ownh',!s&&!!main.querySelector('.ph h1,#crumbs'))}
const $=(s,r=document)=>r.querySelector(s);
const $$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const T0=Date.now(),MIN=6e4;
const hm=d=>new Date(d).toTimeString().slice(0,5);
const ago=m=>m==null||isNaN(m)?'Never':m<1?'Just now':m<60?`${m} min ago`:m<1440?`${Math.round(m/60)} h ago`:m<2880?'Yesterday':m<20160?`${Math.round(m/1440)} days ago`:m<87600?`${Math.round(m/10080)} weeks ago`:m<525600?`${Math.round(m/43800)} months ago`:Math.round(m/525600)===1?'A year ago':`${Math.round(m/525600)} years ago`;
const inl=t=>t.replace(/`([^`]+)`/g,'<code>$1</code>');
const md=t=>{let h='',ul=0,pre=0;for(const l of esc(t).split('\n')){if(/^```/.test(l)){h+=pre?'</pre>':'<pre>';pre^=1;continue}if(pre){h+=l+'\n';continue}if(/^\s*[-*] /.test(l)){if(!ul){h+='<ul>';ul=1}h+='<li>'+inl(l.replace(/^\s*[-*] /,'').replace(/\*\*([^*]+)\*\*/g,'<b>$1</b>'))+'</li>'}else{if(ul){h+='</ul>';ul=0}if(l.trim())h+='<p>'+inl(l.replace(/\*\*([^*]+)\*\*/g,'<b>$1</b>'))+'</p>'}}return h+(ul?'</ul>':'')+(pre?'</pre>':'')};
const AG={claude:{n:'Claude Code',s:'Claude',cmd:'claude'},codex:{n:'Codex',s:'Codex',cmd:'codex'},gemini:{n:'Gemini CLI',s:'Gemini',cmd:'gemini'},shell:{n:'Shell',s:'Shell',cmd:'zsh'}};
const STL={approve:'Needs approval',reply:'Waiting for your reply',run:'Working',review:'Ready to review',done:'Done'};
const needs=s=>s.st==='approve'||s.st==='reply';
const stDot=s=>s.st==='run'?`<span class="alive" title="${STL.run}"></span><span class="sr">${STL.run}</span>`:needs(s)?`<span class="dot nd"></span><span class="sr">${STL[s.st]}</span>`:s.st==='review'?`<span class="dot rev"></span><span class="sr">${STL.review}</span>`:'';
const pid=n=>n.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'')||'home';
const st={mt:0,nst:'new',rq:'',rsel:null,skt:'write',pq:'',sf:'all',sq:'',nid:0,cfm:null,lq:'',lag:'claude',lp:'',lwt:true,tid:0,tools:{claude:true,codex:true,gemini:false,tmux:true}};
const UNDO={};
let P=[],PJ={},S=[],SS={};
// groups: sessions side by side on one page, as GR[id]={id,ids,focus}; each member also carries its group's id as s.grp
const GR={},GMAX=4;

/* projects */
function detectStack(n){const k=new Set(kids(n).map(x=>x.n));const sub=kids(n).filter(x=>x.d&&!x.n.startsWith('.'));
  const has=(...a)=>a.some(x=>k.has(x)),ext=e=>[...k].some(x=>x.endsWith(e));
  if(has('next.config.js','next.config.mjs','next.config.ts'))return 'Next.js';
  if(has('ProjectSettings'))return 'Unity';if(has('bukkit.yml','server.properties'))return 'Minecraft server';
  if(has('Cargo.toml'))return 'Rust';if(has('go.mod'))return 'Go';if(ext('.csproj'))return 'C#';
  if(has('Gemfile'))return 'Ruby on Rails';if(has('vite.config.ts','vite.config.js'))return 'Vite';
  if(has('pyproject.toml','requirements.txt','setup.py'))return 'Python';if(has('package.json'))return 'Node';
  if(has('PKGBUILD'))return 'Arch package';if(ext('.sh'))return 'Shell scripts';
  if(sub.length===1&&sub[0].c)return detectStack(sub[0]);return ''}
function projFromNode(n){const m=n.meta||{},k=new Set(kids(n).map(x=>x.n));
  return {id:pid(n.n),n:n.n,node:n,path:'~/'+n.n,stack:detectStack(n),br:m.branch||null,dirty:m.dirty||0,commit:m.commit||0,amd:k.has('AGENTS.md')?'AGENTS.md':k.has('CLAUDE.md')?'CLAUDE.md':false,pin:false}}
function setProjects(list){P=list.sort((a,b)=>(b.commit||0)-(a.commit||0)||a.n.localeCompare(b.n));PJ=Object.fromEntries(P.map(p=>[p.id,p]))}
function ensureProject(dir){const top=topOf(dir)||ROOT;const id=top===ROOT?'home':pid(top.n);if(PJ[id])return PJ[id];
  const p=top===ROOT?{id:'home',n:'Home',node:ROOT,path:'~',stack:'',br:null,dirty:0,commit:0,amd:false}:projFromNode(top);P.push(p);PJ[p.id]=p;return p}

/* toasts and dialogs */
function toast(t,o={}){const d=document.createElement('div');d.className='toast';let b='';
  if(o.undo){const id='u'+(++st.tid);UNDO[id]=o.undo;b=`<button class="btn" data-a="undo" data-v="${id}">${ic('undo')}Undo</button>`}
  else if(o.open)b=`<a class="btn" href="#session-${o.open}">Open</a>`;
  d.innerHTML=`${o.open?'<span class="dot nd"></span>':'<span></span>'}<span>${inl(esc(t))}</span>${b}`;$('#toasts').append(d);M.pop(d,{y:16,scale:.97,origin:'50% 100%',d:.6});setTimeout(()=>M.out(d,()=>d.remove(),{y:10}),o.open||o.undo?8000:3500)}
function alertNeed(s){APP&&APP.phone&&APP.phone.ping&&APP.phone.ping(s.main?'main':s.id);if(s.main){window.SIM?.say('I need your OK on something. The choices are in my chat.');if(R().v==='home')paintMain();return}if(onScreen(s))return;toast(`${AG[s.ag].n} in ${PJ[s.p].n} ${s.st==='approve'?(s.real?'needs your answer':'wants to run a command'):'asked you something'}`,{open:s.id})}
function openModal(h){const m=$('#modal');++st.mt;if(G)G.killTweensOf(m);m.innerHTML=h;m.classList.add('on');M.scrim(m,true);M.pop(m.firstElementChild,{y:14,scale:.965,d:.6});M.segs(m);setTimeout(()=>{const f=m.querySelector('[autofocus],textarea,input[type=text],select,.btn.pri');if(f)f.focus()},30)}
function closeModal(){const m=$('#modal');if(!m.classList.contains('on'))return;if(st.skr&&st.skr.token&&APP)APP.skillForget(st.skr.token);st.skr=null;if($('#phf')){APP.phone.stop();phonePaint()}const k=++st.mt;M.out(m.firstElementChild,null,{y:8,scale:.975});M.scrim(m,false,()=>{if(st.mt!==k)return;m.classList.remove('on');m.innerHTML=''})}
const dhd=(t,id='')=>`<div class="dhd"><h2${id?` id="${id}"`:''}>${esc(t)}</h2><button type="button" class="ib" data-a="close" aria-label="Close">${ic('x')}</button></div>`;
const MOD=/Mac|iP(hone|ad)/.test(navigator.platform)?'⌘':'Ctrl';
function ask(t,b,btn,fn,cls=''){st.cfm=fn;openModal(`<div class="dlg glow" role="dialog" aria-label="${esc(t)}"><h2>${esc(t)}</h2><p>${b}</p><div class="dact"><button class="btn gh" data-a="close">Cancel</button><button class="btn pri${cls?' '+cls:''}" data-a="cfm">${esc(btn)}</button></div></div>`)}

/* routes */
const TABS=[['home','SI','orbit'],['files','Files','folder'],['agents','Agents','agents']];
const R=()=>{const h=location.hash.slice(1)||'home';
  if(h.startsWith('session-')&&SS[h.slice(8)]){const s=SS[h.slice(8)];return {v:'s',s,g:GR[s.grp],tab:''}}
  if(h.startsWith('group-')&&GR[h.slice(6)]){const g=GR[h.slice(6)];return {v:'s',g,s:SS[g.focus]||SS[g.ids[0]],tab:''}}
  if(h.startsWith('project-')&&PJ[h.slice(8)])return {v:'project',p:PJ[h.slice(8)],tab:'files'};
  if(h==='skills')return {v:'skills',tab:'agents'};
  if(h==='memory')return {v:'memory',tab:'agents'};
  if(h==='projects')return {v:'files',tab:'files'};
  if(h==='settings')return {v:'settings',tab:'',title:'Settings'};
  const ar=autoRoute(h);if(ar)return ar;
  if(TABS.some(t=>t[0]===h))return {v:h,tab:h};
  return {v:'home',tab:'home'}};
const go=h=>{document.body.classList.remove('nav');if(location.hash.slice(1)===h)view();else location.hash=h};
const main=$('#main');
// a session's view, when it's on screen: on its own, or as one of a group's panes
const paneOf=s=>s?main.querySelector(`.pane[data-sid="${s.id}"]`):null;
const pq=(s,q)=>paneOf(s)?.querySelector(q);
const paneS=el=>SS[el?.closest?.('.pane')?.dataset.sid];
const onScreen=s=>{const r=R();return r.v==='s'&&(r.g?r.g.ids.includes(s.id):r.s===s)};
const shown=()=>{const r=R();return r.v!=='s'?[]:r.g?r.g.ids.map(i=>SS[i]).filter(Boolean):[r.s]};

/* sidebar */
/* a helper: a fresh agent another agent started to ask it something (app/asks.js). It says who asked, in the list and
   in its header, and stays in the list like any session */
const askedT=s=>{const a=s.askedBy;return !a?'':a.id?`Asked by ${SS[a.id]?.t||a.t||'another session'}`:'Asked from a terminal'};
const askedH=s=>{const a=s.askedBy;if(!a)return '';if(!a.id||!SS[a.id])return esc(askedT(s));return `Asked by <a href="#${a.id==='main'?'home':'session-'+a.id}">${esc(SS[a.id].t)}</a>`};
// a question from another agent in a chat: the question, and who asked under it (ui/ask.js)
const askFrom=a=>a.id&&SS[a.id]?`From <a href="#${a.id==='main'?'home':'session-'+a.id}">${esc(SS[a.id].t)}</a>`:a.id?`From ${esc(a.title||'another session')}`:'From a terminal';
const srowH=(s,on)=>`<div class="srow${st.smenu===s.id?' open':''}"><a class="nr${on?' on':''}${s.askedBy?' two':''}" href="#session-${s.id}" data-s="${s.id}" draggable="false" title="${AG[s.ag].n} in ${esc(PJ[s.p]?.n)}${s.askedBy?`. ${esc(askedT(s))}`:''}" aria-keyshortcuts="F2 Delete">${logo(s.ag)}<span class="t">${esc(s.t)}${s.askedBy?`<small>${esc(askedT(s))}</small>`:''}</span>${stDot(s)}</a><button type="button" class="ib sm" data-a="smenu" data-s="${s.id}" aria-label="Rename or delete ${esc(s.t)}" aria-haspopup="menu" aria-expanded="${st.smenu===s.id}">${ic('dots')}</button></div>`;
const gname=g=>g.ids.map(i=>SS[i]?.t).filter(Boolean).join(', ');
// a group shows the state of whichever member matters most: one that needs you, then one at work
const gtop=g=>{const m=g.ids.map(i=>SS[i]).filter(Boolean);return m.find(needs)||m.find(x=>x.st==='run')||m.find(x=>x.st==='review')||m[0]};
const growH=(g,on)=>`<div class="srow grow${st.smenu==='g:'+g.id?' open':''}"><a class="nr${on?' on':''}" href="#group-${g.id}" data-g="${g.id}" draggable="false" title="Side by side: ${esc(gname(g))}">${ic('tile')}<span class="t">${esc(gname(g))}</span>${stDot(gtop(g))}</a><button type="button" class="ib sm" data-a="gmenu" data-g="${g.id}" aria-label="Ungroup ${esc(gname(g))}" aria-haspopup="menu" aria-expanded="${st.smenu==='g:'+g.id}">${ic('dots')}</button></div>`;
function side(){const r=R(),nn=S.filter(needs).length;
  $('#nav').innerHTML=`<button class="nr" data-a="new">${ic('new')}New session</button>`+TABS.map(([k,l,i])=>`<a class="nr${r.tab===k?' on':''}" href="#${k}"${r.tab===k?' aria-current="page"':''}>${ic(i)}<span class="nl">${l}</span>${k==='home'&&nn?`<span class="ncount" aria-label="${nn} need you">${nn}</span>`:''}</a>`).join('');
  const E2=[],gs=new Set();for(const s of S){const g=GR[s.grp];if(!g)E2.push({s,x:s});else if(!gs.has(g)){gs.add(g);E2.push({g,x:gtop(g)})}}
  const L2=[...E2.filter(e=>needs(e.x)).sort((a,b)=>a.x.since-b.x.since),...E2.filter(e=>!needs(e.x)&&e.x.st!=='done'),...E2.filter(e=>e.x.st==='done')];
  // while a session is being renamed its row holds the text box, so the list waits until that's done
  if(st.ren)st.renStale=1;else{const seen=new Set([...$('#slist').querySelectorAll('a.nr')].map(a=>a.getAttribute('href')));
  $('#slist').innerHTML=L2.length?L2.map(e=>e.g?growH(e.g,r.g===e.g):srowH(e.s,r.s===e.s&&!r.g)).join(''):`<p class="hint" style="padding:4px 10px">Sessions you start show up here.</p>`;
  if(seen.size)$('#slist').querySelectorAll('a.nr').forEach(a=>{if(!seen.has(a.getAttribute('href')))M.slideIn(a.parentNode)})}
  M.ind($('#nav'));M.ind($('#slist'));
  $('#sfoot').innerHTML=`<a class="nr${r.v==='settings'?' on':''}" href="#settings"${r.v==='settings'?' aria-current="page"':''}>${ic('tune')}<span class="nl">Settings</span></a>`+(APP?`<p id="sver">${verLine()}</p>`:`<div class="use">${logo('claude')}<span>Claude</span><span class="num">62%</span><div class="bar"><i style="width:62%"></i></div></div><div class="use">${logo('codex')}<span>Codex</span><span class="num">41%</span><div class="bar"><i style="width:41%"></i></div></div><p>Of each 5-hour limit, sample numbers. The sessions are scripted; the folders are yours.</p>`);
  $('#ttl').textContent=r.title||(r.v==='s'?r.s.t:r.v==='project'||r.v==='files'?(fm.cur===ROOT?'Home':fm.cur.n):r.v==='skills'?'Skills':r.v==='memory'?'Memory':TABS.find(t=>t[0]===r.tab)[1]);schedPaint(r);topPaint()}

const hdr=o=>`${o.back?`<a class="back" href="#${o.back[0]}">${ic('back')}${o.back[1]}</a>`:''}<header class="ph"><div><h1>${o.t}</h1>${o.sub?`<p class="sub">${o.sub}</p>`:''}</div>${o.act?`<div class="acts">${o.act}</div>`:''}</header>`;
const ING={Recalled:'Recalling',Remembered:'Remembering',Forgot:'Forgetting',Read:'Reading',Edit:'Editing',Create:'Creating',Search:'Searching',Ran:'Running',Write:'Writing',Bash:'Running',Grep:'Searching',Glob:'Searching'};
function aside(s){if(s.st==='approve')return s.real?'Asking in the terminal':'Needs approval';if(s.st==='reply')return 'Waiting for your reply';if(s.st==='done')return 'Done';
  if(s.st==='review'){const a=s.files.reduce((t,f)=>t+f.a,0),d=s.files.reduce((t,f)=>t+f.d,0);return `${s.files.length} file${s.files.length>1?'s':''} <span class="pl">+${a}</span> <span class="mi">−${d}</span>`}
  if(s.real)return s.ag==='shell'?'Terminal open':'Running';
  if(s.ag==='shell')return 'Running';const rn=s.msgs.find(m=>m.run);if(rn)return `Running ${esc(rn.x.split(' ')[0])}, ${esc(rn.d)}`;if(s.msgs.some(m=>m.live))return 'Writing';
  const t=[...s.msgs].reverse().find(m=>m.r==='t');return t?`${ING[t.k]||t.k} ${esc(t.x.split('/').pop().split(' ')[0])}`:'Working'}
const pending=s=>[...s.msgs].reverse().find(m=>(m.r==='p'||m.r==='q')&&!m.done);

/* home: SI above the box you ask it in */
function agentsAvail(){return ['claude','codex','gemini','shell'].filter(k=>k==='shell'||st.tools[k])}
function tailOf(s){if(s.real)return (s.lines||[]).slice(-4);const T=termOf(s).filter(l=>l[1].trim());return T.slice(-4).map(l=>l[0]==='w'?'\u0001'+l[1]:l[1])}
const V={};
/* SI, the main agent. The box on Home talks to it: it sees every session, and can start, steer and check on them.
   In the app it is Claude Code running in ~/.agents/si/main with a control command for SI (sictl); here it is scripted. */
const MAIN={};
const CHIPS=['What needs me?','How is everyone doing?','Which skills do I have?'];
// SI's conversation so far, with what's on its way to it
const mhas=()=>MAIN.msgs.length+(MAIN.pend||[]).length,talking=()=>!!(MAIN.shown&&mhas());
const chipsH=()=>talking()?'':CHIPS.map(c=>`<button type="button" class="chip" data-a="mchip" data-v="${esc(c)}">${esc(c)}</button>`).join('');
const askH=()=>`<form class="mbox glow" id="mf" aria-label="Ask SI"><label class="sr" for="mq">Ask SI</label><div class="att" id="matt">${attH(MAIN,'mattrm')}</div><textarea id="mq" rows="1" placeholder="Ask SI how your agents are doing, or tell it what to do" spellcheck="true">${esc(st.mq||'')}</textarea><div class="abar"><div class="chips" id="mchips">${chipsH()}</div><button type="submit" class="send" id="msend" aria-label="${MAIN.wait?'Stop':'Ask SI'}">${ic(MAIN.wait?'stop':'send')}</button></div></form>`;
const mthH=(from=0)=>`<div class="col" id="mcol">${chatH(MAIN,from)}</div>`;
const lunderH=()=>`<button class="lk" data-a="new">${ic('plus')}Start a session</button><button class="lk" data-a="resume">${ic('history')}Resume a session</button>${mhas()&&!talking()?`<button class="lk" data-a="mshow">${ic('chat')}Continue conversation</button>`:''}${mhas()?`<button class="lk" data-a="mnew">${ic('new')}New conversation</button>`:''}`;
V.home=()=>`<div class="home${talking()?' talk':''}"><div class="htop"><h1 class="sr">SI</h1><div class="hb" id="hb"></div></div><div class="hmid">${talking()?`<div class="mth" id="mth">${mthH()}</div>`:''}${askH()}<div class="lunder">${lunderH()}</div></div></div>`;
function paintMain(){spotPush();const h=$('.home');if(!h)return;let th=$('#mth');
  // asking drops the box to the bottom, under the conversation; a new conversation lifts it back to the middle
  const flip=fn=>{const els=[$('#mf'),$('.lunder')],y0=els.map(e=>e.getBoundingClientRect().top);fn();const y1=els.map(e=>e.getBoundingClientRect().top);
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches)els.forEach((e,i)=>{const d=y0[i]-y1[i];if(Math.abs(d)>4)e.animate([{transform:`translateY(${d}px)`},{transform:'none'}],{duration:620,easing:'cubic-bezier(.16,1,.3,1)'})})};
  if(talking()&&!th)flip(()=>{th=document.createElement('div');th.className='mth';th.id='mth';$('#mf').before(th);h.classList.add('talk');M.fade(th,.35);$('#mchips').innerHTML='';$('.lunder').innerHTML=lunderH();th.innerHTML=mthH();th.scrollTop=th.scrollHeight});
  else if(!talking()&&th)flip(()=>{th.remove();th=null;h.classList.remove('talk');$('#mchips').innerHTML=chipsH();$('.lunder').innerHTML=lunderH()});
  else if(!talking())$('.lunder').innerHTML=lunderH();
  if(th){const nb=th.scrollHeight-th.scrollTop-th.clientHeight<90;let col=$('#mcol');if(!col){th.innerHTML=mthH();col=$('#mcol')}else paintChat(col,MAIN);if(nb)th.scrollTop=th.scrollHeight}
  const b=$('#msend');if(b){b.innerHTML=ic(MAIN.wait?'stop':'send');b.setAttribute('aria-label',MAIN.wait?'Stop':'Ask SI')}
  dispatchEvent(new Event('buddy:layout'))}
/* slash commands: type / in SI's box for what SI can do here, or in a session's box for that agent's own commands.
   They pop up as suggestions under the box (above it when the box is low), narrowing as you type. */
const SL_SI=()=>[
  ['new','Start a session',()=>newSess()],
  ['resume','Resume a past conversation or tmux session',()=>newSess(null,undefined,'','','resume')],
  ['open','Open a session','session'],
  ['project','Show a project in Files','project'],
  ['terminal','Open a terminal',()=>startSession({ag:'shell',pid:st.lp||P[0]?.id,q:'',wt:false})],
  ['files','Go to Files',()=>go('files')],
  ['agents','Go to Agents',()=>go('agents')],
  ['skill','Add a skill',()=>{if(R().v!=='skills')go('skills');setTimeout(()=>addSkill(),80)}],
  ['needs','Ask SI what needs you',()=>mainAsk('What needs me?')],
  ['status','Ask SI how everyone is doing',()=>mainAsk('How is everyone doing?')],
  ['clear','Start a new conversation with SI',()=>mainNew()],
  ['theme','Switch between light and dark',()=>{const d=document.documentElement.dataset.theme==='dark'||(!document.documentElement.dataset.theme&&matchMedia('(prefers-color-scheme: dark)').matches);PREF.theme=d?'light':'dark';savePrefs();applyLook();segPick('theme',PREF.theme)}],
  ['settings','Open Settings',()=>openSettings()],
  ...(APP?[['desktop','Let SI out onto the desktop',()=>setBuddy('desk')]]:[])];
const SL_AG={claude:[['clear','Clear the conversation'],['compact','Summarise the conversation to free up context'],['context','Show what fills the context'],['model','Choose the model'],['cost','Show what this session has cost'],['review','Review a pull request'],['init','Write a CLAUDE.md for this project'],['memory','Edit Claude Code’s memory files'],['agents','Manage subagents'],['help','Show Claude Code’s help']],
  codex:[['new','Start a new conversation'],['compact','Summarise the conversation to free up context'],['model','Choose the model and reasoning effort'],['approvals','Choose what Codex may do without asking'],['diff','Show the git diff'],['status','Show session settings and usage'],['init','Write an AGENTS.md for this project'],['mention','Mention a file']],
  gemini:[['clear','Clear the screen and context'],['compress','Summarise the context'],['memory','Manage memory'],['help','Show Gemini’s help']]};
let SG=null;
function sgItems(box){const v=box.value;if(!v.startsWith('/')||v.includes('\n'))return null;
  const m=v.match(/^\/(\S*)(\s+(.*))?$/);if(!m)return null;const w=m[1].toLowerCase(),arg=m[2]!=null,q=(m[3]||'').toLowerCase().trim();
  if(box.id==='mq'){const L=SL_SI();
    if(arg){const c=L.find(x=>x[0]===w);if(!c||typeof c[2]!=='string')return null;
      const src=c[2]==='session'?S.map(s=>({k:'arg',n:s.t,h:`${AG[s.ag].n} in ${PJ[s.p]?.n||''}`,ico:logo(s.ag),run:()=>go('session-'+s.id)})):P.map(p=>({k:'arg',n:p.n,h:p.br||'',ico:ic('folder'),run:()=>go('project-'+p.id)}));
      return src.filter(x=>x.n.toLowerCase().includes(q)).sort((a,b)=>a.n.toLowerCase().indexOf(q)-b.n.toLowerCase().indexOf(q)).slice(0,8).map(x=>({...x,q}))}
    return L.filter(x=>x[0].includes(w)).sort((a,b)=>a[0].indexOf(w)-b[0].indexOf(w)).map(([c,d,f])=>({k:'cmd',c,d,arg:typeof f==='string',run:typeof f==='function'?f:null}))}
  const s=paneS(box)||R().s;if(!s||arg)return null;
  return (SL_AG[s.ag]||[]).filter(x=>x[0].includes(w)).sort((a,b)=>a[0].indexOf(w)-b[0].indexOf(w)).map(([c,d])=>({k:'cmd',c,d,agent:1}))}
function sgUpd(box){const L=sgItems(box);if(!L||!L.length){sgClose();return}
  if(!SG||SG.box!==box){sgClose();const el=document.createElement('div');el.className='sug';el.setAttribute('role','listbox');el.setAttribute('aria-label','Suggestions');document.body.append(el);SG={el,box,i:0}}
  SG.L=L;SG.i=Math.min(SG.i,L.length-1);sgPaint();sgPlace()}
function sgPaint(){SG.el.innerHTML=SG.L.map((x,i)=>`<button type="button" class="sgo${i===SG.i?' on':''}" role="option" aria-selected="${i===SG.i}" data-a="sgo" data-v="${i}">${x.k==='arg'?`${x.ico}<b class="sgn">${mark1(x.n,x.q?[x.q]:[])}</b><span>${esc(x.h)}</span>`:`<b>/${esc(x.c)}</b><span>${esc(x.d)}</span>`}</button>`).join('');
  SG.el.querySelector('.on')?.scrollIntoView({block:'nearest'})}
function sgPlace(){const f=(SG.box.closest('form,.cbox')||SG.box).getBoundingClientRect(),h=SG.el.offsetHeight,below=innerHeight-f.bottom>h+16||f.top<h+16;
  Object.assign(SG.el.style,{left:f.left+'px',width:f.width+'px',top:(below?f.bottom+8:f.top-h-8)+'px'})}
function sgClose(){if(SG){SG.el.remove();SG=null}}
function sgAccept(i){if(!SG)return;const x=SG.L[i],box=SG.box;if(!x)return;
  if(x.k==='cmd'&&(x.arg||x.agent)){box.value=`/${x.c} `;box.focus();box.dispatchEvent(new Event('input',{bubbles:true}));if(x.agent)sgClose();return}
  box.value='';box.dispatchEvent(new Event('input',{bubbles:true}));sgClose();x.run&&x.run()}
function sgKey(e){if(!SG)return false;const n=SG.L.length;
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();SG.i=(SG.i+(e.key==='ArrowDown'?1:-1)+n)%n;sgPaint();return true}
  if(e.key==='Tab'||(e.key==='Enter'&&!e.shiftKey&&!e.isComposing)){e.preventDefault();sgAccept(SG.i);return true}
  if(e.key==='Escape'){e.preventDefault();sgClose();return true}
  return false}
addEventListener('resize',()=>SG&&sgPlace());
document.addEventListener('mousedown',e=>{if(SG&&e.target.closest('.sug'))e.preventDefault();else if(SG&&e.target!==SG.box)sgClose()});

/* SI's popup on the desktop asks through here and shows the same conversation */
const SPOT={u:0,all:false};
const spotFrom=()=>{if(SPOT.all)return 0;let k=0;for(let i=0;i<MAIN.msgs.length;i++)if(MAIN.msgs[i].r==='u'&&k++===SPOT.u)return i;return MAIN.msgs.length};
function spotPush(){if(!APP||!APP.spotThread)return;const from=spotFrom(),n=MAIN.msgs.length-from+(MAIN.pend||[]).length;
  APP.spotThread({html:n?mthH(from):'',wait:!!MAIN.wait,n,older:from>0,total:MAIN.msgs.length})}
APP&&APP.onSpot&&APP.onSpot({ask:(q,f)=>mainAsk(q,(f||[]).map(x=>({n:'Pasted image',p:x.p,img:1}))),pull:spotPush,
  // read the conversation first, so what came before stays hidden even if this window hasn't shown it yet
  opened:async()=>{if(MAIN.real&&PREF.mainSid){MAIN.sid=MAIN.sid||PREF.mainSid;await pollTranscript(MAIN)}SPOT.u=MAIN.msgs.filter(m=>m.r==='u').length;SPOT.all=false;spotPush()},
  act:(a,v)=>{if(a==='steps'){const k=+v;MAIN.open.has(k)?MAIN.open.delete(k):MAIN.open.add(k);paintMain()}else if(a==='mnew'){SPOT.u=0;mainNew()}else if(a==='all'){SPOT.all=true;spotPush()}else if(a==='stop')mainStop();else if(a==='choose')choose(MAIN,+v);else if(a==='pend')pendAct(MAIN,v);else if(a==='wview'){const m=[...MAIN.msgs].reverse().find(x=>x.r==='w'&&x.u===v);if(m)webGo(MAIN,m)}}});
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function mainAsk(q,att){q=(q||'').trim();const own=!att;att=att||MAIN.att;if(!q&&!att.length||own&&uploading(MAIN))return;if(MAIN.wait){toast('SI is still answering. Stop it, or wait a moment.');return}
  const box=$('#mq');if(box&&own){box.value='';st.mq='';size(box,240);mnPaint(box)}
  // mentions spelled out with the sessions' current titles; nothing that reaches Claude Code starts with # / @ or !
  const qx=q?mnExpand(q,own?'mq':''):'',refs=refsOf(att),full=briefWrap(mnSafe(qx?[qx,refs].filter(Boolean).join(' '):'Attached: '+refs));
  const img=att.filter(a=>a.img).map(srcOf);if(own){MAIN.att=[];paintAtt(MAIN)}
  MAIN.wait=true;MAIN.shown=true;
  // in the app it's on its way like any message to an agent (ui/pend.js); the preview's SI answers at once
  if(APP){const p=addPend(MAIN,full,{show:qx,img});MAIN.pq=full;paintMain();return mainReal(p)}
  MAIN.msgs=[...MAIN.msgs,{...Um(qx),img}];paintMain();
  const {steps,text,after}=brain(q);
  for(const m of steps){await pause(450);if(!MAIN.wait)return;MAIN.msgs.push(m);paintMain()}
  await pause(520);if(!MAIN.wait)return;const live=A('');live.live=true;MAIN.msgs.push(live);
  for(let i=0;i<text.length&&MAIN.wait;){i=Math.min(text.length,i+3+(Math.random()*4|0));live.x=text.slice(0,i);paintMain();await pause(18)}
  live.live=false;live.x=text;MAIN.wait=false;paintMain();if(after)after()}
function mainStop(){if(!MAIN.wait)return;MAIN.wait=false;const l=MAIN.msgs.find(m=>m.live);if(l)l.live=false;
  if(MAIN.real&&MAIN.on){if(!inTmux(MAIN))APP.pty.write('main','\x1b');else{APP.tmux.keys(MAIN.tmux,'Escape');
    // your question was still queued behind other work: Esc stops that work, and Claude Code puts the question back in
    // its input line, unsent. Stop meant the work, so the question goes in now, if the input line holds it and nothing else
    const p=(MAIN.pend||[]).find(x=>x.q==='queued');if(p){MAIN.wait=true;mainResend(p)}}}
  paintMain()}
async function mainResend(p){const r=await APP.tmux.send(MAIN.tmux,p.x,{agent:'claude',only:true,wait:3000}).catch(()=>null);
  if(r&&r.ok&&r.pressed){p.at=r.at;p.ui=Date.now();p.q=null;p.joined=1;if(r.left)p.left=1}else{MAIN.wait=false;await pollTranscript(MAIN)}paintMain()}
async function mainNew(){MAIN.pend=[];MAIN.pq=null;mainStop();if(MAIN.real&&MAIN.on){if(inTmux(MAIN)){await APP.tmux.kill(MAIN.tmux);if(MAIN.pty){APP.pty.kill('main',false);MAIN.pty=0}}else await APP.pty.kill('main',true);MAIN.on=false;tmWatch()}PREF.mainSid=null;savePrefs();MAIN.msgs=[];MAIN.tx=[];MAIN.tf=null;MAIN.tn=0;MAIN.wfrom=null;MAIN.sid=null;paintMain();$('#mq')?.focus()}
/* the scripted SI for the preview: it reads the same sessions and skills you see */
function brain(q){const l=q.toLowerCase(),N=S.filter(needs),Rn=S.filter(s=>s.st==='run'),Rv=S.filter(s=>s.st==='review');
  const where=s=>`**${s.t}** in ${PJ[s.p]?.n||'your home folder'}`;
  const ask=s=>{const m=pending(s);if(!m)return aside(s).toLowerCase();return m.r==='p'?`wants to run \`${m.x}\``:`is asking: ${m.x.split('\n')[0]}`};
  const last=s=>{const L=tailOf(s).map(x=>String(Array.isArray(x)?x[1]:x).replace(/^\u0001/,'')).filter(x=>x.trim());return L.length?L[L.length-1].trim().slice(0,90):''};
  const chg=s=>{const a=s.files.reduce((n,f)=>n+(f.add||0),0),d=s.files.reduce((n,f)=>n+(f.del||0),0);return s.files.length?`${s.files.length} file${s.files.length>1?'s':''} changed, +${a} −${d}`:'no file changes'};
  const look=[Tm('Ran','si status',`${S.length} sessions`)];
  if(/\b(start|spin up|launch|kick off|open)\b/.test(l)&&/\b(session|agent|claude|codex|shell|terminal)\b/.test(l)){
    const ag=/codex/.test(l)?'codex':/shell|terminal/.test(l)?'shell':'claude',p=P.find(x=>l.includes(x.n.toLowerCase())),task=((q.match(/\bto\s+(.+)$/i)||[])[1]||'').replace(/[.!]$/,'');
    if(!p)return {steps:look,text:`Which project? I can start ${AG[ag].n} in any of these: ${P.slice(0,6).map(x=>x.n).join(', ')}${P.length>6?', and more':''}. Try “start ${AG[ag].n} in ${P[0]?.n||'a project'} to …”.`};
    return {steps:[...look,Tm('Ran',`si start --agent ${ag} --project ${p.n}`,'started')],text:`Started ${AG[ag].n} in **${p.n}**${task?` to ${task}`:''}. It's in the sidebar, and I'll tell you when it needs you.`,after:()=>startSession({ag,pid:p.id,q:task,quiet:true})}}
  if(/skill/.test(l)){const top=[...SK].sort((a,b)=>b.tok-a.tok).slice(0,4);
    return {steps:[Tm('Read','~/.agents/skills',`${SK.length} skills`)],text:`You have **${SK.length} skills** in \`~/.agents/skills\`: ${SK.filter(x=>x.cl).length} turned on for Claude Code and ${SK.filter(x=>x.cx).length} for Codex.\n\nThe biggest, by what they add to every conversation:\n${top.map(x=>`- **${x.n}**, about ${(x.tok/1000).toFixed(1)}k tokens`).join('\n')}\n\nAdd or remove them on the Skills page.`}}
  if(/\b(needs?|waiting|blocked|stuck|attention|approve|my turn)\b/.test(l)&&!/everyone|status|overview/.test(l)){
    if(!N.length)return {steps:look,text:`Nothing is waiting on you. ${Rn.length?`${Rn.length} ${Rn.length>1?'sessions are':'session is'} still running.`:'Everything is quiet.'}`};
    return {steps:look,text:`${N.length} ${N.length>1?'sessions are':'session is'} waiting on you:\n${N.map(s=>`- ${where(s)} ${ask(s)}`).join('\n')}\n\nOpen one from the list below, or tell me what to answer.`}}
  const parts=[];
  if(N.length)parts.push(`**Waiting on you**\n${N.map(s=>`- ${where(s)} ${ask(s)}`).join('\n')}`);
  if(Rn.length)parts.push(`**Running**\n${Rn.map(s=>`- ${where(s)}${last(s)?`: ${last(s)}`:''}`).join('\n')}`);
  if(Rv.length)parts.push(`**Ready to review**\n${Rv.map(s=>`- ${where(s)}, ${chg(s)}`).join('\n')}`);
  if(!parts.length)parts.push('No sessions are running. Start one below, or ask me to start one for you.');
  const how=/\b(how|status|everyone|doing|going|overview|summar|update|anything)\b/.test(l);
  return {steps:look,text:parts.join('\n\n')+(how?'':`\n\nThat's everything I can see. In the SI app I'm Claude Code with a view of every session, so I can answer anything about them; this preview scripts a few questions.`)}}
/* the real SI: Claude Code in its own tmux session, resumed across restarts */
async function mainPrep(){const o=await APP.mainPrep(PREF.mainSid||null);if(o.error){toast(o.error);return null}
  Object.assign(MAIN,{real:1,cwdAbs:o.cwd,cwd:tilde(o.cwd),created:MAIN.created||Date.now()});return o}
async function mainStart(firstQ){if(MAIN.on)return false;const o=await mainPrep();if(!o)return null;
  const alive=st.tools.tmux&&((await APP.tmuxList()).names||[]).includes('si-main');
  if(alive&&PREF.mainSid){MAIN.sid=PREF.mainSid;MAIN.on=await spawnReal(MAIN,[],true);return false}
  const resume=!!(PREF.mainSid&&o.has);if(!resume){PREF.mainSid=crypto.randomUUID();savePrefs()}MAIN.sid=PREF.mainSid;
  MAIN.on=await spawnReal(MAIN,['claude','--add-dir',APP.home,...(resume?['--resume',MAIN.sid]:['--session-id',MAIN.sid]),...(firstQ?[firstQ]:[])]);
  return MAIN.on?!!firstQ:null}
// the first question starts SI's Claude Code, as its first prompt; the rest are typed in
async function mainReal(p){const t0=Date.now()+(st.skew||0),used=await mainStart(p.x);
  if(used===null){MAIN.wait=false;p.err="SI's Claude Code didn't start.";paintMain();return}
  if(used){p.at=t0;p.ui=Date.now();p.n0=(MAIN.tx||[]).length;paintMain()}else sendPend(MAIN,p)}
function mainSettle(){if(!MAIN.wait)return;
  // still on its way: SI hasn't got the question yet, let alone answered it
  if((MAIN.pend||[]).some(p=>!p.err&&!/back|left/.test(PQ.state(p,'claude'))))return;
  const k=MAIN.msgs.map(m=>m.r),lu=k.lastIndexOf('u'),la=k.lastIndexOf('a');
  if(la>lu&&Date.now()-(MAIN.lastData||0)>(inTmux(MAIN)?2600:1800)){MAIN.wait=false;MAIN.pq=null;paintMain()}}
setInterval(()=>{if(MAIN.real&&MAIN.sid&&(MAIN.wait||(MAIN.on&&R().v==='home')))pollTranscript(MAIN).then(mainSettle)},1200);

/* where SI, the mascot, sits: above the box on Home, in the margin beside a column of text, or in the sidebar's free space */
window.buddySpot=()=>{if(PREF.buddy==='off'||PREF.buddy==='desk')return null;const r=R(),mr=$('#main').getBoundingClientRect();
  const dlg=$('#modal.on .dlg');
  if(dlg){const d=dlg.getBoundingClientRect();if(d.top>130)return {x:d.left+d.width/2,y:d.top-58,s:.5};if(d.left-mr.left>150)return {x:d.left-76,y:d.top+64,s:.42};return nest()}
  if(r.v==='home'){const h=$('#hb');if(h){const b=h.getBoundingClientRect();if(b.bottom>20&&b.top<innerHeight-20)return {x:b.left+b.width/2,y:b.top+b.height/2,s:MAIN.msgs.length?.76:1}}}
  const col=r.v==='s'?(!r.g&&r.s.tab==='chat'?pq(r.s,'.col'):null):$('#main .page');
  if(col){const c=col.getBoundingClientRect(),g=mr.right-c.right-14,s=Math.min(.9,Math.max(.5,(g-40)/280)),m=92*s;if(g>=140)return {x:c.right+m,y:mr.top+40+m,w:Math.max(0,g-2*m),h:Math.max(0,mr.height-(r.v==='s'?300:160)-m),s}}
  return nest()};
function nest(){if(innerWidth<761||PHONE){const b=$('#top').getBoundingClientRect();return {x:b.right-34,y:b.top+b.height/2,s:.28}}
  const sb=$('#side').getBoundingClientRect(),l=$('#slist'),lb=(l.lastElementChild||l).getBoundingClientRect(),fb=$('#sfoot').getBoundingClientRect(),gap=fb.top-lb.bottom;
  if(gap>=120)return {x:sb.left+66,y:lb.bottom+60,w:Math.max(0,sb.width-132),h:Math.max(0,gap-120),s:.52};
  return {x:sb.right-36,y:fb.top+24,s:.24}}
window.buddyClick=()=>{if(R().v!=='home'){go('home');setTimeout(()=>$('#mq')?.focus(),350)}else $('#mq')?.focus()};
window.buddyMenu=(x,y)=>showCtx(x,y,`<button role="menuitem" data-a="go" data-v="home">${ic('chat')}<span>Talk to SI</span></button>${APP&&APP.buddy?`<button role="menuitem" data-a="bdesk">${ic('upload')}<span>Release to the desktop</span></button>`:`<button role="menuitem" disabled title="Only in the SI app">${ic('upload')}<span>Release to the desktop</span></button>`}<button role="menuitem" data-a="bhide">${ic('eye')}<span>Hide SI</span></button>`);
async function setBuddy(v){if(v==='desk'){if(!APP)return;const r=await APP.buddy(true);if(r&&r.error){toast(r.error);return}toast('SI is on your desktop now. Click it to bring this window up, or right-click it for options.')}
  else if(PREF.buddy==='desk'&&APP)await APP.buddy(false);
  PREF.buddy=v;savePrefs();window.SIM?.hide(v!=='app');segPick('buddy',v);if(v==='off')toast('SI is hidden. Bring it back in Settings.')}
addEventListener('sim:ready',()=>window.SIM.hide((PREF.buddy||'app')!=='app'));
APP&&APP.onBuddyBack&&APP.onBuddyBack(()=>{PREF.buddy='app';savePrefs();window.SIM?.hide(false);segPick('buddy','app')});
APP&&APP.onCursor&&APP.onCursor((x,y)=>window.SIM?.cursor(x,y));
if(APP&&APP.pointerOut){document.documentElement.addEventListener('mouseleave',()=>APP.pointerOut(true));document.documentElement.addEventListener('mouseenter',()=>APP.pointerOut(false))}

/* sictl: what SI (and you) can ask the running app from a terminal */
// a project's name, or a folder's path: its project, and the folder in it to start in
async function whereOf(pj){pj=String(pj||'').trim();let p=null,cwd='';
  if(/^[~/]/.test(pj)){const n=await resolvePath(tilde(absOf(pj)));if(!n||!n.d)return {error:`No folder at ${pj}.`};p=ensureProject(n);if(n!==p.node)cwd=tilde(n.abs||absOf(pj))}
  else if(pj){const L=pj.toLowerCase();p=P.find(x=>x.n.toLowerCase()===L)||P.find(x=>x.n.toLowerCase().includes(L));if(!p)return {error:`No project called ${pj}. Projects: ${P.map(x=>x.n).join(', ')}.`}}
  return {p:p||ensureProject(ROOT),cwd}}
const findS=id=>{id=String(id||'');const l=id.toLowerCase();return SS[id]||S.find(s=>s.tmux===id||s.tmux==='si-'+id||s.t.toLowerCase()===l)||S.find(s=>s.t.toLowerCase().includes(l))};
APP&&APP.onCtl&&APP.onCtl(async q=>{try{switch(q.cmd){
  case 'status':return {sessions:S.map(s=>({id:s.id,title:s.t,agent:AG[s.ag].n,project:PJ[s.p]?.n||'',folder:s.cwdAbs?tilde(s.cwdAbs):(s.cwd||PJ[s.p]?.path||''),branch:s.br||'',state:STL[s.st]||s.st,waiting:needs(s)?aside(s):'',ask:s.ask?{q:s.ask.q||'',ctx:s.ask.ctx||'',options:(s.ask.opts||[]).map(o=>o.label)}:null,tmux:s.tmux||'',last:(s.lines||[]).slice(-1)[0]||'',asked_by:s.askedBy?{id:s.askedBy.id||null,title:s.askedBy.id?(SS[s.askedBy.id]?.t||s.askedBy.t||''):'a terminal'}:null}))};
  // exact: by id alone, for the session a command ran in (SI_SESSION); ask: where that ask's message is (ui/pend.js)
  case 'info':{const s=q.exact?(Object.hasOwn(SS,String(q.id))?SS[String(q.id)]:null):findS(q.id);if(!s)return {error:`No session matches ${q.id}. Run status to see them.`};const p=q.ask?(s.pend||[]).find(x=>x.ask===q.ask):null;
    return {id:s.id,title:s.t,ag:s.ag,cwd:s.cwdAbs||'',sid:s.sid||null,created:s.created||0,since:s.txSince||(s.created||0)-5000,file:s.tf||null,tmux:st.tools.tmux?s.tmux:'',lines:s.lines||[],project:s.main?'':PJ[s.p]?.n||'',ended:ended(s),askedBy:s.askedBy||null,pend:p?{state:PQ.state(p,s.ag),err:p.err||''}:null}}
  // another agent's question (app/asks.js), on the chat's own way in: in order, queued, never into a question
  case 'asksend':{const s=Object.hasOwn(SS,String(q.id))?SS[String(q.id)]:null;if(!s||s.main)return {error:`No session matches ${q.id}.`};if(ended(s))return {error:`${s.t} has ended.`};
    const p=addPend(s,String(q.text||''),{ask:q.ask});if(!p)return {error:`${s.t} can't be asked.`};if(s.reviving)p.later=1;else sendPend(s,p);paintSession(s);return {ok:true,title:s.t}}
  // a fresh, read-only agent with the question as its first prompt, in the asker's folder unless it said another
  case 'askstart':{const ag=q.agent==='codex'?'codex':'claude';if(!st.tools[ag])return {error:`${AG[ag].n} isn't installed on this computer.`};
    const L=q.like&&Object.hasOwn(SS,String(q.like))&&!SS[q.like].main?SS[q.like]:null,w=L?{p:PJ[L.p]||ensureProject(ROOT),cwd:L.cwdAbs?tilde(L.cwdAbs):''}:await whereOf(q.where);if(w.error)return w;
    const id=await startSession({ag,pid:w.p.id,cwd:w.cwd,q:String(q.text||''),t:ttl(String(q.question||'').trim())||'A question',ro:true,askedBy:q.from&&q.from.id?{id:q.from.id,t:q.from.title||''}:{id:null,t:''},quiet:true});
    return id?{id,title:SS[id].t,project:w.p.n}:{error:'The helper did not start.'}}
  case 'send':{const s=findS(q.id);if(!s)return {error:`No session matches ${q.id}.`};if(s===MAIN)return {error:"That's SI itself."};if(s.st==='done')return {error:`${s.t} has ended.`};if(!q.text)return {error:'Nothing to send.'};send(s,q.text);paint();return {ok:true,title:s.t}}
  case 'start':{const ag=['claude','codex','gemini','shell'].includes(q.agent)?q.agent:'claude',w=await whereOf(q.project);if(w.error)return w;const p=w.p;
    const id=await startSession({ag,pid:p.id,q:q.task||'',wt:!!q.worktree&&!!p.br,cwd:w.cwd,quiet:true});return id?{id,title:SS[id].t,project:p.n}:{error:'The session did not start.'}}
  case 'open':{const s=findS(q.id);if(!s)return {error:`No session matches ${q.id}.`};go('session-'+s.id);return {ok:true,title:s.t}}
  case 'notify':toast(q.text||'');window.SIM?.say(q.text||'');return {ok:true}
  // asking SI from a terminal or the phone: as if typed into its box; the answer shows in its conversation
  case 'ask':{if(!q.text)return {error:'Nothing to ask.'};if(MAIN.wait)return {error:'SI is still answering.'};const n=MAIN.msgs.length;mainAsk(q.text,[]);return {ok:true,after:n}}
  // what a phone needs from this window's settings: which conversation is SI's own
  case 'prefs':{if(q.mainSid&&!PREF.mainSid&&/^[\w-]{8,}$/.test(q.mainSid)){PREF.mainSid=q.mainSid;savePrefs()}return {mainSid:PREF.mainSid||null}}
  default:return autoCtl(q)}}catch(e){return {error:String(e&&e.message||e)}}});


/* projects: the file manager */
V.files=()=>fmH();
V.project=r=>fmH();

/* agents */
let SK=[],LK={cl:false,cx:false},HUB=[];
function initAgentsDemo(){SK=SKD.map(([n,tok,d])=>({n,tok,d,aws:/aws|amazon/.test(n),cl:!MISS.includes(n)?'copy':null,cx:null}));
  HUB=Object.keys(HUB_FILES).map(rel=>({rel,txt:HUB_FILES[rel]}));initMemory()}
async function initAgentsApp(){const [s]=await Promise.all([APP.skills(),initMemory()]);
  SK=(s.skills||[]).map(x=>({n:x.name,tok:x.tokens,d:x.desc,aws:/aws|amazon/.test(x.name),cl:x.claude,cx:x.codex}))}
const tok=k=>SK.filter(x=>x[k]).reduce((t,x)=>t+x.tok,0);
const toolRow=(k,a,n,state,act)=>`<div class="row tool">${logo(a,'l20')}<div class="rm"><b>${n}</b><small class="wrap">${state}</small></div>${act}</div>`;
V.agents=()=>{const cl=SK.filter(x=>x.cl).length,cx=SK.filter(x=>x.cx).length,miss=k=>SK.filter(x=>!x[k]).length,copies=SK.filter(x=>x.cl==='copy').length;
  const clState=!st.tools.claude?'Not installed':LK.cl||(cl===SK.length&&!copies)?'Every skill links to ~/.agents.':`Sees ${cl} of your ${SK.length} skills${copies?`, ${copies} as separate copies`:''}. ${miss('cl')} ${miss('cl')===1?'is':'are'} missing.`;
  const cxState=!st.tools.codex?'Not installed':LK.cx||cx===SK.length?'Every skill links to ~/.agents.':cx?`Sees ${cx} of your ${SK.length} skills.`:`Not linked, so it sees none of your ${SK.length} skills.`;
  const linkBtn=(k,on)=>on?'<span class="ra">Linked</span>':`<button class="btn" data-a="link" data-v="${k}">Link missing skills</button>`;
  return `<div class="page">${hdr({t:'Agents',sub:'~/.agents holds the instructions, skills and settings every agent reads. Each tool links to it, so one change reaches all of them.'})}
${aiSecH()}
<section class="sec"><div class="sh"><h2>Tools</h2></div><div class="box">${toolRow('cl','claude','Claude Code',clState,st.tools.claude?linkBtn('cl',LK.cl||!miss('cl')):'')}${toolRow('cx','codex','Codex',cxState,st.tools.codex?linkBtn('cx',LK.cx||!miss('cx')):'')}${toolRow('gm','gemini','Gemini CLI',st.tools.gemini?'Installed. Gemini reads GEMINI.md, which SI can point at AGENTS.md.':'Not installed','')}</div></section>
${connSecH()}
<section class="sec"><div class="sh"><h2>Skills</h2><button class="lk" data-a="addskill" style="margin-left:auto">${ic('plus')}Add skill</button></div><div class="box"><a class="row" href="#skills"><div class="rm"><b>${SK.length} skills</b><small>${SK.filter(x=>x.aws).length} are for AWS. Claude loads about ${tok('cl').toLocaleString('en')} tokens of their descriptions into every session.</small></div>${ic('chev','chev')}</a></div></section>
<section class="sec"><div class="sh"><h2>Memory</h2></div><div class="box"><a class="row" href="#memory"><div class="rm"><b>${memLine()}</b><small>${memN()?`Kept in ${esc(MEM.dir)}. ${MEM.share?'Every agent reads them.':'Only SI reads them.'}`:'SI keeps what it learns about how you work and about each project.'}</small></div>${ic('chev','chev')}</a></div></section></div>`};
const skrows=()=>{const q=st.sq.toLowerCase(),L4=SK.filter(x=>(st.sf==='all'||(st.sf==='aws')===x.aws)&&(x.n+x.d).toLowerCase().includes(q));
  const t=(x,k,l)=>`<span class="tg-c"><button class="tg" data-a="tg" data-v="${esc(x.n)}" data-k="${k}" aria-pressed="${!!x[k]}" aria-label="${esc(x.n)} for ${l}"${APP&&x[k]==='copy'?' disabled title="A separate copy; remove it from the tool folder to link it"':''}></button></span>`;
  return `<div class="skh"><span>Skill</span><span class="tk">Tokens</span><span>Claude</span><span>Codex</span><span class="rmh"></span></div>${L4.length?L4.map(x=>`<div class="row sk"><div class="rm"><b>${esc(x.n)}</b><small>${esc(x.d)}</small></div><span class="tk num">${x.tok}</span>${t(x,'cl','Claude Code')}${t(x,'cx','Codex')}<button class="ib" data-a="skrm" data-v="${esc(x.n)}" aria-label="Remove ${esc(x.n)}">${ic('trash')}</button></div>`).join(''):'<div class="empty"><b>No skills match</b></div>'}`};
const MAXT=()=>SK.reduce((t,x)=>t+x.tok,0)||1;
const budget=()=>[['cl','Claude Code'],['cx','Codex']].map(([k,n])=>{const t=tok(k),a=SK.filter(x=>x[k]&&x.aws).reduce((s,x)=>s+x.tok,0);return `<div><small>${n}</small><b class="num">${t.toLocaleString('en')} tokens</b><div class="bar" role="img" aria-label="${a} of them from AWS skills"><i class="q" style="width:${a/MAXT()*100}%"></i><i style="width:${(t-a)/MAXT()*100}%"></i></div><small>${t?`${a.toLocaleString('en')} from AWS skills`:'No skills reach it'}</small></div>`}).join('');
V.skills=()=>`<div class="page">${hdr({back:['agents','Agents'],t:'Skills',sub:`${SK.filter(x=>x.aws).length} of your ${SK.length} skills are for AWS. Every enabled skill puts its description into every session, used or not.`,act:`${APP?'':'<button class="btn gh" data-a="awsoff">Turn off AWS for Claude</button>'}<button class="btn pri" data-a="addskill">${ic('plus')}Add skill</button>`})}
<div class="box split" id="skb">${budget()}</div>
<div class="ctrl" style="margin-top:24px"><input class="inp" id="sq" type="search" placeholder="Filter skills" aria-label="Filter skills" value="${esc(st.sq)}"><div class="seg" role="group" aria-label="Show">${[['all','All'],['aws','AWS'],['other','Other']].map(([k,l])=>`<button class="${st.sf===k?'on':''}" data-a="sf" data-v="${k}" aria-pressed="${st.sf===k}">${l}</button>`).join('')}</div></div>
<div class="box" id="skr">${skrows()}</div><p class="hint" style="margin-top:12px">Names and sizes come from ~/.agents/skills on this machine. Tokens are estimated as description length divided by four.</p></div>`;
/* memory: what SI has learned about how you work (you.md) and about each project, in ~/.agents/si/memory. SI adds to
   it as it works; here you read it, change a note, delete one or add your own. The files can change underneath (SI,
   or si remember in a terminal): the page follows, except while you're writing a note */
let MEM={you:[],projects:[],share:false,dir:'~/.agents/si/memory'};
async function initMemory(){if(!APP){if(typeof MEMD!=='undefined'&&!MEM.demo)MEM={share:false,dir:'~/.agents/si/memory',...structuredClone(MEMD),demo:1};return}
  const r=await APP.memory.list();if(r&&!r.error)MEM=r}
const memN=()=>MEM.you.length+MEM.projects.reduce((t,p)=>t+p.notes.length,0);
const nof=(n,w)=>`${n} ${w}${n===1?'':'s'}`;
const memLine=()=>{const n=MEM.you.length,m=MEM.projects.length;return n||m?`${nof(n,'note')} about you and ${nof(m,'project')}`:'No notes yet'};
const mday=d=>{const m=/^(\d{4})-(\d\d)-(\d\d)$/.exec(d||'');return m?`${+m[3]} ${MON[+m[2]-1]}${+m[1]!==new Date().getFullYear()?' '+m[1]:''}`:''};
const memOf=p=>p?MEM.projects.find(x=>x.n===p)?.notes||[]:MEM.you;
// a note is known by its line, not its place: the file may have changed since the page was drawn
const nkey=x=>x.raw??x.x;
const memAt=(p,k)=>memOf(p).findIndex(x=>nkey(x)===k);
const editing=(p,k)=>!!st.medit&&st.medit.p===p&&st.medit.k===k;
const noteEd=(p,k,x)=>`<form class="row note ed" data-p="${esc(p)}"><textarea class="ni" rows="1" aria-label="${k==null?'New note':'Note'}" placeholder="One short fact, like: The physics tests need --release to show the bug.">${esc(x)}</textarea><div class="nact"><button type="button" class="btn gh" data-a="mcancel">Cancel</button><button class="btn pri">Save</button></div></form>`;
const noteH=(p,x)=>{const k=nkey(x);if(editing(p,k))return noteEd(p,k,x.x);const meta=[mday(x.date),x.src].filter(Boolean).join(' · ');
  return `<div class="row note" data-p="${esc(p)}" data-k="${esc(k)}"><div class="rm"><p class="nx">${esc(x.x)}</p>${meta?`<small>${esc(meta)}</small>`:''}</div><button class="ib" data-a="medit" aria-label="Change this note">${ic('pencil')}</button><button class="ib" data-a="mrm" aria-label="Delete this note">${ic('trash')}</button></div>`};
const memGroup=(p,t,notes,first)=>`<section class="sec${first?' first':''}"><div class="sh"><h2>${esc(t)}</h2><button class="lk" data-a="madd" data-v="${esc(p)}" style="margin-left:auto">${ic('plus')}Add a note</button></div><div class="box">${notes.map(x=>noteH(p,x)).join('')}${editing(p,null)?noteEd(p,null,''):notes.length?'':'<div class="row"><p class="hint">No notes yet</p></div>'}</div></section>`;
V.memory=()=>`<div class="page">${hdr({back:['agents','Agents'],t:'Memory',sub:'What SI knows about how you work and about each project.',
  act:`${flMemH()}<label class="shr">Share with every agent<button class="tg" data-a="mshare" aria-pressed="${!!MEM.share}" aria-describedby="mshh"></button></label>`})}
${!memN()&&!editing('',null)?`<section class="sec first"><div class="box"><div class="empty"><b>Nothing kept yet</b><p>As SI works, it keeps short notes here: how you like things done, and the facts, decisions and gotchas of each project. Tell it to remember something, or add a note yourself.</p><p><button class="btn" data-a="madd" data-v="">Add a note about you</button></p></div></div></section>`
  :memGroup('','You',MEM.you,1)+MEM.projects.map(p=>memGroup(p.n,p.n,p.notes)).join('')}
<p class="hint" style="margin-top:20px">SI reads these before it answers. Plain text in ${esc(MEM.dir)}, a note to a line, never secrets. <span id="mshh">Share with every agent adds a line to ~/.agents/AGENTS.md telling Claude Code, Codex and the others to read the notes for their project.</span></p></div>`;
// repaint in place, where you were. While you write a note the page holds still, and catches up once you're done
function memPaint(force){const v=R().v;if(v!=='memory'&&v!=='agents')return;if(!force&&st.medit&&v==='memory'){st.memStale=1;return}
  const y=main.scrollTop;main.innerHTML=V[v]();main.scrollTop=y;st.memStale=0}
const nsize=t=>{t.style.height='auto';const h=t.scrollHeight+2;t.style.height=Math.min(h,200)+'px';t.style.overflowY=h>200?'auto':'hidden'};
function memEdit(p,k){st.medit={p,k};memPaint(true);const t=$('#main .note.ed .ni');if(t){nsize(t);t.focus();t.setSelectionRange(t.value.length,t.value.length)}}
function memDone(){st.medit=null;memPaint(true)}
const today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
async function memSave(f){const p=f.dataset.p,k=st.medit?.k,x=f.querySelector('.ni').value.replace(/\s+/g,' ').trim();
  if(k!=null&&!x)return memDel(p,k);if(!x)return memDone();
  const i=k==null?-1:memAt(p,k),old=memOf(p)[i];
  if(k!=null&&!old){toast('That note changed meanwhile. Look again.');return memDone()}
  if(old&&old.x===x)return memDone();
  if(APP){const r=old?await APP.memory.edit(p,i,old.raw,x):await APP.memory.add(p,x);await initMemory();if(r.error)toast(r.error);else if(r.dup)toast('That note is already there')}
  else if(old)old.x=x;else if(!memOf(p).some(n=>n.x===x)){if(p&&!MEM.projects.some(q=>q.n===p))MEM.projects.push({n:p,notes:[]});memOf(p).push({x,date:today(),src:'added by you'})}
  memDone()}
async function memDel(p,k){const i=memAt(p,k),x=memOf(p)[i];st.medit=null;if(!x)return memPaint(true);
  let u=null;if(APP){const r=await APP.memory.remove(p,i,x.raw);await initMemory();if(r.error){toast(r.error);return memPaint(true)}u=r.undo}
  else{memOf(p).splice(i,1);MEM.projects=MEM.projects.filter(q=>q.notes.length)}
  memPaint(true);toast('Note deleted',{undo:async()=>{
    if(APP){const r=await APP.memory.restore(p,i,x.raw,u);if(r.error)return toast(r.error);await initMemory()}
    else{if(p&&!MEM.projects.some(q=>q.n===p))MEM.projects.push({n:p,notes:[]});memOf(p).splice(i,0,x)}
    memPaint()}})}
async function memShare(b){const on=!MEM.share;b.setAttribute('aria-pressed',on);
  if(APP){const r=await APP.memory.share(on);if(r.error){b.setAttribute('aria-pressed',!on);return toast(r.error)}await initAgentsApp()}else MEM.share=on;
  toast(on?'Every agent now reads these notes':'Only SI reads these notes now')}

/* sessions */
const mk=o=>({tab:'chat',files:[],msgs:[],busy:false,auto:false,q:[],att:[],draft:'',fi:0,open:new Set(),since:Date.now(),...o});
Object.assign(MAIN,mk({id:'main',t:'SI',ag:'claude',p:'home',main:true,st:'run',tmux:'si-main'}));SS.main=MAIN;
const shd=s=>{const p=PJ[s.p],nf=s.files.length;return `<div class="tt"><b>${logo(s.ag)}<span style="overflow:hidden;text-overflow:ellipsis">${esc(s.t)}</span>${stDot(s)}</b><small>${s.askedBy?`${askedH(s)} · `:''}${AG[s.ag].n}${s.aiN?` on ${esc(s.aiN)}`:''} in <a href="#project-${p.id}">${esc(s.cwd&&s.cwd!==p.path?s.cwd:p.n)}</a>${s.br?`, on <code>${esc(s.br)}</code>`:''}${s.wt?' in its own worktree':''}</small></div>
<div class="seg" role="tablist" aria-label="View">${[['chat','Chat'],['term','Terminal'],['web','Browser'],['changes','Changes']].map(([k,l])=>s.ag==='shell'&&k==='chat'?'':`<button class="${s.tab===k?'on':''}" role="tab" aria-selected="${s.tab===k}" data-a="tab" data-v="${k}" aria-label="${l}${k==='web'&&s.wnew?', new page':''}">${k==='chat'?ic('chat'):k==='term'?ic('term'):k==='web'?ic('globe'):ic('branch')}<span class="tl">${l}</span>${k==='changes'&&nf?` <span class="n">${nf}</span>`:''}${k==='web'&&s.wnew?'<span class="wdot" aria-hidden="true"></span>':''}</button>`).join('')}</div><button class="ib" data-a="menu" aria-label="More actions" aria-haspopup="menu">${ic('dots')}</button>${s.menu?`<div class="menu" role="menu">${s.br?`<button role="menuitem" data-a="copybr">${ic('branch')}Copy branch name</button>`:''}<button role="menuitem" data-a="go" data-v="project-${p.id}">${ic('folder')}Open in Projects</button>${s.grp?`<button role="menuitem" data-a="gout">${ic('open')}Take out of group</button>`:''}${s.st!=='done'?`<hr><button role="menuitem" class="mi" data-a="end">${ic('stop')}End session</button>`:''}</div>`:''}`};
const DONE={allow:'Allowed',always:'Always allowed',deny:'Denied',auto:'Allowed automatically'};
// SI's memory commands, told apart from other commands: Recalled 3 notes, Remembered a note about pixel-garden
const memSum=g=>{const pr=[],rc=g.filter(m=>m.k==='Recalled'),cnt=rc.map(m=>parseInt(m.d)).filter(n=>!isNaN(n)),n=cnt.reduce((t,x)=>t+x,0);
  if(rc.length)pr.push(cnt.length?`recalled ${n?`${n} note${n>1?'s':''}`:'no notes'}`:'recalled notes');
  for(const [k,v] of [['Remembered','remembered'],['Forgot','forgot']]){const ms=g.filter(m=>m.k===k);if(!ms.length)continue;const ab=[...new Set(ms.map(m=>m.d.replace(/,.*/,'')))];
    pr.push(`${v} ${ms.length>1?ms.length+' notes':'a note'}${ab.length===1?' '+ab[0]:''}`)}
  return pr};
const MEMK=['Recalled','Remembered','Forgot'];
// the tools that make pages (the chat's View rows): said in words, not by their names
const PGT=k=>/claude[-_]artifacts(__|\.|\/)(publish_version|publish_files|edit_version|create_from_type)$/.test(k)?'Art':/claude_ai_Claude_Docs(__|\.|\/)(batch|update|create)$/i.test(k)?'Doc':k;
const sum=g=>{const run=g.find(m=>m.run);if(run)return `Running ${run.x}, ${run.d}`;const c={};g.forEach(m=>{const k={Bash:'Ran',Grep:'Search',Glob:'Search',Write:'Create',MultiEdit:'Edit'}[m.k]||PGT(m.k);c[k]=(c[k]||0)+1});const ed=(c.Edit||0)+(c.Create||0),n=(k,w)=>`${k} ${w}${k>1?'s':''}`,pr=memSum(g);
  if(c.Read)pr.push(`read ${n(c.Read,'file')}`);if(c.Search)pr.push(`searched ${c.Search>1?c.Search+' times':'once'}`);if(ed)pr.push(`edited ${n(ed,'file')}`);if(c.Ran)pr.push(`ran ${n(c.Ran,'command')}`);
  if(c.Art)pr.push(`published ${c.Art>1?c.Art+' artifact versions':'an artifact'}`);if(c.Doc)pr.push(`wrote in a doc${c.Doc>1?' '+c.Doc+' times':''}`);
  const other=Object.keys(c).filter(k=>!['Read','Search','Edit','Create','Ran','Art','Doc',...MEMK].includes(k));if(other.length)pr.push(`used ${other.join(', ')}`);const t=pr.join(', ');return t.charAt(0).toUpperCase()+t.slice(1)};
const stp=m=>`<div class="stp"><span class="v">${esc(m.k)}</span>${m.mem==='remember'||m.mem==='forget'?`<span class="nt">${esc(m.x)}</span>`:`<code>${esc(m.x)}</code>`}${m.d?`<span class="m">${esc(m.d)}</span>`:''}${m.o?`<pre>${esc(m.o)}</pre>`:''}</div>`;
function msgH(s,m){if(m.r==='b')return briefH(m);if(m.r==='f'||flIs(m))return flH(s,m);if(m.r==='u'){const a=ASK.parse(m.x);if(a)return `<div class="mu">${mnShow(esc(a.q))}</div><div class="qn">${askFrom(a)}</div>`;const {x,L}=userImgs(m);return `<div class="mu${x?'':' only'}">${L.length?`<div class="mimg">${L.map(u=>imgTag(u,'Image you sent')).join('')}</div>`:''}${mnShow(esc(x))}</div>`}
  if(m.r==='a')return `<div class="ma${m.live?' live':''}">${md(m.x)}${m.live?'<span class="caret"></span>':''}</div>`;
  if(m.r==='p')return m.done?`<div class="done">${ic('check')}<span>${DONE[m.done]} <code>${esc(m.x)}</code></span></div>`:`<div class="ask"><h3><span class="dot nd"></span>Allow ${AG[s.ag].n} to run this command?</h3><pre class="cmd">${esc(m.x)}</pre>${m.why?`<p>${esc(m.why)}</p>`:''}<div class="acts"><button class="btn pri" data-a="perm" data-v="allow">Allow</button><button class="btn" data-a="perm" data-v="always">Always allow in ${esc(PJ[s.p].n)}</button><button class="btn gh" data-a="perm" data-v="deny">Deny</button></div></div>`;
  if(m.r==='q')return `<div class="ma">${md(m.x)}</div>${m.done?'':`<div class="opts">${m.o.map((o,i)=>`<button class="btn" data-a="ans" data-v="${i}">${esc(o)}</button>`).join('')}</div>`}`;
  if(m.r==='n')return `<div class="done">${esc(m.x)}</div>`;if(m.r==='w')return webRow(m);return ''}
/* the chat as blocks: one message, or a run of tool steps. Each block carries a key and a signature of what it shows,
   so the painter can keep what's on screen and rebuild only blocks that are new or changed (always at the end).
   A long chat shows its last CHUNK blocks, with a button for earlier ones. */
const CHUNK=150;
const msig=m=>m?`${m.r}${m.x?m.x.length:0}${m.live?'L':''}${m.done||''}${m.run?'R':''}${m.d||''}${m.img?m.img.length:''}${m.r==='w'?m.u+m.t:''}`:'';
const blkH=b=>`<div class="blk" data-k="${b.k}" data-s="${esc(b.sig)}">${b.html()}</div>`;
// the terminal's key hints mean nothing on a button
const optLabel=l=>l.replace(/\s*\((esc|y|a|n|p|tab|enter|shift\+tab|ctrl\+[a-z])\)\s*$/i,'');
async function choose(s,i){const a=s&&s.ask,o=a&&a.opts[i];if(!o||s.choosing!=null||!APP)return;s.choosing=i;s===MAIN?paintMain():paintSession(s);spotPush&&MAIN===s&&spotPush();
  const r=await APP.tmux.choose(s.tmux,i,o.label);s.choosing=null;
  if(r.error){toast(r.error)}else{s.ask=null;if(s.st==='approve'){s.st='run';s.since=Date.now()}
    // "No, and tell it what to do differently" waits for words: the box below is where they go
    if(/tell .* differently|suggest changes|type something|something else/i.test(o.label))setTimeout(()=>(s.main?$('#mq'):pq(s,'.ci'))?.focus(),60)}
  paint();if(s===MAIN){paintMain();spotPush()}}
function chatBlocks(s,from=0){const B=[];let g=null;
  // a page shows once, at the last place the agent touched it (pages.js)
  const lastW=new Map();for(let i=from;i<s.msgs.length;i++)if(s.msgs[i].r==='w')lastW.set(s.msgs[i].u,i);
  for(let i=from;i<s.msgs.length;i++){const m=s.msgs[i];
    if(m.r==='w'&&lastW.get(m.u)!==i)continue;
    if(m.r==='t'){if(!g){g={k:'g'+i,i,ms:[]};B.push(g)}g.ms.push(m);continue}
    g=null;B.push({k:'m'+i,i,sig:msig(m),html:()=>msgH(s,m)})}
  for(const b of B)if(b.ms){const ms=b.ms,o=s.open.has(b.i)||ms.some(m=>m.run);
    b.sig=`${ms.length}${o?'o':''}${msig(ms[ms.length-1])}${msig(ms.find(m=>m.run))}`;
    b.html=()=>`<div class="steps${o?' open':''}"><button data-a="steps" data-v="${b.i}" aria-expanded="${o}">${ic('chev')}<span>${esc(sum(ms))}</span></button><div class="sl">${ms.map(stp).join('')}</div></div>`}
  if(!from&&s.wfrom==null)s.wfrom=B.length>CHUNK?B[B.length-CHUNK].i:0;
  const wf=from?0:s.wfrom,shown=B.filter(b=>b.i>=wf),hid=B.length-shown.length,out=hid?[{k:'more',sig:''+hid,html:()=>`<button class="more" data-a="more">${ic('history')}Show earlier messages</button>`}]:[];
  out.push(...shown);
  for(const p of s.pend||[])out.push({k:'q'+p.id,sig:PQ.state(p,s.ag)+(p.err||''),html:()=>pendH(s,p)});
  const x=(k,html)=>out.push({k,sig:'',html:()=>html});
  if(s.real&&!s.msgs.length&&!s.pend?.length&&!s.main)x('x-empty',`<div class="empty"><b>${s.ag==='claude'||s.ag==='codex'?'Waiting for the first reply':'No chat for this session'}</b><p>${s.ag==='claude'||s.ag==='codex'?`The conversation appears here as ${AG[s.ag].n} writes its transcript. Type below, or use the terminal.`:'Use the terminal.'}</p></div>`);
  if(s.real&&s.st==='approve'){const a=s.ask,term=`data-a="${s.main?'mterm':'tab'}" data-v="term"`;
    out.push({k:'x-ask',sig:JSON.stringify(a||0)+(s.choosing??''),html:()=>a?`<div class="ask" role="group" aria-label="${esc(a.q)}"><h3><span class="dot nd"></span>${esc(a.q)}</h3>${a.ctx?`<pre class="askc">${esc(a.ctx)}</pre>`:''}<div class="aopts">${a.opts.map((o,i)=>`<button class="aopt" data-a="choose" data-v="${i}"${s.choosing!=null?' disabled':''}${s.choosing===i?' aria-busy="true"':''}><span class="k">${i+1}</span><span>${esc(optLabel(o.label))}</span></button>`).join('')}</div><button class="lnk" ${term}>Open in Terminal</button></div>`
      :`<div class="ask"><h3><span class="dot nd"></span>${s.main?'SI':AG[s.ag].n} is asking in the terminal</h3><p>It's waiting for a choice the chat view can't show yet.</p><div class="acts"><button class="btn pri" ${term}>Answer in Terminal</button></div></div>`})}
  if(s.busy&&!s.real&&!s.msgs.some(m=>m.live||m.run))x('x-work',`<div class="working"><span class="alive"></span>Working…</div>`);
  if(s.main&&s.wait&&!s.msgs.some(m=>m.live))x('x-mwork',`<div class="mwork"><span class="alive"></span>SI is looking…</div>`);
  return out}
// what you sent that the agent hasn't taken in yet: your own bubble, quieter, and under it where it is (ui/pend.js)
function pendH(s,p){const k=PQ.state(p,s.ag),bad=/notsent|back|left/.test(k),a=ASK.parse(p.show??p.x),b=a?`<div class="mu">${mnShow(esc(a.q))}</div>`:msgH(s,{r:'u',x:p.show??p.x,img:p.img});if(k==='took')return a?msgH(s,{r:'u',x:p.x}):b;
  const act=(a,l)=>`<button type="button" class="lnk" data-a="pend" data-v="${a}:${p.id}">${l}</button>`;
  const t=k==='notsent'?`<b>Not sent.</b> ${esc(p.err)} ${act('retry','Retry')} ${act('drop','Remove')}`:bad?`<b>Not sent.</b> It's ${k==='back'?'back':'still'} in the input line. ${act('now','Send now')}`
    :k==='held'?'Sends once you answer the question below':k==='queued'?'Queued':'Sending';
  return b.replace('class="mu','class="mu q'+(bad?' bad':''))+`<div class="qn${bad?' bad':''}">${a?askFrom(a)+' · ':''}${t}</div>`}
function chatH(s,from=0){return chatBlocks(s,from).map(blkH).join('')}
// paint into a column: keep the blocks that match, rebuild from the first that doesn't. Returns the blocks that are new.
function paintChat(col,s,from=0){const want=chatBlocks(s,from),have=[...col.children];let i=0;
  while(i<want.length&&i<have.length&&have[i].dataset.k===want[i].k&&have[i].dataset.s===want[i].sig)i++;
  if(i===want.length&&i===have.length){s.dirty=0;return []}
  // you're selecting text in what would be rebuilt: wait until you're done
  const sel=getSelection();if(sel&&!sel.isCollapsed&&have.slice(i).some(e=>e.contains(sel.anchorNode)||e.contains(sel.focusNode))){s.dirty=1;return null}
  const old=new Set(have.map(e=>e.dataset.k));for(const e of have.slice(i))e.remove();
  const tp=document.createElement('template');tp.innerHTML=want.slice(i).map(blkH).join('');const add=[...tp.content.children];col.append(tp.content);s.dirty=0;
  return add.filter(e=>!old.has(e.dataset.k))}
document.addEventListener('selectionchange',()=>{if(!getSelection().isCollapsed)return;shown().forEach(x=>{if(x.dirty)paintSession(x)});if(MAIN.dirty)paintMain()});
const ended=s=>!!(s.real&&s.st==='done'&&!s.main);
const replyTo=s=>ended(s)?`Write to ${canResume(s)?'resume':'restart'} ${AG[s.ag].n}`:`Reply to ${AG[s.ag].n}`;
const comp=s=>`<div class="comp"><div class="cbox glow"><div class="att"></div><textarea class="ci" rows="1" placeholder="${replyTo(s)}" aria-label="${replyTo(s)}">${esc(s.draft)}</textarea><div class="crow"><button class="ib" data-a="attach" aria-label="${PHONE?'Attach photos or files from this phone':'Attach files from Files'}">${ic('clip')}</button>${s.real?`<span class="mode">${ended(s)?(canResume(s)?'Resumes the session':'Starts it again'):'Sends to the terminal'}</span>`:'<button class="mode" data-a="auto"></button>'}<button class="send" data-a="send"></button></div></div></div>`;
const termHTML=s=>s.real&&s.st==='done'?endH(s):s.real?`<div class="term"><div class="tbar"><span>${st.tools.tmux?`tmux ${esc(s.tmux)}`:'Terminal'}</span><span>${esc(s.cwd||PJ[s.p].path)}</span></div><div class="xt${inTmux(s)?' tm':''}"></div>${PHONE?KEYS:''}</div>`:`<div class="term"><div class="tbar"><span>tmux ${esc(s.tmux)}</span><span>${esc(s.wt||s.cwd||PJ[s.p].path)}</span></div><div class="tout"></div><label class="tin"><span>${s.ag==='shell'?'$':'›'}</span><input class="ti" autocomplete="off" spellcheck="false" aria-label="Type into the terminal" placeholder="${s.ag==='shell'?'Type a command, or help':'Type to the agent; 1, 2 or 3 answers a prompt'}"></label></div>`;
const canResume=s=>!!(s.sid&&(s.ag==='claude'||s.ag==='codex'));
const endH=s=>`<div class="tend"><div class="empty"><b>This session has stopped</b><p>Its terminal is gone, for example after a restart. ${canResume(s)?`${AG[s.ag].n} can pick the conversation back up where it left off.`:'It can start again in the same folder.'}</p><button class="btn pri" data-a="revive">${canResume(s)?'Resume':'Start again'}</button></div></div>`;
function termOf(s){if(s.ag==='shell')return s.term;const p=PJ[s.p],T=[['tp',`${s.wt?'…/'+s.wt.split('/').pop():p.path}${s.br?` (${s.br})`:''} $ ${AG[s.ag].cmd}`],['',' ']];
  for(const m of s.msgs){const c=m.x?m.x.replace(/`/g,''):'';
    if(m.r==='u')T.push(['u','› '+m.x],['',' ']);
    else if(m.r==='a')c.split('\n').forEach((l,i)=>T.push(['',(i?'  ':'• ')+l]));
    else if(m.r==='t'){T.push(['t',`  ${m.k} ${m.x}${m.d?'   '+m.d:''}`]);if(m.o)m.o.split('\n').slice(0,3).forEach(l=>T.push(['o','    '+l]))}
    else if(m.r==='p')T.push(['w',`  Allow command? ${m.x}`],['o',m.done?'    '+DONE[m.done]:'    1 Allow   2 Always allow in this project   3 Deny']);
    else if(m.r==='q')T.push(['','• '+c],['o','    '+m.o.map((o,i)=>`${i+1} ${o}`).join('   ')]);
    else if(m.r==='n')T.push(['dim','  '+m.x]);
    if(m.r==='a'||m.r==='q'||m.r==='p')T.push(['',' '])}
  if(s.busy)T.push(['dim','  working…']);return T}
function chgHTML(s){const f=s.files;if(s.real&&s.diffing)return '<div class="empty"><p>Reading the diff…</p></div>';
  if(!f.length)return `<div class="empty"><b>${s.merged?'Nothing left to review':'No changes yet'}</b><p>${s.merged?esc(s.merged):s.real&&!PJ[s.p].br?'This folder isn’t a git repository, so SI can’t show changes.':`Files ${AG[s.ag].n} changes show up here.`}</p></div>`;
  const sel=f[s.fi]||f[0],a=f.reduce((t,x)=>t+x.a,0),d=f.reduce((t,x)=>t+x.d,0);
  const acts=s.real?'<button class="btn" data-a="rediff">'+ic('reload')+'Refresh</button>':s.merged?'':`<div class="acts">${s.wt?'<button class="btn dan" data-a="discard">Discard</button><button class="btn pri" data-a="merge">Merge into main</button>':'<button class="btn pri" data-a="commit">Commit</button>'}</div>`;
  return `<div class="chh"><div><h2>${f.length} file${f.length>1?'s':''} changed <span class="pl num">+${a}</span> <span class="mi num">−${d}</span></h2><p class="sub">${s.real?`Uncommitted changes in ${esc(s.cwd||PJ[s.p].path)}. Commit from the terminal.`:s.merged?esc(s.merged):s.wt?`On <code>${esc(s.br)}</code> in its own worktree. Main is untouched until you merge.`:`Edited in ${esc(PJ[s.p].path)} on <code>${esc(s.br)}</code>, not committed yet.`}</p></div>${acts}</div>
<div class="cgrid"><div class="fl">${f.map((x,i)=>`<button class="fb${x===sel?' on':''}" data-a="file" data-v="${i}"><span>${esc(x.n)}</span><span class="num"><span class="pl">+${x.a}</span> <span class="mi">−${x.d}</span></span></button>`).join('')}</div>
<div class="diff"><div class="dh"><span class="mono">${esc(sel.n)}</span><span>${sel.isNew?'New file':''}</span></div>${(sel.diff||['@@ Too large to preview here @@']).map(l=>`<div class="ln ${{'+':'a','-':'d','@':'h'}[l[0]]||''}">${esc(l)}</div>`).join('')}</div></div>`}
function setTab(s,still){if(s.ag==='shell'&&s.tab==='chat')s.tab='term';s._nc=0;termLeft();const sb=pq(s,'.sbody');if(!sb)return;delete sb.dataset.w;sb.innerHTML=s.tab==='chat'?`<div class="log"><div class="col"></div></div>${comp(s)}`:s.tab==='term'?termHTML(s):s.tab==='web'?webHTML(s):'<div class="chg"></div>';
  if(s.real&&s.tab==='term')attachTerm(s);if(s.real&&s.tab==='changes')loadDiff(s);if(s.real&&s.tab==='chat')pollTranscript(s);if(s.tab==='web')webShow(s);else webSync();
  paintSession(s);if(!still)M.fade(sb,.3);if(s.tab==='chat'){const l=sb.querySelector('.log');l.scrollTop=l.scrollHeight;size(sb.querySelector('.ci'))}else if(s.tab==='term'&&!s.real){const o=sb.querySelector('.tout');o.scrollTop=o.scrollHeight}}
function paintSession(s){const pn=paneOf(s);if(!pn)return;const h=pn.querySelector('.shd');h.innerHTML=shd(s);M.segs(h);if(PHONE&&R().s===s)topPaint();const q=c=>pn.querySelector(c);
  if(s.tab==='chat'){const log=q('.log');if(!log)return;const nb=log.scrollHeight-log.scrollTop-log.clientHeight<90;const add=paintChat(q('.col'),s);if(add&&add.length&&s._nc)M.items(add.flatMap(e=>[...e.children]),{y:12,stagger:.07,max:6,d:.6});s._nc=1;if(nb)log.scrollTop=log.scrollHeight;
    const b=q('.comp .send');const busy=s.busy&&!s.real;b.dataset.a=busy?'stop':'send';b.innerHTML=ic(busy?'stop':'send');b.setAttribute('aria-label',busy?'Stop':'Send');
    const ab=q('.comp [data-a=auto]');if(ab)ab.textContent=s.auto?'Runs commands without asking':'Asks before running commands';
    const ci=q('.ci');if(ci&&ci.placeholder!==replyTo(s)){ci.placeholder=replyTo(s);ci.setAttribute('aria-label',replyTo(s));const md=ci.closest('.cbox').querySelector('span.mode');if(md)md.textContent=ended(s)?(canResume(s)?'Resumes the session':'Starts it again'):'Sends to the terminal'}q('.comp .att').innerHTML=attH(s)}
  else if(s.tab==='term'&&!s.real){const o=q('.tout');if(!o)return;const nb=o.scrollHeight-o.scrollTop-o.clientHeight<90;o.innerHTML=termOf(s).map(([c,t])=>`<div class="${c}">${esc(t)}</div>`).join('');if(nb)o.scrollTop=o.scrollHeight}
  else if(s.tab==='changes'){const c=q('.chg');if(c)c.innerHTML=chgHTML(s)}
  else if(s.tab==='web')webPaint(s)}
function liveUpd(s,m){const pn=paneOf(s);if(pn){if(s.tab==='chat'){const e=pn.querySelector('.live'),log=pn.querySelector('.log');if(e){const nb=log.scrollHeight-log.scrollTop-log.clientHeight<90;e.innerHTML=md(m.x)+'<span class="caret"></span>';if(nb)log.scrollTop=log.scrollHeight}}else if(s.tab==='term')paintSession(s)}}
function paint(){side();const r=R();if(r.v==='s')shown().forEach(paintSession);else if((r.v==='files'||r.v==='project')&&$('#fmi'))$('#fmi').innerHTML=infoH()}
const paneH=(s,on,g)=>`<div class="sv pane${on?' on':''}" data-sid="${s.id}"><div class="shd"></div><div class="sbody"></div>${g?'<i class="edge glow" aria-hidden="true"></i>':''}</div>`;
function view(){const r=R();closePicker();sgClose();termLeft();if(r.v!=='home')MAIN.shown=false;if(r.v!=='files'&&r.v!=='project')fm.pick=null;const full=r.v==='s'||r.v==='files'||r.v==='project';main.classList.toggle('full',full);S.forEach(x=>x.menu=false);hideCtx();if(G)G.killTweensOf(main.querySelectorAll('*'));
  // the sessions on screen before: drawn again, they stay put and only what's new fades in. A whole group fading in
  // from nothing whenever a pane left or joined flashed the wallpaper through
  const was=new Set([...main.querySelectorAll('.pane[data-sid]')].map(p=>p.dataset.sid));
  if(r.v==='s'){if(r.g&&location.hash.startsWith('#session-')){r.g.focus=r.s.id;history.replaceState(null,'','#group-'+r.g.id)}
    const L3=r.g?r.g.ids.map(i=>SS[i]).filter(Boolean):[r.s];main.innerHTML=r.g?`<div class="grp n${L3.length}">${L3.map(s=>paneH(s,s===r.s,1)).join('')}</div>`:paneH(r.s,true);L3.forEach(s=>setTab(s,was.has(s.id)))}
  else if(r.v==='project'){const p=r.p;main.innerHTML='';(async()=>{const n=p.node||await resolvePath(p.path);if(n){p.node=n;if(fm.cur!==n){fm.back.push(fm.cur);fm.fwd=[]}fm.cur=n;fm.sel.clear();if(APP)await ensure(n,true)}main.innerHTML=fmH();M.fade(main.firstElementChild,.3);M.segs(main);M.items($('#fmv').querySelectorAll('.it,.dr'));side()})();return}
  else{main.innerHTML=V[r.v](r);main.scrollTop=0;if(r.v==='files'&&APP&&fm.cur.c===undefined)fmGo(fm.cur,'keep');if(r.v==='home')size($('#mq'),240)}
  const f=main.firstElementChild,ps=r.v==='s'?[...main.querySelectorAll('.pane[data-sid]')]:[];
  if(ps.some(p=>was.has(p.dataset.sid)))ps.forEach(p=>{if(!was.has(p.dataset.sid))M.fade(p,.3)});else if(r.v==='s'||r.v==='files')M.fade(f,.3);else M.page(f);if(r.v==='files')M.items($('#fmv')?.querySelectorAll('.it,.dr')||[]);side();webSync();requestAnimationFrame(()=>{M.segs(main);dispatchEvent(new Event('buddy:layout'))})}

/* scripted engine for the preview */
const later=(s,fn,ms)=>{s.tm=setTimeout(fn,ms)};
function run(s,steps,end){clearTimeout(s.tm);s.busy=true;s.st='run';s.q=steps.slice();s.end=end;paint();later(s,()=>step(s),500)}
function step(s){const m=s.q.shift();
  if(!m){s.busy=false;s.st=s.end||'reply';s.since=Date.now();paint();if(needs(s))alertNeed(s);else if(s.st==='review'&&!onScreen(s))toast(`${AG[s.ag].n} finished “${s.t}”`);return}
  if(m.r==='f'){for(const f of m.files){const e=s.files.find(x=>x.n===f.n);if(e){e.a+=f.a;e.d+=f.d}else s.files.push(f)}return step(s)}
  if(m.r==='a'){const full=m.x,w=full.split(/(\s+)/);m.x='';m.live=1;s.msgs.push(m);paint();let k=0;const tick=()=>{m.x+=w.slice(k,k+4).join('');k+=4;liveUpd(s,m);if(k<w.length)later(s,tick,40);else{m.live=0;paint();later(s,()=>step(s),380)}};return tick()}
  s.msgs.push(m);
  if(m.r==='p'||m.r==='q'){if(m.r==='p'&&s.auto){m.done='auto';s.q=[...m.yes,...s.q];paint();return later(s,()=>step(s),500)}s.busy=false;s.st=m.r==='p'?'approve':'reply';s.since=Date.now();paint();alertNeed(s);return}
  paint();later(s,()=>step(s),650)}
function answerPerm(s,v){const m=pending(s);if(!m||m.r!=='p')return;m.done=v;if(v==='always')s.auto=true;run(s,[...(v==='deny'?m.no:m.yes),...s.q],m.end||s.end)}
function answerQ(s,i){const m=pending(s);if(!m||m.r!=='q')return;const c=m.o[+i];m.done=c;s.msgs.push(Um(c));run(s,[...m.on(c),...s.q],m.end||'review')}
function stop(s){clearTimeout(s.tm);clearInterval(s.iv);s.q=[];const lv=s.msgs.find(m=>m.live);if(lv)lv.live=0;const rt=s.msgs.find(m=>m.run);if(rt){rt.run=false;rt.d='stopped'}s.busy=false;s.st='reply';s.since=Date.now();s.msgs.push({r:'n',x:'You stopped the agent. Send a message to continue.'});paint()}
const kw=t=>(t.match(/[A-Za-z_][\w.-]{3,}/g)||['project']).sort((a,b)=>b.length-a.length)[0];
const shorten=t=>t.length>60?t.slice(0,57).trim()+'…':t;
function firstFile(n,d=0){if(!n||d>4)return null;const k=kids(n);const f=k.find(x=>!x.d&&/\.(tsx?|jsx?|py|cs|rs|go|rb|java|sh|c|cpp)$/.test(x.n));if(f)return f.n;for(const x of k.filter(x=>x.d&&!x.n.startsWith('.')&&x.c)){const r=firstFile(x,d+1);if(r)return x.n+'/'+r}return null}
const TC={'Next.js':'npx tsc --noEmit','Vite':'npm run build','Node':'npm test','Python':'pytest -q','C#':'dotnet build','Rust':'cargo test','Ruby on Rails':'bundle exec rspec','Unity':'git status','Shell scripts':'shellcheck *.sh'};
function reply(s,t){const p=PJ[s.p],gf=firstFile(p.node)||'README.md',yes=/^(y|yes|ok|okay|go|sure|do it|go ahead|please)\b/i.test(t.trim());
  return [Tm('Search',yes?p.n:kw(t),'3 matches'),Tm('Edit',gf,'+12 −4'),{r:'f',files:[F(gf,12,4,null)]},Tm('Ran',TC[p.stack]||'make test','passed'),A(yes?`Done. I changed \`${gf}\` and the checks pass. The diff is under Changes.`:`Done with “${shorten(t)}”. I changed \`${gf}\` and the checks still pass. The diff is under Changes.`)]}
function send(s,text){text=mnExpand(text.trim(),'s:'+s.id);if(!text&&!s.att.length)return false;
  // a picture still on its way to the computer stays in the box (only a message from an agent can come meanwhile)
  if(s.real){const refs=refsOf(s.att.filter(a=>!a.up));s.att=s.att.filter(a=>a.up);s.draft='';text=[text,refs].filter(Boolean).join(' ');
    // in the chat at once, in order; a session starting again takes it once it's up
    const p=addPend(s,text);if(ended(s))revive(s,text,p);else if(s.reviving&&p)p.later=1;else if(p)sendPend(s,p);
    else if(inTmux(s))APP.tmux.send(s.tmux,text,{agent:s.ag}).then(r=>{if(r&&r.error)toast(r.error)},()=>{});else APP.pty.write(s.id,text.replace(/\n/g,'\r')+'\r');
    paintSession(s);return true}
  if(s.busy){toast('Wait for the agent to finish, or stop it first.');return false}
  const pm=pending(s);if(pm)pm.done=pm.r==='p'?'deny':text;s.msgs.push(Um(text+(s.att.length?`\nAttached: ${s.att.map(a=>a.n).join(', ')}`:'')));s.att=[];s.draft='';
  run(s,pm&&pm.r==='q'?[...pm.on(text),...s.q]:reply(s,text),(pm&&pm.end)||'review');return true}
function shellCmd(s,c){const p=PJ[s.p],k=c.trim(),dir=p.node;s.term.push(['tp',`${s.cwd||p.path}${p.br?` (${p.br})`:''} $ ${c}`]);if(k==='clear'){s.term=[];return paintSession(s)}
  const ls=()=>{const a=dir?kids(dir).filter(x=>!x.n.startsWith('.')).map(x=>x.n+(x.d?'/':'')):[];return a.join('  ')||'(empty)'};
  const out={help:'Try: ls, pwd, git status, list, clear',ls:ls(),pwd:(s.cwd||p.path),'git status':p.br?`On branch ${p.br}\n${p.dirty?`${p.dirty} files changed, not staged for commit`:'nothing to commit, working tree clean'}`:'fatal: not a git repository (or any of the parent directories): .git',list:'[14:40:02 INFO]: There are 1 of a max of 20 players online: Steve'}[k];
  String(out??`zsh: ${k.split(' ')[0]}: not available in this preview; try help`).split('\n').forEach(l=>s.term.push(['o',l]));paintSession(s)}
function termEnter(s,inp){const v=inp.value.trim();inp.value='';if(!v)return;if(s.ag==='shell')return shellCmd(s,v);const pm=pending(s);
  if(pm&&pm.r==='p'&&/^[123]$/.test(v))return answerPerm(s,['allow','always','deny'][+v-1]);if(pm&&pm.r==='q'&&pm.o[+v-1])return answerQ(s,+v-1);send(s,v)}
const size=(e,max=200)=>{if(!e)return;e.style.height='auto';e.style.height=Math.min(e.scrollHeight,max)+'px'};

/* real sessions inside the SI app */
const ANSI=/\x1b\[[0-9;?]*[ -\/]*[@-~]|\x1b\][^\x07\x1b]*(\x07|\x1b\\)|\x1b[()][0-9A-Za-z]|\x1b[=>78]|[\x00-\x08\x0b-\x1f]/g;
const ASKING=/(Do you want to (proceed|make this edit|create|run|allow)|Allow (this )?command\?|Would you like to (run|proceed)|Approve\?|\(y\/n\)|\[y\/N\])/i;
function feed(s,data){s.raw=((s.raw||'')+data).slice(-12000);const txt=s.raw.replace(/\r\n?/g,'\n').replace(ANSI,'');s.lines=txt.split('\n').map(l=>l.trimEnd()).filter(l=>l.trim()).slice(-12);
  const asking=ASKING.test(txt.slice(-1500));if(asking&&s.st==='run'){s.st='approve';s.since=Date.now();paint();alertNeed(s)}else if(!asking&&s.st==='approve'){s.st='run';paint()}
}
function xtermFor(s){if(s.xt)return s.xt;if(typeof Terminal==='undefined')return null;
  const t=new Terminal({fontWeight:'500',fontWeightBold:'700',fontFamily:"'JetBrains Mono', 'Symbols Nerd Font Mono', 'CaskaydiaCove Nerd Font Mono', 'JetBrainsMono Nerd Font Mono', 'FiraCode Nerd Font Mono', ui-monospace, monospace",fontSize:13,lineHeight:1.05,cursorBlink:true,allowProposedApi:true,allowTransparency:true,scrollback:inTmux(s)?0:8000,theme:{background:'rgba(0,0,0,0)',foreground:'#d9d4e6',cursor:'#c084fc',cursorAccent:'#16131c',selectionBackground:'rgba(171,151,255,.32)',black:'#2a2633',red:'#f0768b',green:'#6fd39f',yellow:'#f0c070',blue:'#8ea2f7',magenta:'#c49af5',cyan:'#6fc7d9',white:'#d9d4e6',brightBlack:'#5f5970',brightRed:'#ff9aab',brightGreen:'#8ee6b6',brightYellow:'#ffd896',brightBlue:'#adbcff',brightMagenta:'#dbb8ff',brightCyan:'#94deec',brightWhite:'#f6f3fb'}});
  const fit=new FitAddon.FitAddon();t.loadAddon(fit);s.fit=fit;s.xel=document.createElement('div');s.xel.style.height='100%';t.onData(d=>termWrite(s,d));
  // inside tmux xterm has no history of its own and turns the wheel into ↑ and ↓, which the agent takes as keys: Claude
  // Code walks back through your earlier messages, or moves the pick in a question. So the wheel goes to tmux:scroll,
  // which scrolls tmux's history, or hands it to a full-screen agent that scrolls its own (only then is it 'scrolled')
  if(inTmux(s)){let acc=0,tid=0;t.attachCustomWheelEventHandler(e=>{acc+=e.deltaMode===1?e.deltaY*33:e.deltaY;
    if(!tid)tid=setTimeout(()=>{tid=0;const n=Math.trunc(acc/33);acc-=n*33;if(!n)return;APP.tmux.scroll(s.tmux,n).then(r=>{if(n<0&&!(r&&(r.wheel||r.none)))s.scrolled=1})},40);e.preventDefault();return false})}
  // copy and paste as in other terminals: Ctrl+Shift+C and Ctrl+Shift+V, and Ctrl+C copies when text is selected.
  // Ctrl+V still goes to the agent: Claude Code pastes a screenshot with it
  t.attachCustomKeyEventHandler(e=>{if(e.type!=='keydown'||!e.ctrlKey||e.altKey||e.metaKey)return true;const k=e.key.toLowerCase();
    if(k==='c'&&(e.shiftKey||t.hasSelection())){if(t.hasSelection()){navigator.clipboard.writeText(t.getSelection()).catch(()=>{});if(!e.shiftKey)t.clearSelection()}e.preventDefault();return false}
    return !(k==='v'&&e.shiftKey)});
  if(s.buf){t.write(s.buf);s.buf=''}s.xt=t;return t}
// typing while scrolled back in tmux's history: leave it first, so the keys reach the agent and not the history view
function termWrite(s,d){if(PHONE&&(HOLD.ctrl||HOLD.alt))d=modKey(d);if(s.wq){s.wq.push(d);return}if(!s.scrolled){APP.pty.write(s.id,d);return}
  s.scrolled=0;s.wq=[d];APP.tmux.scroll(s.tmux,0).finally(()=>{const q=s.wq||[];s.wq=null;if(q.length)APP.pty.write(s.id,q.join(''))})}
const TERMS=new Set();
/* on the phone the keyboard has no Esc, Tab, Ctrl, Alt or arrows: a row of them under the terminal. Ctrl and Alt hold
   for the next key; tap one twice to keep it held until you tap it again */
const KEYS=`<div class="keys" role="toolbar" aria-label="Keys">${[['esc','Esc'],['tab','Tab'],['ctrl','Ctrl'],['alt','Alt'],['left',ic('back')],['up',ic('back','kup')],['down',ic('back','kdn')],['right',ic('back','krt')]].map(([k,l])=>`<button type="button" data-a="key" data-v="${k}"${k==='ctrl'||k==='alt'?' aria-pressed="false"':''} aria-label="${k[0].toUpperCase()+k.slice(1)}">${l}</button>`).join('')}</div>`;
const HOLD={ctrl:0,alt:0},ARROW={up:'A',down:'B',right:'C',left:'D'};
function modPaint(){$$('.keys [data-v=ctrl],.keys [data-v=alt]').forEach(b=>{const m=HOLD[b.dataset.v];b.setAttribute('aria-pressed',m>0);b.classList.toggle('lock',m>1)})}
function modKey(d){const c=HOLD.ctrl,a=HOLD.alt;if(HOLD.ctrl===1)HOLD.ctrl=0;if(HOLD.alt===1)HOLD.alt=0;modPaint();
  const m=/^\x1b\[([ABCD])$/.exec(d);if(m)return `\x1b[1;${1+(a?2:0)+(c?4:0)}${m[1]}`;
  if(d.length!==1)return d;let x=d;if(c){const k=d.toLowerCase().charCodeAt(0);x=k>=97&&k<=122?String.fromCharCode(k-96):d===' '||d==='@'?'\x00':d==='?'?'\x7f':/[[\\\]^_]/.test(d)?String.fromCharCode(d.charCodeAt(0)-64):d}
  return a?'\x1b'+x:x}
function termKey(s,k){if(!s||!s.xt)return;if(k==='ctrl'||k==='alt'){HOLD[k]=(HOLD[k]+1)%3;modPaint();return}
  termWrite(s,k==='esc'?'\x1b':k==='tab'?'\t':`\x1b[${ARROW[k]}`);s.xt.focus()}
function attachTerm(s){const host=pq(s,'.xt'),t=xtermFor(s);if(!host||!t)return;host.append(s.xel);if(!s.opened){t.open(s.xel);s.opened=1}
  clearTimeout(s.dtm);TERMS.add(s);
  requestAnimationFrame(async()=>{try{s.fit.fit()}catch{}
    if(inTmux(s)&&!s.pty&&s.st!=='done'){s.pty=1;const r=await APP.pty.spawn({id:s.id,cwd:s.cwdAbs,tmux:s.tmux,attach:true,cols:t.cols,rows:t.rows});if(r.error){s.pty=0;toast(r.error)}}
    else APP.pty.resize(s.id,t.cols,t.rows);if(paneOf(s)?.classList.contains('on'))t.focus()})}
function detachTerm(s){if(!inTmux(s))return;if(TERMS.has(s)&&onScreen(s)&&s.tab==='term')return;if(s.pty){APP.pty.kill(s.id,false);s.pty=0}
  if(s.xt){try{s.xt.dispose()}catch{}s.xt=null;s.xel=null;s.fit=null;s.opened=0}}
function termLeft(){for(const s of TERMS){if(onScreen(s)&&s.tab==='term')continue;TERMS.delete(s);clearTimeout(s.dtm);s.dtm=setTimeout(()=>detachTerm(s),15000)}}
const fitTerms=()=>{for(const s of shown())if(s.real&&s.tab==='term'&&s.fit){try{s.fit.fit();APP.pty.resize(s.id,s.xt.cols,s.xt.rows)}catch{}}};
addEventListener('resize',fitTerms);
async function loadDiff(s){s.diffing=1;paintSession(s);const r=await APP.gitDiff(s.cwdAbs);s.diffing=0;s.files=(r.files||[]).map(f=>F(f.path,f.add,f.del,f.diff?f.diff.split('\n'):null,f.isNew));if(s.fi>=s.files.length)s.fi=0;paintSession(s)}
async function pollTranscript(s){if(!s.real||s.ag==='shell'||s.polling)return;s.polling=1;try{
  // with messages on their way, Claude Code's log of its queue since the oldest of them comes along
  const qs=Math.min(...(s.pend||[]).map(p=>p.at??p.t0).filter(t=>t!=null));
  const r=await APP.transcript(s.ag,s.cwdAbs,s.txSince||s.created-5000,s.sid||null,s.tn||0,s.tf||null,isFinite(qs)?qs-PQ.SLACK:undefined);
  if(!r||r.error)return;
  // the transcript's times are the computer's clock; on a phone this one may be off
  if(typeof r.now==='number')st.skew=r.now-Date.now();
  s.q=r.queue||null;const fresh=!!(r.reset||r.msgs.length);
  if(fresh){if(r.reset){if(s.main&&!r.total&&s.msgs.length)return;s.tx=r.msgs;s.wfrom=null;s.open=new Set();
      if(s.gen&&!s.named&&r.first){s.t=ttl(r.first);s.gen=0;saveSessions();paint()}}
    else s.tx.push(...r.msgs);
    s.tf=r.file;s.tn=r.total;s.msgs=withNotes(s.tx,s.notes);if(s.main)s.msgs=briefMerge(s.msgs)}
  const was=pendSig(s);if(s.pend?.length){s.pend=PQ.settle(s.pend,s.tx||[],s.q);pendWatch(s)}
  if(s.main)s.pq=s.pend?.length?s.pend[s.pend.length-1].x:null;
  if(!fresh&&pendSig(s)===was)return;
  if(s.tab==='chat')paintSession(s);if(s.main&&R().v==='home')paintMain();if(s.main)spotPush()}finally{s.polling=0}}
setInterval(()=>{const on=shown();for(const s of on)if(s.real&&s.tab==='chat'&&s.st!=='done')pollTranscript(s);
  // a question another agent asked is followed the same way, so it says where it is (held, queued, not sent)
  for(const s of S)if(s.real&&s.st!=='done'&&!on.includes(s)&&(s.pend||[]).some(p=>p.ask))pollTranscript(s)},1500);
/* messages on their way (ui/pend.js). Claude Code and Codex queue what you type while they work, and write it to the
   transcript only once they take it; until then it shows in the chat as yours, with where it is under it */
function addPend(s,text,o){if(s.ag!=='claude'&&s.ag!=='codex')return null;const p={id:++st.nid,x:text,at:null,...o};(s.pend||=[]).push(p);return p}
const pendSig=s=>(s.pend||[]).map(p=>p.id+PQ.state(p,s.ag)+(p.err||'')).join('|');
const pendPaint=s=>{if(s.main){paintMain();if(s.tab==='chat')paintSession(s)}else paintSession(s)};
/* type it into the agent's terminal. Never into a question (one held behind it waits too), and in order: SI's main
   process sends one message to a session at a time, waits for the agent's input line, and says when it began, by the
   computer's clock, so its copy can be told from an earlier one with the same words */
async function sendPend(s,p,o={}){if(!APP||!p)return;
  Object.assign(p,{err:null,left:0,seen:0,gone:0,q:null,at:null,t0:null,pk:0,later:0});
  if(s.pend.slice(0,s.pend.indexOf(p)).some(x=>x.held)||(!o.force&&s.st==='approve')){p.held=true;pendPaint(s);return}
  p.held=false;p.t0=Date.now()+(st.skew||0);pendPaint(s);let r;
  if(!inTmux(s)){APP.pty.write(s.id,p.x.replace(/\n/g,'\r')+'\r');r={ok:true}}
  else r=await APP.tmux.send(s.tmux,p.x,{agent:s.ag,wait:o.wait,again:o.again}).catch(e=>({error:e?.message||String(e)}));
  if(!s.pend?.includes(p))return;
  if(!r||r.error)p.err=/session|server|gone/i.test(r?.error||'')?'Its terminal is gone.':String(r?.error||"SI couldn't type it in.");
  else if(r.held)p.held=true;
  else{p.at=r.at||Date.now()+(st.skew||0);p.ui=Date.now();p.n0=(s.tx||[]).length;if(r.left)p.left=1}
  pendPaint(s);setTimeout(()=>pollTranscript(s),700)}
// the question is answered: what waited behind it goes in, oldest first (each is on its way to the main process
// before the next starts; a new question holds the rest there)
function pendRelease(s){for(const p of (s.pend||[]).filter(x=>x.held)){p.held=false;sendPend(s,p,{force:true})}}
// typed in, and nothing heard of it since: what the agent's screen shows
function pendWatch(s){if(!APP.tmux.peek||!inTmux(s))return;const now=Date.now();
  for(const p of s.pend||[])if(PQ.due(p,now)){p.peeking=1;APP.tmux.peek(s.tmux,p.x).then(r=>{p.peeking=0;const k=PQ.state(p,s.ag);PQ.judge(p,r,Date.now(),AG[s.ag].n);if(PQ.state(p,s.ag)!==k)pendPaint(s)},()=>{p.peeking=0;p.pk=Date.now()})}}
// Retry, Send now (what's in the input line is this message: only Enter is missing) and Remove
function pendAct(s,v){const [a,id]=v.split(':'),p=(s.pend||[]).find(x=>String(x.id)===id);if(!p)return;
  if(a==='drop'){s.pend.splice(s.pend.indexOf(p),1);if(s.main)s.pq=null;pendPaint(s);return}
  // SI's own Claude Code starts again with it, as its first prompt
  if(s.main){MAIN.wait=true;if(!MAIN.on){p.err=null;pendPaint(s);mainReal(p);return}}
  if(ended(s)){p.err=null;revive(s,p.x,p);pendPaint(s);return}
  sendPend(s,p,{again:a==='now'})}
// SI's own notes in a session's chat (its AI was removed, say), each after the transcript message it came after
const withNotes=(tx,N)=>{if(!N||!N.length)return tx;const o=[],ns=[...N].sort((a,b)=>a.at-b.at);let j=0;for(let i=0;i<=tx.length;i++){while(j<ns.length&&ns[j].at<=i)o.push({r:'n',x:ns[j++].x});if(i<tx.length)o.push(tx[i])}return o};
// the session ended with messages still waiting: the agent never got them
const lostPend=(s,why='The session stopped before it got this.')=>(s.pend||[]).forEach(p=>{if(!p.err){p.err=why;p.held=false;p.later=0}});
function saveSessions(){if(!APP)return;APP.sessions.save(S.filter(s=>s.real).slice(0,40).map(s=>({id:s.id,ag:s.ag,p:s.p,t:s.t,br:s.br,wt:s.wt,cwd:s.cwd,cwdAbs:s.cwdAbs,tmux:s.tmux,sid:s.sid||null,foreign:s.foreign||0,named:s.named||0,grp:GR[s.grp]?s.grp:null,gi:GR[s.grp]?GR[s.grp].ids.indexOf(s.id):0,created:s.created,ai:s.ai||null,aiN:s.aiN||null,notes:s.notes?.length?s.notes.slice(-20):undefined,askedBy:s.askedBy||undefined,st:s.st==='done'?'done':'run',web:s.web?{u:s.web.u,t:s.web.t,k:s.web.k}:null})))}
// a phone looking in (or the computer, seen from the phone) saved its sessions: take in the ones it started, the names it
// gave, and drop the ones it deleted. Nothing is killed here: the side that deleted a session ended it
async function sessionsIn(d){const saved=(await APP.sessions.load()).sessions||[],home=ensureProject(ROOT);let n=0,gone=null;
  for(const id of d&&d.removed||[]){const s=SS[id];if(!s||s.main)continue;if(onScreen(s))gone=s;if(s.pty){APP.pty.kill(s.id,false);s.pty=0}
    clearTimeout(s.tm);clearInterval(s.iv);clearTimeout(s.dtm);if(s.xt){try{s.xt.dispose()}catch{}s.xt=null;s.xel=null;s.fit=null}TERMS.delete(s);
    const g=GR[s.grp];S.splice(S.indexOf(s),1);delete SS[id];if(g)gDrop(g,s);n++}
  for(const o of saved){const s=SS[o.id];if(s){if(o.named&&o.t!==s.t){s.t=o.t;s.named=1;n++}continue}
    const p=PJ[o.p]||projAt(o.cwdAbs)||home,x=mk({...o,p:p.id,real:1,tab:o.ag==='shell'?'term':'chat',st:o.st==='done'?'done':'run',grp:null});S.unshift(x);SS[x.id]=x;if(x.st==='run')spawnReal(x,[],true);if(x.ag!=='shell')setTimeout(()=>pollTranscript(x),400);n++}
  if(!n)return;tmWatch();if(gone)go('home');else paint()}
const absOf=path=>path==='~'?APP.home:path.startsWith('~/')?APP.home+path.slice(1):path;
const inTmux=s=>!!(st.tools.tmux&&s.tmux);
const tmKickSoon=()=>setTimeout(tmWatch,300);
async function spawnReal(s,args,attach){
  if(inTmux(s)){if(!attach){const o={id:s.id,name:s.tmux,cwd:s.cwdAbs,args,cols:120,rows:32};let r=await APP.tmux.start({...o,ai:s.ai||null});if(r.gone&&s.ai){aiGone(s);saveSessions();r=await APP.tmux.start(o)}if(r.error){s.st='done';s.msgs=[...s.msgs,{r:'n',x:r.error}];toast(r.error);paint();return false}s.existed=!!r.existed}
    tmWatch();if(paneOf(s)&&s.tab==='term')attachTerm(s);return true}
  const t=xtermFor(s),o={id:s.id,cwd:s.cwdAbs,args,tmux:null,attach:false,cols:t?.cols||120,rows:t?.rows||32};let r=await APP.pty.spawn({...o,ai:s.ai||null});if(r.gone&&s.ai){aiGone(s);saveSessions();r=await APP.pty.spawn(o)}
  if(r.error){s.st='done';s.msgs=[...s.msgs,{r:'n',x:r.error}];toast(r.error);paint();return false}return true}
// a session whose terminal is gone (SI or the computer restarted) picks up where it left off: the same conversation,
// in a new tmux session of the same name. What you wrote goes along: to Claude Code as part of its start, to the others
// once they're up
async function revive(s,text='',p=null){if(!APP||!ended(s)||s.reviving){if(p&&s.reviving)p.later=1;return}
  if(s.sid){const dup=S.find(x=>x!==s&&x.real&&x.sid===s.sid&&x.st!=='done');if(dup){if(p)p.err='That conversation is open in another session.';go('session-'+dup.id);toast('That conversation is open here already');return}}
  // a helper another agent asked stays read-only (app/asks.js)
  const ro=!s.askedBy?[]:s.ag==='claude'?['--permission-mode','plan']:s.ag==='codex'?['--sandbox','read-only']:[];
  const res=canResume(s),args=s.ag==='shell'?[]:s.ag==='claude'&&res?['claude','--resume',s.sid,...ro,...(text?[text]:[])]:s.ag==='codex'&&res?['codex',...ro,'resume',s.sid]:[AG[s.ag].cmd,...ro];
  s.reviving=1;if(s.xt){try{s.xt.dispose()}catch{}s.xt=null;s.xel=null;s.fit=null;s.opened=0}s.pty=0;s.st='run';s.ended=0;s.since=Date.now();s.ask=null;paint();
  // started afresh, it's a new conversation, in a file of its own: the one to read is one written from now on, not the
  // one it wrote until it ended (perhaps only a moment ago)
  const t0=Date.now()+(st.skew||0);if(!res&&s.ag!=='shell')s.txSince=t0-500;const ok=await spawnReal(s,args);s.reviving=0;if(!ok){lostPend(s,"SI couldn't start the session again.");paint();return}
  // Claude Code got it as its first prompt (unless its tmux session was still there, and took no prompt); anything
  // else is typed in once the agent shows its input line
  if(p&&s.ag==='claude'&&res&&!s.existed){p.at=t0;p.ui=Date.now();p.n0=0}else if(p)sendPend(s,p,{wait:45000});
  else if(text)setTimeout(()=>APP.tmux.send(s.tmux,text,{agent:s.ag}),s.ag==='shell'?400:3000);
  for(const q of (s.pend||[]).filter(x=>x.later))sendPend(s,q,{wait:45000});
  saveSessions();tmWatch();if(paneOf(s))setTab(s);toast(res?'Resumed':'Started again');if(s.ag!=='shell')setTimeout(()=>pollTranscript(s),1500)}
// what SI keeps an eye on: every running tmux session, SI's own included
const tmWatch=()=>{pgWatch();return APP&&st.tools.tmux&&APP.tmux.watch([...S,MAIN].filter(s=>s.real&&s.tmux&&(s.main||s.st!=='done')).map(s=>({id:s.id,name:s.tmux})))};
APP&&APP.tmux.onState(L=>{for(const id in L){const s=SS[id],x=L[id];if(!s)continue;
  if(!x.alive){if(s.main){if(s.on){s.on=false;lostPend(s,"SI's Claude Code session ended before it got this.");if(s.wait){s.wait=false;s.msgs=[...s.msgs,{r:'n',x:"SI's Claude Code session ended. Ask again to start it."}]}paintMain()}}
    else if(s.st!=='done'){s.st='done';s.ended=Date.now();lostPend(s);saveSessions();paint()}tmWatch();continue}
  s.lines=x.lines;if(x.act)s.lastData=Math.max(s.lastData||0,x.act);webScreen(s,x.urls);const had=JSON.stringify(s.ask||0);s.ask=x.ask||null;
  // a helper (app/asks.js) in plan mode asking to leave it has only finished answering: it doesn't need anyone
  const asking=x.asking&&!(s.askedBy&&ASK.planEnd(x.ask));
  if(asking&&s.st==='run'){s.st='approve';s.since=Date.now();paint();alertNeed(s)}else if(!asking&&s.st==='approve'){s.st='run';paint()}
  else if(had!==JSON.stringify(s.ask||0)){if(s.main){paintMain();spotPush()}else paintSession(s)}
  if(!x.asking)pendRelease(s)}});
APP&&APP.pty.onData((id,d)=>{const s=SS[id];if(!s)return;if(s.xt)s.xt.write(d);if(inTmux(s))return;s.lastData=Date.now();if(!s.xt)s.buf=((s.buf||'')+d).slice(-200000);feed(s,d)});
APP&&APP.pty.onExit((id,code)=>{const s=SS[id];if(!s)return;if(inTmux(s)){s.pty=0;tmKickSoon();return}if(s.main){s.on=false;s.st='run';if(s.wait){s.wait=false;s.msgs.push({r:'n',x:`SI's Claude Code session ended${code?` with exit code ${code}`:''}. Ask again to start it.`})}if(s.xt)s.xt.write('\r\n\x1b[2m[SI ended]\x1b[0m\r\n');paintMain();return}s.st='done';s.ended=Date.now();lostPend(s);s.msgs.push({r:'n',x:`The session ended${code?` with exit code ${code}`:''}.`});if(s.xt)s.xt.write('\r\n\x1b[2m[session ended]\x1b[0m\r\n');saveSessions();paint()});

/* the sidebar's sessions: rename one in place, or delete it. A name you give stays: titles SI makes up from the
   conversation never replace it. Deleting ends the session's own tmux session and drops it from the list; the agent's
   conversation stays on disk, where Resume finds it. SI itself isn't in the list and can't be deleted */
// a row's key: a session's id, or g: and a group's id
const srowOf=k=>$(String(k).startsWith('g:')?`#slist [data-g="${k.slice(2)}"]`:`#slist [data-s="${k}"]`)?.closest('.srow');
function rowMenu(k,label,x,y,html){showCtx(x,y,html);CTX.dataset.s=k;CTX.setAttribute('aria-label',label);st.smenu=k;
  const row=srowOf(k);if(row){row.classList.add('open');row.querySelector('.sm').setAttribute('aria-expanded','true')}
  CTX._off=back=>{st.smenu=null;const r=srowOf(k);if(!r)return;r.classList.remove('open');r.querySelector('.sm').setAttribute('aria-expanded','false');if(back)r.querySelector('a.nr').focus()}}
function sesMenu(s,x,y){if(!s)return;const it=(a,i,l,k,c='')=>`<button role="menuitem" data-a="${a}" data-s="${s.id}"${c?` class="${c}"`:''}>${ic(i)}<span>${l}</span><kbd>${k}</kbd></button>`;
  rowMenu(s.id,s.t,x,y,it('sren','pencil','Rename','F2')+'<hr>'+it('sdel','trash','Delete','Del','mi'))}
function grpMenu(g,x,y){if(g)rowMenu('g:'+g.id,gname(g),x,y,`<button role="menuitem" data-a="gsplit" data-g="${g.id}">${ic('tile')}<span>Ungroup</span></button>`)}
function renStart(s){if(!s||s.main)return;hideCtx();if(st.ren)renEnd(false);const a=$(`#slist a.nr[data-s="${s.id}"]`);if(!a)return;st.ren=s.id;
  const d=document.createElement('div');d.className=a.className+' renaming';d.dataset.s=s.id;
  d.innerHTML=`${logo(s.ag)}<input type="text" id="sren" value="${esc(s.t)}" maxlength="120" aria-label="Session name" spellcheck="false" autocomplete="off">`;
  a.replaceWith(d);const i=$('#sren');i.focus();i.select()}
// Enter or leaving the box keeps the new name, Escape keeps the old one; an empty name isn't one. Only this row is
// redrawn, so a click on another row that took the focus away still lands
function renEnd(save,back){const s=SS[st.ren],box=$('#sren'),v=(box?.value||'').replace(/\s+/g,' ').trim();st.ren=null;
  if(!s||!box){side();return}if(save&&v&&v!==s.t){s.t=v;s.named=1;s.gen=0;saveSessions();paintSession(s)}
  const d=box.closest('.srow');d.insertAdjacentHTML('afterend',srowH(s,R().s===s&&!R().g));d.remove();M.ind($('#slist'));if(R().s===s)$('#ttl').textContent=s.t;
  if(st.renStale){st.renStale=0;setTimeout(()=>{if(!st.ren)side()},600)}if(back)$(`#slist a.nr[data-s="${s.id}"]`)?.focus()}
function delAsk(s){if(!s||s.main||s.tmux==='si-main')return;hideCtx();const ag=AG[s.ag].n,run=s.st!=='done';
  const what=!s.real?'The session leaves this list.':s.foreign?`The session leaves this list. Its tmux session <code>${esc(s.tmux)}</code> keeps running.`
    :`${run?(s.ag==='shell'?'Its terminal closes and the session':`${ag} stops and the session`):'The session'} leaves this list.${s.ag==='shell'?'':s.ag==='claude'||s.ag==='codex'?' Its conversation stays on disk, so Resume can pick it up again.':` What ${ag} saved stays on disk.`}`;
  ask(`Delete “${s.t}”?`,what,'Delete',()=>delSess(s),'dan')}
async function delSess(s){if(!s||s.main||s.tmux==='si-main'||!SS[s.id])return;const open=onScreen(s),g=GR[s.grp];
  if(s.real){if(inTmux(s)){if(s.pty){APP.pty.kill(s.id,false);s.pty=0}
      // only this session's own tmux session, and only while no other row in the list is showing it
      if(!s.foreign&&s.st!=='done'&&/^si-/.test(s.tmux)&&!S.some(x=>x!==s&&x.tmux===s.tmux&&x.st!=='done'))await APP.tmux.kill(s.tmux)}
    else if(s.st!=='done')APP.pty.kill(s.id,!s.foreign)}
  clearTimeout(s.tm);clearInterval(s.iv);clearTimeout(s.dtm);s.busy=false;if(s.xt){try{s.xt.dispose()}catch{}s.xt=null;s.xel=null;s.fit=null}TERMS.delete(s);webW()?.close(s.id);
  S.splice(S.indexOf(s),1);delete SS[s.id];const rest=g?gDrop(g,s):null;saveSessions();tmWatch();
  if(open){if(g&&GR[g.id])view();else go(rest?'session-'+rest:'home')}else paint();toast(`Deleted ${s.t}`)}

/* groups. Drop a session on another in the sidebar and the two open side by side, tiled; drop more on to add them, up
   to four. A group is one row in the sidebar. Drag a pane's title back to the sidebar to take that session out, or
   ungroup from the group's ⋯ menu. Each pane is the session's own view, so its chat, terminal and changes all work */
const gOf=x=>x.g?x.g.ids:[x.s.id];
function gJoin(src,dst){const ids=[...new Set([...gOf(dst),...gOf(src)])];if(ids.length>GMAX){toast(`A group holds ${GMAX} sessions at most`);return false}
  let g=dst.g||src.g;if(!g){const id='g'+Date.now().toString(36)+(++st.nid);g=GR[id]={id,ids:[],focus:null}}
  for(const o of [src.g,dst.g])if(o&&o!==g)delete GR[o.id];
  g.ids=ids;ids.forEach(i=>SS[i].grp=g.id);g.focus=gOf(src)[0];saveSessions();go('group-'+g.id);return true}
// takes a session out; a group left with one session is no group. Returns that last one
function gDrop(g,s){g.ids=g.ids.filter(i=>i!==s.id);if(s.grp===g.id)s.grp=null;if(g.focus===s.id)g.focus=g.ids[0];
  if(g.ids.length>1)return null;const rest=g.ids[0]||null;if(rest&&SS[rest])SS[rest].grp=null;delete GR[g.id];return rest}
function gOut(s){const g=GR[s.grp];if(!g)return;const here=R().g===g,rest=gDrop(g,s);saveSessions();if(!here)return paint();if(GR[g.id])view();else go('session-'+(rest||s.id))}
function gSplit(g){if(!g)return;const here=R().g===g,f=g.focus||g.ids[0];g.ids.forEach(i=>{if(SS[i])SS[i].grp=null});delete GR[g.id];saveSessions();if(here)go('session-'+f);else paint()}
// the pane you're working in is the group's current one: it has the lighter edge and the paint in its box
function focusPane(p){const g=R().g,s=SS[p?.dataset.sid];if(!g||!s||g.focus===s.id)return;g.focus=s.id;main.querySelectorAll('.grp>.pane').forEach(x=>x.classList.toggle('on',x===p));$('#ttl').textContent=s.t}
document.addEventListener('pointerdown',e=>focusPane(e.target.closest?.('.grp>.pane')),true);
document.addEventListener('focusin',e=>focusPane(e.target.closest?.('.grp>.pane')));
// dragging: rows in the sidebar, and a pane by its title. Rows are links, but never dragged as links
let SD=null;
document.addEventListener('pointerdown',e=>{if(e.button!==0||e.pointerType==='touch'||st.ren)return;
  const a=e.target.closest('#slist .srow>a.nr'),t=!a&&e.target.closest('.grp>.pane>.shd .tt b');
  if(a){const src=a.dataset.g?{g:GR[a.dataset.g]}:{s:SS[a.dataset.s]};if(src.g||src.s)SD={x:e.clientX,y:e.clientY,pid:e.pointerId,src,el:a.parentNode}}
  else if(t){const s=paneS(t);if(s)SD={x:e.clientX,y:e.clientY,pid:e.pointerId,src:{s},out:1,el:t.closest('.pane')}}});
document.addEventListener('pointermove',e=>{if(!SD)return;if(!SD.on){if(Math.hypot(e.clientX-SD.x,e.clientY-SD.y)<6)return;sdStart()}sdMove(e)});
document.addEventListener('pointerup',e=>{if(!SD)return;if(SD.on){sdMove(e);sdEnd(SD.over)}else SD=null});
document.addEventListener('pointercancel',()=>{if(SD)sdEnd(null)});
addEventListener('blur',()=>{if(SD)sdEnd(null)});
document.addEventListener('dragstart',e=>{if(e.target.closest?.('#slist,.grp .shd'))e.preventDefault()});
document.addEventListener('click',e=>{if(st.dragEnd&&performance.now()-st.dragEnd<500){st.dragEnd=0;e.preventDefault();e.stopPropagation()}},true);
const sdHint=()=>SD.out?'Drop on the sidebar to take it out of the group':'Drop on a session to put them side by side';
function sdStart(){const src=SD.src;hideCtx();const g=document.createElement('div');g.className='ghost sgh';
  g.innerHTML=`${src.g?ic('tile'):logo(src.s.ag)}<div><b>${esc(src.g?gname(src.g):src.s.t)}</b><small>${sdHint()}</small></div>`;
  document.body.append(g);document.body.classList.add('dragging');SD.el.classList.add('lifted');try{SD.el.setPointerCapture(SD.pid)}catch{}Object.assign(SD,{on:1,g,over:null})}
function sdMove(e){const g=SD.g;g.style.left=e.clientX+'px';g.style.top=e.clientY+'px';const el=document.elementFromPoint(e.clientX,e.clientY);let t=null,msg=sdHint();
  if(SD.out){if(el&&el.closest('#side')){t={el:$('#slist'),out:1};msg='Take it out of the group'}}
  else{const r=el&&el.closest('#slist .srow'),a=r&&r!==SD.el&&r.querySelector('a.nr'),dst=a?(a.dataset.g?{g:GR[a.dataset.g]}:{s:SS[a.dataset.s]}):null;
    if(dst&&(dst.g||dst.s)){if(new Set([...gOf(dst),...gOf(SD.src)]).size>GMAX)msg=`A group holds ${GMAX} sessions at most`;else{t={el:r,dst};msg=dst.g?'Add it to this group':`Side by side with ${dst.s.t}`}}}
  if(SD.over&&SD.over.el!==t?.el)SD.over.el.classList.remove('drop');if(t)t.el.classList.add('drop');SD.over=t;g.querySelector('small').textContent=msg}
function sdEnd(t){const d=SD;SD=null;if(!d||!d.on)return;d.g.remove();document.body.classList.remove('dragging');d.el.classList.remove('lifted');if(d.over)d.over.el.classList.remove('drop');st.dragEnd=performance.now();
  if(t)t.out?gOut(d.src.s):gJoin(d.src,t.dst)}

/* starting sessions */
function wsOpts(id){const p=PJ[id];return p&&p.br?`<label class="chk"><input type="checkbox" id="nswt" checked> Work in a new worktree</label><input type="text" id="nsb" value="agent/new-task" aria-label="Branch name" spellcheck="false"><p class="hint">Main stays untouched until you merge.</p>`:`<p class="hint">${esc(p?p.n:'This folder')} isn't a git repository, so the agent works in the folder directly.</p>`}
function newH(id,ag,q,cwd){return `<div class="fld"><span class="lb">Agent</span><div class="seg ags" data-k="nsag" role="radiogroup" aria-label="Agent">${agentsAvail().map(k=>`<label><input type="radio" name="ag" value="${k}"${k===ag?' checked':''}><span>${logo(k)}${AG[k].s}</span></label>`).join('')}</div></div>${aiFieldH(ag)}<div class="fld"><label class="lb" for="nsp">Project</label>${pickerH('nsp',id,'Project')}${cwd&&PJ[id]&&cwd!==PJ[id].path?`<p class="hint">Starts in <span class="mono">${esc(cwd)}</span></p>`:''}</div><div class="fld" id="nsw">${wsOpts(id)}</div><div class="fld"><label class="lb" for="nsq" id="nsl">${ag==='shell'?'First command':'First message'}</label><textarea id="nsq" rows="4" placeholder="${ag==='shell'?'For example git status':'What should it do?'}">${esc(q)}</textarea></div>${auWhenH()}<div class="dact"><span class="kh" aria-hidden="true"><kbd>${MOD}</kbd><kbd>Enter</kbd> starts it</span><button type="button" class="btn gh" data-a="close">Cancel</button><button type="submit" class="btn pri">Start session</button></div>`}
function resH(){return `<div class="fld"><input type="text" class="sans" id="rq" placeholder="Filter, or paste a session ID" aria-label="Filter sessions, or paste a session ID" autocomplete="off" spellcheck="false" value="${esc(st.rq)}" autofocus></div><div class="rlist" id="rlist" role="listbox" aria-label="Sessions">${resRows()}</div><div class="dact"><button type="button" class="btn gh" data-a="close">Cancel</button><button type="submit" class="btn pri" id="rgo"${st.rsel?'':' disabled'}>${st.rsel&&st.rsel[0]==='t'?'Attach':'Resume'}</button></div>`}
function newSess(id,ag=st.lag||'claude',q='',cwd='',mode='new'){id=id||R().s?.p||st.lp||P[0]?.id;st.ncwd=cwd;st.nst=mode;st.rsel=null;st.rq='';st.nsa=[id,ag,q,cwd];
  openModal(`<form class="dlg glow" id="nsf" aria-label="Start or resume a session">${dhd(mode==='resume'?'Resume a session':'New session','nsh')}<div class="seg dtabs" data-k="nst" role="tablist" aria-label="New or existing session"><button type="button" role="tab" class="${mode==='new'?'on':''}" aria-selected="${mode==='new'}" data-a="nstab" data-v="new">${ic('new')}New</button><button type="button" role="tab" class="${mode==='resume'?'on':''}" aria-selected="${mode==='resume'}" data-a="nstab" data-v="resume">${ic('history')}Resume</button></div><div id="nsbody">${mode==='resume'?resH():newH(id,ag,q,cwd)}</div></form>`);
  if(mode==='resume')loadHist();
  setTimeout(()=>{const t=$('#nsq');if(t&&q){t.focus();t.setSelectionRange(q.length,q.length)}},30)}
function nsTab(v){if(st.nst===v)return;const b=$('#nsbody'),h0=b.offsetHeight;st.nst=v;st.rsel=null;$('#nsh').textContent=v==='resume'?'Resume a session':'New session';
  document.querySelectorAll('#nsf .dtabs button').forEach(x=>{const on=x.dataset.v===v;x.classList.toggle('on',on);x.setAttribute('aria-selected',on)});M.seg($('#nsf .dtabs'));
  const [id,ag,q,cwd]=st.nsa;b.innerHTML=v==='resume'?resH():newH(id,ag,q,cwd);M.segs(b);M.grow(b,h0);M.fade(b,.35);if(v==='resume'){loadHist();$('#rq')?.focus()}else $('#nsq')?.focus()}
/* resuming: past Claude Code and Codex conversations on this machine, and tmux sessions SI didn't start */
let HIST=null,TMX=[];
const tilde=p=>APP&&p&&p.startsWith(APP.home)?'~'+p.slice(APP.home.length):p||'~';
async function loadHist(){if(APP){const [h,x]=await Promise.all([APP.history(),APP.tmuxSessions()]);HIST=h.sessions||[];TMX=(x.sessions||[]).filter(m=>!S.some(s=>s.tmux===m.name))}else{HIST=DEMO_HISTORY(T0);TMX=DEMO_TMUX}
  const l=$('#rlist');if(l){l.innerHTML=resRows();M.items(l.querySelectorAll('.rr'),{max:12})}}
const isId=q=>/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(q);
function resRows(){if(!HIST)return '<div class="empty"><span class="alive"></span><p>Looking for sessions on this machine…</p></div>';
  const q=st.rq.trim(),ql=q.toLowerCase(),has=x=>!ql||x.toLowerCase().includes(ql);
  const T=TMX.map((x,i)=>({x,i})).filter(({x})=>has(`${x.name} ${x.path} ${x.cmd}`)),H=HIST.map((x,i)=>({x,i})).filter(({x})=>has(`${x.title} ${x.id} ${x.cwd} ${AG[x.agent]?.n}`)).slice(0,40);
  const row=(k,icon,title,sub,right)=>`<button type="button" class="rr${st.rsel===k?' on':''}" role="option" aria-selected="${st.rsel===k}" data-a="rsel" data-v="${k}">${icon}<div class="rm"><b>${esc(title)}</b><small>${sub}</small></div>${right}</button>`;
  let h='';
  if(T.length)h+=`<div class="rg">Running in tmux</div>`+T.map(({x,i})=>row('t'+i,ic('attach'),x.name,`${esc(x.cmd)} in ${esc(tilde(x.path))}${x.attached?', attached elsewhere':''}`,'')).join('');
  if(H.length)h+=`<div class="rg">Conversations</div>`+H.map(({x,i})=>row('h'+i,logo(x.agent),x.title,`${esc(tilde(x.cwd))}, ${ago(Math.round((Date.now()-x.mtime)/MIN)).toLowerCase()}`,`<span class="id">${esc(x.id.slice(0,8))}</span>`)).join('');
  if(!T.length&&!H.length)h+=isId(q)?`<div class="rg">Session ID</div>`+['claude','codex'].filter(k=>st.tools[k]||!APP).map(k=>row('i'+k,logo(k),`Resume ${q.slice(0,8)}… in ${AG[k].n}`,`Runs in ${esc(PJ[st.lp]?.path||'~')}`,'')).join(''):`<div class="empty"><b>No sessions match</b><p>Paste a full session ID to resume one that isn't listed.</p></div>`;
  return h}
function pickRes(){const k=st.rsel;if(!k)return null;if(k[0]==='t'){const x=TMX[+k.slice(1)];return x&&{tmux:x.name,cwd:x.path,cmd:x.cmd,title:x.name}}
  if(k[0]==='h'){const x=HIST[+k.slice(1)];return x&&{agent:x.agent,id:x.id,cwd:x.cwd,title:x.title,branch:x.branch,mtime:x.mtime}}
  return {agent:k.slice(1),id:st.rq.trim(),cwd:APP?absOf(PJ[st.lp]?.path||'~'):(PJ[st.lp]?.path||'~'),title:''}}
const projAt=abs=>{if(!abs||!APP)return null;const top=tilde(abs).split('/')[1]||'';return (top&&PJ[pid(top)])||null};
function adopt(x,home){const ag=AG[x.agent]?x.agent:/^(claude|codex|gemini)$/.test(x.cmd)?x.cmd:'shell',p=projAt(x.path)||home||ensureProject(ROOT),rel=tilde(x.path||APP.home);
  const id='r'+Date.now().toString(36)+(++st.nid),s=mk({id,ag,p:p.id,t:x.title?ttl(x.title):`${AG[ag].s} in ${rel==='~'?'Home':rel.split('/').pop()}`,gen:x.title?0:1,cwd:rel!==p.path?rel:'',cwdAbs:x.path||APP.home,tmux:x.name,sid:x.sid||null,st:'run',created:(x.created||0)*1000||Date.now(),real:1,tab:ag==='shell'?'term':'chat'});
  S.push(s);SS[id]=s;return s}
async function resumeSess(x){if(!x)return;
  // already running? open it instead of starting a second copy of the same conversation
  if(APP&&x.id){const dup=S.find(s=>s.real&&s.sid===x.id&&s.st!=='done');if(dup){closeModal();go('session-'+dup.id);toast('That conversation is already open');return}
    if(st.tools.tmux){const ti=((await APP.tmux.info()).list||[]).find(t=>t.sid===x.id);if(ti){const s=adopt(ti);saveSessions();tmWatch();closeModal();go('session-'+s.id);toast(`Found it running in tmux ${ti.name}`);return}}}const rel=APP?tilde(x.cwd):(x.cwd||'~'),top=rel.split('/')[1]||'',p=(top&&PJ[pid(top)])||ensureProject(ROOT);
  const id=(APP?'r':'n')+Date.now().toString(36)+(++st.nid),ag=x.tmux?(/^(claude|codex)$/.test(x.cmd)?x.cmd:'shell'):x.agent;
  // a conversation SI started on an AI goes on on the same one
  const was=!x.tmux&&x.id?S.find(o=>o.real&&o.sid===x.id&&o.ag===ag&&o.ai):null;
  const s=mk({id,ag,p:p.id,t:x.title?ttl(x.title):`${AG[ag].s} in ${p.n}`,br:x.branch||p.br,cwd:rel!==p.path?rel:'',tmux:x.tmux||'si-'+id.slice(-6),foreign:x.tmux?1:0,sid:x.id||null,st:'run',created:Date.now(),tab:x.tmux||ag==='shell'?'term':'chat',ai:was?was.ai:null,aiN:was?was.aiN:null});
  if(APP){s.real=1;s.cwdAbs=x.cwd||APP.home;S.unshift(s);SS[id]=s;closeModal();go('session-'+id);
    const args=x.tmux?[]:ag==='claude'?['claude','--resume',x.id]:['codex','resume',x.id];
    if(await spawnReal(s,args,!!x.tmux)){toast(x.tmux?`Attached to ${x.tmux}`:'Resumed');saveSessions();if(s.tab==='chat')pollTranscript(s)}return}
  S.unshift(s);SS[id]=s;closeModal();go('session-'+id);
  if(x.tmux){s.ag='shell';s.term=[['dim',`Attached to tmux session ${x.tmux}. Detaching leaves it running.`],['o',x.cmd==='java'?'[14:31:40 INFO]: Steve joined the game':'~ $']];toast(`Attached to ${x.tmux}`);paint();return}
  s.msgs.push({r:'n',x:`Resumed ${AG[ag].n} session ${x.id.slice(0,8)}${x.mtime?` from ${ago(Math.round((Date.now()-x.mtime)/MIN)).toLowerCase()}`:''}.`},Um(x.title||'Continue'),A(`Picking this back up in ${p.n}${x.branch?` on \`${x.branch}\``:''}. Last time I got partway through; the open items are in the plan above. What should I do next?`));
  s.st='reply';s.since=Date.now();toast('Resumed');paint()}
const slug=q=>q.toLowerCase().replace(/[^a-z0-9\s-]/g,'').trim().split(/\s+/).slice(0,4).join('-')||'new-task';
const ttl=q=>{const w=q.replace(/[.?!\n].*$/s,'').split(/\s+/),t=w.slice(0,6).join(' ');return t.charAt(0).toUpperCase()+t.slice(1)+(w.length>6?'…':'')};
async function startSession(o){const p=PJ[o.pid]||ensureProject(ROOT),id=(APP?'r':'n')+Date.now().toString(36)+(++st.nid),q=(o.q||'').trim(),ag=o.ag;
  const br=o.wt?(o.br||'agent/'+slug(q)):p.br,wt=o.wt?`~/.agents/worktrees/${p.id}-${br.split('/').pop()}`:null;
  const s=mk({id,ag,p:p.id,t:o.t?o.t:q?ttl(q):ag==='shell'?`Terminal in ${(o.cwd||p.path).split('/').pop()||'Home'}`:`${AG[ag].s} in ${p.n}`,br,wt,cwd:o.cwd&&o.cwd!==p.path?o.cwd:'',tmux:'si-'+id.slice(-6),st:'run',created:Date.now(),tab:ag==='shell'?'term':'chat',ai:o.ai||null,aiN:o.ai?o.aiN||null:null,askedBy:o.askedBy||undefined});
  if(APP){s.real=1;s.cwdAbs=absOf(o.cwd||p.path);
    if(o.wt){const r=await APP.worktree(absOf(p.path),br,absOf(wt));if(r.error){toast(r.error);return}s.cwdAbs=r.path;s.cwd=wt}
    S.unshift(s);SS[id]=s;if(o.quiet)paint();else{closeModal();go('session-'+id)}
    if(ag==='claude'&&self.crypto?.randomUUID)s.sid=o.sid||crypto.randomUUID();
    // read-only: Claude Code in plan mode, Codex in a read-only sandbox (a helper another agent asked, app/asks.js)
    const ro=!o.ro?[]:ag==='claude'?['--permission-mode','plan']:ag==='codex'?['--sandbox','read-only']:[];
    const args=o.args||(ag==='shell'?[]:[AG[ag].cmd,...(s.sid?['--session-id',s.sid]:[]),...ro,...(q?[q]:[])]);
    if(await spawnReal(s,args)){if(ag==='shell'&&q&&!o.args){if(inTmux(s))APP.tmux.send(s.tmux,q,{agent:'shell'});else setTimeout(()=>APP.pty.write(id,q+'\r'),400)}if(!o.quiet)toast('Session started');saveSessions();return id}return}
  S.unshift(s);SS[id]=s;p.ago=0;if(o.quiet)paint();else{closeModal();go('session-'+id);toast('Session started')}
  if(ag==='shell'){s.term=[['dim',`New shell in ${s.wt||s.cwd||p.path}`]];if(q)shellCmd(s,q);return id}
  if(q){s.msgs.push(Um(q));run(s,[Tm('Read',p.amd||'README.md',p.amd?'38 lines':'52 lines'),Tm('Search','project files','24 files'),A(`I've read ${p.amd?`the project's ${p.amd}`:"the README; there's no AGENTS.md here yet"} and looked around ${p.n}. My plan:\n- find the code this touches\n- make the change${s.wt?` on \`${s.br}\``:''}\n- run the checks before calling it done\nShall I go ahead?`)],'reply')}
  else{s.st='reply';s.since=Date.now();s.msgs.push(A(`Ready in ${p.n}${s.wt?` on \`${s.br}\``:''}. What should I work on?`));paint()}return id}
function createSess(){if(st.nst==='resume'){if(!st.rsel)return toast('Pick a session to resume first.');return resumeSess(pickRes())}if(auCreate())return;const ag=$('input[name=ag]:checked').value,id=$('#nsp').value,wt=!!$('#nswt')?.checked,br=$('#nsb')?.value.trim()||'agent/new-task',q=$('#nsq').value.trim();
  startSession({ag,pid:id,wt,br,q,...aiChosen(ag),cwd:st.ncwd&&st.ncwd!==PJ[id].path&&st.ncwd.startsWith(PJ[id].path)?st.ncwd:''})}

/* picker: a searchable popover for choosing a project, in place of a native select */
let PK=null;
// other lists the picker shows, by the id of their field: {ph, label, list(q) -> [{id, h}], pick(id, button)}
const PKS={};
function pickerH(id,val,label){const p=PJ[val];return `<input type="hidden" id="${id}" value="${esc(val||'')}"><button type="button" class="pkb" id="${id}b" data-a="pk" data-v="${id}" aria-haspopup="listbox" aria-expanded="false" aria-label="${label}: ${esc(p?p.n:'none')}">${ic('folder')}<span>${esc(p?p.n:'Choose a project')}</span>${ic('chev','pkv')}</button>`}
function openPicker(id){closePicker();const b=$('#'+id+'b');if(!b)return;b.setAttribute('aria-expanded','true');
  const m=document.createElement('div');m.className='pkm';m.id='pkm';const src=PKS[id];m.innerHTML=`<label class="pkq">${ic('search')}<input id="pkq" placeholder="${src?src.ph:'Find a project'}" aria-label="${src?src.ph:'Find a project'}" autocomplete="off" spellcheck="false"></label><div class="pkl" id="pkl" role="listbox" aria-label="${src?src.label:'Projects'}"></div>`;
  document.body.append(m);PK={id,b,m,i:0,L:[]};pkRender(true);placePicker();M.pop(m,{y:PK.up?8:-8,scale:.97,d:.45,origin:PK.up?'50% 100%':'50% 0%'});M.items(m.querySelectorAll('.pko'),{max:12,y:4,stagger:.012,d:.35});$('#pkq').focus()}
function pkRender(first){const q=($('#pkq')?.value||'').trim().toLowerCase(),cur=$('#'+PK.id)?.value,src=PKS[PK.id];
  if(src){PK.L=src.list(q);if(first)PK.i=Math.max(0,PK.L.findIndex(x=>x.id===cur));PK.i=Math.max(0,Math.min(PK.i,PK.L.length-1));
    $('#pkl').innerHTML=PK.L.length?PK.L.map((x,i)=>`<button type="button" class="pko${i===PK.i?' on':''}" role="option" aria-selected="${x.id===cur}" data-a="pko" data-v="${esc(x.id)}">${x.h}${x.id===cur?ic('check','pkc'):''}</button>`).join(''):`<p class="pke">Nothing matches “${esc(q)}”</p>`;
    $('#pkl .pko.on')?.scrollIntoView({block:'nearest'});return}
  PK.L=P.filter(p=>!q||p.n.toLowerCase().includes(q)||(p.br||'').toLowerCase().includes(q));if(first)PK.i=Math.max(0,PK.L.findIndex(p=>p.id===cur));PK.i=Math.max(0,Math.min(PK.i,PK.L.length-1));
  $('#pkl').innerHTML=PK.L.length?PK.L.map((p,i)=>`<button type="button" class="pko${i===PK.i?' on':''}" role="option" aria-selected="${p.id===cur}" data-a="pko" data-v="${p.id}">${ic('folder')}<span class="pkn">${mark1(p.n,q?[q]:[])}</span>${p.br?`<small class="mono">${esc(p.br)}</small>`:''}${p.id===cur?ic('check','pkc'):''}</button>`).join(''):`<p class="pke">No project matches “${esc(q)}”</p>`;
  $('#pkl .pko.on')?.scrollIntoView({block:'nearest'})}
function pkMove(d){if(!PK||!PK.L.length)return;const b=[...document.querySelectorAll('#pkl .pko')];b[PK.i]?.classList.remove('on');PK.i=(PK.i+d+PK.L.length)%PK.L.length;b[PK.i]?.classList.add('on');b[PK.i]?.scrollIntoView({block:'nearest'})}
function placePicker(){const r=PK.b.getBoundingClientRect(),m=PK.m,w=Math.max(300,r.width),below=innerHeight-r.bottom-14,up=below<300&&r.top>below;PK.up=up;
  m.style.width=w+'px';m.style.left=Math.max(8,Math.min(r.left,innerWidth-w-8))+'px';m.style.maxHeight=Math.min(380,(up?r.top:below)-8)+'px';
  if(up){m.style.top='';m.style.bottom=(innerHeight-r.top+6)+'px'}else{m.style.bottom='';m.style.top=(r.bottom+6)+'px'}}
function closePicker(back){if(!PK)return;const{m,b}=PK;PK=null;b.setAttribute('aria-expanded','false');M.out(m,()=>m.remove(),{y:0,scale:.98});if(back&&b.isConnected)b.focus()}
function pickProj(v){if(!PK)return;const{id,b}=PK;if(PKS[id]){PKS[id].pick(v,b);closePicker(true);return}const p=PJ[v];if(!p)return;$('#'+id).value=v;b.querySelector('span').textContent=p.n;b.setAttribute('aria-label',`Project: ${p.n}`);closePicker(true);$('#'+id).dispatchEvent(new Event('change',{bubbles:true}))}

/* attaching: the paperclip opens Files in a pick mode; what you pick comes back as chips */
const attH=(s,rm='attrm')=>s.att.map((a,i)=>a.img?`<span class="im${a.up?' up':''}"${a.up?' aria-busy="true"':''} title="${esc(a.p||a.n)}"><img src="${esc(srcOf(a))}" alt="${esc(a.n)}"><button class="x" data-a="${rm}" data-v="${i}" aria-label="Remove image">${ic('x')}</button></span>`:`<span${a.up?' class="up" aria-busy="true"':''} title="${esc(a.p||a.n)}">${ic(a.d?'folder':'file')}${esc(a.n)}<button class="x" data-a="${rm}" data-v="${i}" aria-label="Remove ${esc(a.n)}">${ic('x')}</button></span>`).join('');
const paintAtt=s=>{const el=s===MAIN?$('#matt'):pq(s,'.comp .att');if(el)el.innerHTML=attH(s,s===MAIN?'mattrm':'attrm')};
const refsOf=att=>att.map(a=>'@'+(/\s/.test(a.p)?`"${a.p}"`:a.p)).join(' ');
const fileUrl=p=>'file://'+encodeURI(p).replace(/#/g,'%23').replace(/\?/g,'%3F');
const srcOf=a=>a.u||fileUrl(a.p);
/* Ctrl+V a screenshot into SI's box or a session's box: it's saved under ~/.agents/si/pastes and goes with the message.
   It shows at once, faded until the computer has it; a message waits for that. */
// what the bytes are, whatever the name says: a phone's picker doesn't always say
const sniff=b=>b[0]===0x89&&b[1]===0x50?'image/png':b[0]===0xff&&b[1]===0xd8?'image/jpeg':b[0]===0x47&&b[1]===0x49&&b[2]===0x46?'image/gif':b[8]===0x57&&b[9]===0x45&&b[10]===0x42&&b[11]===0x50?'image/webp':'';
async function addFiles(s,fs,n){
  for(const f of fs){const im=/^image\/(png|jpeg|webp|gif)$/.test(f.type)||!f.type&&/\.(png|jpe?g|webp|gif)$/i.test(f.name||''),u=im?URL.createObjectURL(f):null;
    if(!APP){s.att.push({n:n||'Pasted image',p:`pasted-${Date.now().toString(36)}.png`,u,img:1});paintAtt(s);continue}
    const a={n:n||f.name||'Picture',p:'',u,img:im?1:0,up:1};s.att.push(a);paintAtt(s);
    const b=new Uint8Array(await f.arrayBuffer()),t=sniff(b),r=t?await APP.savePaste(b,t):await APP.saveFile(b,f.name||'file');
    if(r.error){toast(r.error);const i=s.att.indexOf(a);if(i>=0)s.att.splice(i,1);if(u)URL.revokeObjectURL(u)}
    else{a.p=r.path;delete a.up;if(t&&!u)a.u=URL.createObjectURL(f);a.img=t?1:0;if(PHONE&&a.u)PIMG.set(r.path,a.u)}
    paintAtt(s)}}
// what you send waits for that (the box keeps your words); a message from an agent (si send) doesn't
const uploading=s=>s.att.some(a=>a.up)&&(toast('One moment: what you attached is still on its way to the computer.'),true);
async function pasteImages(e,s){const cd=e.clipboardData;if(!cd||cd.getData('text/plain').trim())return;
  const fs=[...cd.items].filter(i=>i.kind==='file'&&/^image\//.test(i.type)).map(i=>i.getAsFile()).filter(Boolean);if(!fs.length)return;e.preventDefault();
  addFiles(s,fs,'Pasted image')}
/* on the phone the paperclip opens the phone's own picker (the app answers the page's file input with it): photos and
   files from the phone go to the computer, next to pasted screenshots, and the message points the agent at them there.
   The computer's own files are in Files */
let PICK=null;
function phonePick(s){
  if(!PICK){PICK=document.createElement('input');PICK.type='file';PICK.multiple=true;PICK.hidden=true;document.body.append(PICK);
    PICK.addEventListener('change',()=>{const t=SS[PICK.dataset.sid],fs=[...PICK.files];PICK.value='';if(t&&fs.length)addFiles(t,fs,'')})}
  PICK.dataset.sid=s.id;PICK.click()}
/* the phone's page can't open the computer's files by address: an image there comes over the line once, and stays */
const PIMG=new Map();
function phoneImg(p){let u=PIMG.get(p);
  if(u===undefined){PIMG.set(p,u=null);APP.readImage(p).then(r=>{if(!r||r.error||!r.bytes){PIMG.set(p,'');return}
    const v=URL.createObjectURL(new Blob([r.bytes],{type:r.type||''}));PIMG.set(p,v);document.querySelectorAll('img[data-p]').forEach(i=>{if(i.dataset.p===p)i.src=v})})}
  return {p,u:u||''}}
const imgTag=(u,alt)=>typeof u==='string'?`<img src="${esc(u)}" alt="${alt}" loading="lazy">`:`<img data-p="${esc(u.p)}"${u.u?` src="${esc(u.u)}"`:''} alt="${alt}">`;
document.addEventListener('paste',e=>{const t=e.target;if(t.id==='mq')pasteImages(e,MAIN);else if(t.classList?.contains('ci')&&paneS(t))pasteImages(e,paneS(t))});
/* an image in a message you sent: pasted here, or an @path to an image in the transcript */
const IMGRX=/@(?:"([^"]+\.(?:png|jpe?g|webp|gif))"|(\S+\.(?:png|jpe?g|webp|gif)))/gi;
function userImgs(m){const L=[...(m.img||[])];let x=m.x||'';
  if(!L.length&&APP)x=x.replace(IMGRX,(_,a,b)=>{const p=a||b;if(p.startsWith('/')){L.push(PHONE?phoneImg(p):fileUrl(p));return ''}return _}).trim();
  else if(L.length)x=x.replace(IMGRX,'').trim();
  return {x,L}}
async function startPick(s){if(!s)return;const n=await resolvePath(s.cwdAbs?tilde(s.cwdAbs):(PJ[s.p]?.path||'~'));fm.pick={sid:s.id};fm.sel=new Set();
  if(n&&n!==fm.cur){fm.back.push(fm.cur);fm.fwd=[];fm.cur=n;if(APP)await ensure(n,true)}go('files')}
function finishPick(nodes){const s=SS[fm.pick?.sid];fm.pick=null;nodes=nodes.filter(n=>n&&!n.trash&&n!==ROOT);if(!s)return;
  const add=nodes.map(n=>({n:n.n,p:APP&&n.abs?n.abs:pathOf(n),d:!!n.d})).filter(a=>!s.att.some(x=>x.p===a.p));s.att.push(...add);
  go('session-'+s.id);if(add.length)toast(`Attached ${add.length===1?add[0].n:add.length+' items'}`)}

/* highlights the typed words in a match */
const mark1=(t,ws)=>{let h=esc(t);for(const w of ws){const i=h.toLowerCase().indexOf(w);if(i>=0&&!/[<>&]/.test(h.slice(i,i+w.length)))h=h.slice(0,i)+'<mark>'+h.slice(i,i+w.length)+'</mark>'+h.slice(i+w.length)}return h};

/* settings: a page of their own, like Agents. A row says what it sets and, in one line, what that does, with its
   control on the right; a section is its name over its rows */
const PREF=(()=>{try{return JSON.parse(localStorage.getItem('si.prefs')||'{}')}catch{return {}}})();
const savePrefs=()=>{try{localStorage.setItem('si.prefs',JSON.stringify(PREF))}catch{}};
let LOOK={blur:false,compositor:null};
function applyLook(){const r=document.documentElement;if(PREF.theme==='light'||PREF.theme==='dark')r.dataset.theme=PREF.theme;else delete r.dataset.theme;if(APP&&APP.lookTheme)APP.lookTheme(PREF.theme||'system');
  r.toggleAttribute('data-glass',!!APP&&PREF.glass!=='solid'&&!!LOOK.blur);r.style.setProperty('--ga',PREF.ga??.72)}
const lookNote=()=>!LOOK.compositor?'Glass needs a compositor that blurs windows, like Hyprland or KWin.':LOOK.blur?`${esc(LOOK.compositor)}’s blur is on, so the desktop shows through.`:`${esc(LOOK.compositor)}’s blur is off, so SI stays solid until you turn it on.`;
const setRow=(b,note,ctl='',at='')=>`<div class="set"${at}><div><b>${b}</b><small${note.id?` id="${note.id}"`:''}>${note.t||note}</small></div>${ctl}</div>`;
const segH=(k,lab,opts,cur)=>`<div class="seg" data-k="${k}" role="radiogroup" aria-label="${lab}">${opts.map(([v,l])=>`<label><input type="radio" name="${k}" value="${v}"${cur===v?' checked':''}><span>${l}</span></label>`).join('')}</div>`;
// a choice made elsewhere (the palette, SI's menu) shows on the page too
function segPick(k,v){const r=$(`input[name=${k}][value=${v}]`);if(r&&!r.checked){r.checked=true;M.seg(r.closest('.seg'))}}
const setSec=(h,first)=>h?`<section class="sec${first?' first':''}">${h}</section>`:'';
V.settings=()=>{const g=PREF.glass==='solid'?'solid':'system',ga=PREF.ga??.72,ph=APP&&APP.phone;if(ph)(ph.get||ph.topic)().then(o=>{if(o&&!o.error){PH=o;phonePaint()}});upLoad();
  return `<div class="page">${hdr({t:'Settings'})}${setSec(`<h3 class="sg">Appearance</h3><div class="sets">
${setRow('Theme',`System follows ${PHONE?'this phone':'your computer'}’s light or dark mode.`,segH('theme','Theme',[['system','System'],['light','Light'],['dark','Dark']],PREF.theme||'system'))}
${PHONE?'':APP?setRow('Window',{id:'lookn',t:lookNote()},segH('glass','Window background',[['system','Glass'],['solid','Solid']],g))+
setRow('Glass opacity','Lower lets more of the desktop through.',`<div class="rng"><input type="range" id="gas" min=".35" max=".95" step=".01" value="${ga}" style="--p:${gaP(ga)}" aria-label="Glass opacity"><span class="num" id="gav">${Math.round(ga*100)}%</span></div>`,` id="gaset"${g==='solid'?' hidden':''}`)
:setRow('Window','In the SI app it turns to glass when your compositor blurs windows.')}
${setRow('Where SI lives',PHONE?'Show SI on your pages, or hide it.':APP&&APP.buddy?'On the desktop SI stays where you put it. Drag to move, click to talk.':'In the app, SI can also live on your desktop, outside the window.',segH('buddy','Where SI lives',[['app','In the app'],...(APP&&APP.buddy?[['desk','Desktop']]:[]),['off','Hidden']],PREF.buddy||'app'))}
</div>`,1)}${setSec(webSets())}${setSec(phoneSets())}${setSec(upSets())}</div>`};
const openSettings=()=>go('settings');
const gaP=v=>((v-.35)/.6).toFixed(3);

/* SI on your phone. On the computer: pair a phone by showing it a code, ping it when something needs you, and keep the
   computer awake while agents work. On the phone: where its pings come from, and the computer it's paired with */
let PH=null;
const phoneSets=()=>APP&&APP.phone&&APP.phone.pair?`<h3 class="sg">Phone</h3><div class="sets" id="phs">${phoneH()}</div>`:PHONE&&APP&&APP.shell?`<h3 class="sg">This phone</h3><div class="sets" id="phs">${phoneH()}</div>`:'';
function phoneH(){const o=PH||{};
  if(PHONE)return `<div class="set"><div><b>Computer</b><small>${esc(APP.host)}. SI on your phone works through SSH over Tailscale.${UP&&UP.newer?` SI ${esc(UP.latest.version)} is out for it: Update is in Settings on the computer.`:''}</small></div><button type="button" class="btn" data-a="phforget">Forget</button></div>
<div class="set"><div><b>Pings</b><small>${!o.topic?'Turn on pings in Settings on the computer, and this phone shows them.':o.allowed==='no'?"Android isn't letting SI show notifications, so pings can't reach this phone.":o.allowed==='ask'?'Allow notifications, and this phone shows a ping when a session needs you.':'This phone shows a ping when a session needs you, even with SI closed. Only that something does, never what.'}</small></div>${o.topic&&o.allowed&&o.allowed!=='yes'?'<button type="button" class="btn" data-a="phallow">Allow</button>':''}</div>${phUpH()}`;
  const ph=o.phones||[];
  return `<div class="set"><div><b>${ph.length?ph.length>1?'Your phones':'Your phone':'Pair a phone'}</b><small>${ph.length?ph.map(x=>`${esc(x.name)} <button type="button" class="lk" data-a="phrm" data-v="${esc(x.id)}" aria-label="Remove ${esc(x.name)}">Remove</button>`).join(' · '):'Use SI from your phone: its sessions, chats and terminals, over Tailscale.'}</small></div><button type="button" class="btn" data-a="phpair">${ph.length?'Pair another':'Pair'}</button></div>
<div class="set"><div><b>Pings</b><small>When a session needs you while you're away from this window, SI on your phone shows a ping, even when it's closed. It goes through ntfy.sh and says only that something needs you.${o.topic?` Another device can get them in the ntfy app, from <span class="num">${esc(o.topic)}</span>.`:''}</small></div><span class="phrow">${o.topic?'<button type="button" class="lk" data-a="phtest">Test</button>':''}<button type="button" class="tg" data-a="phpings" aria-pressed="${!!o.pings}" aria-label="Pings"></button></span></div>
<div class="set"><div><b>Stay awake</b><small>While agents work and this computer is plugged in, it doesn't sleep, even with the lid closed, so your phone can reach it.</small></div><button type="button" class="tg" data-a="phawake" aria-pressed="${!!o.awake}" aria-label="Stay awake"></button></div>`}
function phonePaint(){const b=$('#phs');if(b)b.innerHTML=phoneH()}
async function phoneAct(a,v){const P=APP.phone;
  if(a==='phpings'||a==='phawake'){const k=a==='phpings'?'pings':'awake',o=await P.set({[k]:!(PH&&PH[k])});if(o.error)return toast(o.error);PH=o;phonePaint()}
  else if(a==='phrm'){const x=(PH?.phones||[]).find(p=>p.id===v);const o=await P.remove(v);if(o.error)return toast(o.error);PH={...PH,phones:o.phones};phonePaint();toast(`${x?x.name:'The phone'} can't reach SI any more`)}
  else if(a==='phtest'){const o=await P.test();toast(o.error||'Sent a test ping')}
  else if(a==='phpair')phonePair()
  else if(a==='phallow')APP.phone.allow()
  else if(a==='phforget')APP.shell.forget()}
async function phonePair(){const o=await APP.phone.pair();if(o.error){toast(o.error);return}
  openModal(`<form class="dlg glow" id="phf" aria-label="Pair a phone" tabindex="-1">${dhd('Pair a phone')}<div id="phb"><div class="qr">${o.qr?`<img src="${esc(o.qr)}" alt="Pairing code">`:`<p class="hint">Install qrencode to show the code here.</p>`}</div>
<p class="phl">Open SI on your phone and scan this. It works once, for the next five minutes, and only over Tailscale.</p><p class="hint num">${esc(o.user)}@${esc(o.host)}${o.port!==22?` · port ${o.port}`:''}</p></div>
<div class="dact"><button type="button" class="btn" data-a="phcopy" data-v="${esc(o.link)}">Copy link</button><button type="button" class="btn pri" data-a="close">Cancel</button></div></form>`)}
APP&&APP.phone&&APP.phone.onPings&&APP.phone.onPings(o=>{PH={...PH,...o};phonePaint()});
APP&&APP.phone&&APP.phone.onPaired&&APP.phone.onPaired(p=>{if(p.phones){PH={...PH,phones:p.phones}}const b=$('#phb');
  if(b){b.innerHTML=`<div class="empty"><b>${p.error?'Not paired':p.expired?'The code expired':`Paired with ${esc(p.name)}`}</b><p>${p.error?esc(p.error):p.expired?'Pair again to show a new one.':'Your phone can reach SI now. Pings and Stay awake are in Settings.'}</p></div>`;const c=$('#phf .dact');if(c)c.innerHTML='<button type="button" class="btn pri" data-a="close">Done</button>'}
  else if(p.name)toast(`Paired with ${p.name}`)});

/* updates. The computer's (app/update.js) in a section of their own: the version, and once a newer one is out, Update
   and What's new. On the phone, the app's own (phone/page/bridge.js) under This phone. Never in rose, which is for what
   needs you; the sidebar's version line says it too, in its own grey, so it's seen without opening Settings */
let UP=null,UPP=null;
const verLine=()=>`SI ${esc(APP.version)} on ${esc(APP.host||'this machine')}${PHONE?(UPP&&UPP.newer?` · <a href="#settings">Phone app ${esc(UPP.latest)} is out</a>`:''):UP&&UP.newer?` · <a href="#settings">${esc(UP.latest.version)} is out</a>`:''}`;
const upSets=()=>!PHONE&&APP&&APP.update?`<h3 class="sg">Updates</h3><div class="sets" id="ups">${upH()}</div>`:'';
const upLk=a=>`<button type="button" class="lk" data-a="${a}">What’s new</button>`;
const upPct=o=>`Downloading${o.progress!=null?` ${Math.round(o.progress*100)}%`:''}…`;
function upH(){const o=UP||{version:APP.version,state:'idle'},v=o.latest&&o.latest.version,e=o.error&&o.error.text;
  const busy={downloading:upPct(o),verifying:'Checking the package…',installing:'Installing. Your computer asks for your password.',restarting:'SI restarts now. Your sessions keep running.'}[o.state];
  if(busy)return setRow(o.state==='restarting'?`SI ${esc(v)} is installed`:`Updating to SI ${esc(v)}`,busy);
  if(v){const bad=e&&o.error.when==='install';
    return setRow(`SI ${esc(v)} is out`,bad?esc(e):o.installed?`You have ${esc(o.version)}. Updating asks for your password, then SI restarts; your sessions keep running.`:`You have ${esc(o.version)}, from source: update it with git pull.`,
      o.canInstall?`<span class="phrow">${upLk('upnew')}<button type="button" class="btn" data-a="upgo">${bad?'Try again':'Update'}</button></span>`:upLk('upnew'))}
  return setRow(o.checked&&!e?`SI ${esc(o.version)}, up to date`:`SI ${esc(o.version)}`,o.state==='checking'?'Looking for a new version…':e?esc(e):o.installed?'SI looks for a new version when it starts and every few hours.':'This SI runs from source, so it updates with git pull.',
    `<button type="button" class="btn" data-a="upcheck"${o.state==='checking'?' disabled':''}>Check now</button>`)}
// the app on the phone: the same row, Android's own dialog in place of the password
function phUpH(){const o=UPP;if(!o||!o.current)return '';const v=o.latest,e=o.error&&o.error.text,bad=e&&o.error.when==='install';
  const busy={downloading:upPct(o),installing:'Android asks you to confirm it.'}[o.state];
  if(busy&&v)return setRow(`Updating SI on your phone to ${esc(v)}`,busy,o.state==='installing'&&o.confirm?`<button type="button" class="btn" data-a="phupgo">Confirm</button>`:'');
  if(o.newer&&v)return setRow(`SI on your phone ${esc(v)} is out`,bad?esc(e):`You have ${esc(o.current)}. Android asks you to confirm, and this phone stays paired.`,`<span class="phrow">${upLk('phupnew')}<button type="button" class="btn" data-a="phupgo">${bad?'Try again':'Update'}</button></span>`);
  return setRow(o.checked&&!e?`SI on your phone ${esc(o.current)}, up to date`:`SI on your phone ${esc(o.current)}`,o.state==='checking'?'Looking for a new version…':e?esc(e):'It looks for a new version when it opens, at most every few hours.',`<button type="button" class="btn" data-a="phupcheck"${o.state==='checking'?' disabled':''}>Check now</button>`)}
function upPaint(){const b=$('#ups');if(b)b.innerHTML=upH();const p=$('#sver');if(p)p.innerHTML=verLine();if(PHONE)phonePaint()}
const upLoad=()=>{if(APP&&APP.update)APP.update.get().then(o=>{if(o&&o.version){UP=o;upPaint()}});if(PHONE&&APP&&APP.phone&&APP.phone.update){UPP=APP.phone.update.state();upPaint()}};
async function upAct(a){
  if(a.startsWith('ph')){APP.phone.update[{phupcheck:'check',phupgo:'install',phupnew:'open'}[a]]();return}
  const U=APP.update,o=await (a==='upnew'?U.open():a==='upcheck'?U.check():U.install());
  if(!o||!o.version){if(o&&o.error)toast(o.error);return}
  UP=o;upPaint();if(a==='upcheck'&&!o.newer&&!o.error)toast(`SI ${o.version} is the newest`)}
APP&&APP.update&&APP.update.onState(o=>{UP=o;upPaint()});
APP&&APP.phone&&APP.phone.update&&APP.phone.update.onState(o=>{UPP=o;upPaint()});
upLoad();

/* skills: write one, or bring them in from GitHub or a folder */
const toolsH=()=>`<div class="fld"><span class="lb">Turn on for</span><div class="chks">${['claude','codex'].filter(k=>st.tools[k]||!APP).map(k=>`<label class="chk"><input type="checkbox" name="skto" value="${k}" checked>${logo(k)} ${AG[k].n}</label>`).join('')}</div></div>`;
function addSkill(tab){st.skt=tab||st.skt||'write';if(!APP&&st.skt==='dir')st.skt='write';st.skr=null;
  openModal(`<form class="dlg glow" id="skf" aria-label="Add a skill">${dhd('Add a skill')}<div class="seg dtabs" data-k="skt" role="tablist" aria-label="Where the skill comes from">${[['write','Write one','pencil'],['git','From GitHub','fetch'],...(APP?[['dir','From a folder','folder']]:[])].map(([k,l,i])=>`<button type="button" role="tab" class="${st.skt===k?'on':''}" aria-selected="${st.skt===k}" data-a="sktab" data-v="${k}">${ic(i)}${l}</button>`).join('')}</div><div id="skbody">${skBody()}</div></form>`)}
function skTab(v){if(st.skt===v)return;const b=$('#skbody'),h0=b.offsetHeight;st.skt=v;if(st.skr&&st.skr.token&&APP)APP.skillForget(st.skr.token);st.skr=null;
  $$('#skf .dtabs button').forEach(x=>{const on=x.dataset.v===v;x.classList.toggle('on',on);x.setAttribute('aria-selected',on)});M.seg($('#skf .dtabs'));b.innerHTML=skBody();M.grow(b,h0);M.fade(b,.35);b.querySelector('input[type=text]')?.focus()}
function skBody(){
  if(st.skt==='write')return `<div class="fld"><label class="lb" for="skn">Name</label><input type="text" id="skn" placeholder="release-notes" spellcheck="false" autocomplete="off"><p class="hint">Saved as <span class="mono">~/.agents/skills/<span id="sknp">release-notes</span>/SKILL.md</span></p></div><div class="fld"><label class="lb" for="skd">When to use it</label><input type="text" class="sans" id="skd" placeholder="Use when writing release notes from merged pull requests"><p class="hint">Agents read this one line in every session to decide whether to open the skill.</p></div><div class="fld"><label class="lb" for="skb2">Instructions</label><textarea id="skb2" rows="7" placeholder="The steps, rules and examples the agent follows"></textarea></div>${toolsH()}<div class="dact"><button type="button" class="btn gh" data-a="close">Cancel</button><button type="submit" class="btn pri">Add skill</button></div>`;
  if(st.skt==='git')return `<div class="fld"><label class="lb" for="sku">Repository or folder on GitHub</label><div class="row2"><input type="text" id="sku" placeholder="github.com/anthropics/skills" spellcheck="false" autocomplete="off" value="${esc(st.sku||'')}"><button type="button" class="btn" data-a="skscan">Find skills</button></div><p class="hint">SI makes a shallow clone, lists every folder with a SKILL.md, and copies the ones you pick into ~/.agents/skills.</p></div><div id="skres">${skRes()}</div>`;
  return `<div class="fld"><span class="lb">Folder</span><div class="row2"><span class="inp mono" id="skdir">${esc(st.skdir?tilde(st.skdir):'None chosen')}</span><button type="button" class="btn" data-a="skpick">Choose…</button></div><p class="hint">A skill folder, or a folder of them. Each needs a SKILL.md.</p></div><div id="skres">${skRes()}</div>`}
function skRes(){const r=st.skr;if(!r)return '';if(r.busy)return `<div class="empty"><span class="alive"></span><p>${esc(r.busy)}</p></div>`;if(r.error)return `<p class="err">${esc(r.error)}</p>`;
  if(!r.skills.length)return '<div class="empty"><b>No skills found</b><p>None of its folders has a SKILL.md.</p></div>';
  return `${r.sample?'<p class="hint" style="margin-top:12px">An example of what SI finds. The preview can’t reach GitHub; the SI app clones the repository.</p>':''}<div class="cklist">${r.skills.map((x,i)=>`<label class="ck${x.have?' dis':''}"><input type="checkbox" name="skpick" value="${i}"${x.have?' disabled':' checked'}>${ic('skill')}<div class="rm"><b>${esc(x.name)}</b><small>${esc(x.have?'Already in ~/.agents/skills':x.desc||'No description')}</small></div></label>`).join('')}</div>${toolsH()}<div class="dact"><button type="button" class="btn gh" data-a="close">Cancel</button><button type="submit" class="btn pri">Add selected</button></div>`}
const skTools=()=>$$('input[name=skto]:checked').map(x=>x.value);
async function skScan(src){st.skr={busy:src.url?'Cloning and looking for skills…':'Looking for skills…'};const b=$('#skbody'),h0=b.offsetHeight;$('#skres').innerHTML=skRes();M.grow(b,h0);
  if(APP){const r=await APP.skillScan(src);st.skr=r.error?{error:r.error}:{token:r.token,skills:r.skills}}
  else{await new Promise(r=>setTimeout(r,900));st.skr={sample:1,skills:DEMO_GH.map(([name,desc])=>({name,desc,rel:name,have:SK.some(x=>x.n===name)}))}}
  if(!$('#skres'))return;const h1=b.offsetHeight;$('#skres').innerHTML=skRes();M.grow(b,h1);M.items($$('#skres .ck'),{stagger:.04})}
async function skSubmit(){const tools=skTools();
  if(st.skt==='write'){const name=$('#skn').value.trim(),desc=$('#skd').value.trim(),body=$('#skb2').value;
    if(APP){const r=await APP.skillCreate({name,desc,body,tools});if(r.error)return toast(r.error);await initAgentsApp()}
    else{if(!/^[a-z0-9][a-z0-9-]*$/.test(name))return toast('Use lowercase letters, digits and dashes for the name, like release-notes.');if(!desc)return toast('Add a line on when to use it, so agents know.');if(SK.some(x=>x.n===name))return toast(`You already have a skill named ${name}.`);
      SK.unshift({n:name,tok:Math.ceil(desc.length/4),d:desc,aws:false,cl:tools.includes('claude')?'link':null,cx:tools.includes('codex')?'link':null})}
    closeModal();if(R().v==='skills'||R().v==='agents')view();toast(`Added ${name}`);return}
  const r=st.skr;if(!r||!r.skills)return;const pick=$$('input[name=skpick]:checked').map(x=>r.skills[+x.value]);if(!pick.length)return toast('Pick at least one skill.');
  if(APP){const x=await APP.skillInstall(r.token,pick.map(p=>p.rel),tools);st.skr=null;if(x.error)toast(x.error);await initAgentsApp();closeModal();view();if(x.done?.length)toast(`Added ${x.done.length===1?x.done[0]:x.done.length+' skills'}`);return}
  pick.forEach(p=>SK.unshift({n:p.name,tok:Math.ceil(p.desc.length/4),d:p.desc,aws:false,cl:tools.includes('claude')?'link':null,cx:tools.includes('codex')?'link':null}));st.skr=null;closeModal();view();toast(`Added ${pick.length===1?pick[0].name:pick.length+' skills'}`)}

const inFM=()=>{const v=R().v;return (v==='files'||v==='project')&&!!$('#fm')};
const selArr=()=>[...fm.sel];

/* events */
document.addEventListener('pointerdown',e=>{if(CTX&&!e.target.closest('.ctx')){const m=e.target.closest('[data-a=smenu],[data-a=gmenu]'),k=m&&(m.dataset.g?'g:'+m.dataset.g:m.dataset.s);st.ctxWas=k&&k===CTX.dataset.s?{id:k,t:performance.now()}:null;hideCtx()}if(PK&&!e.target.closest('#pkm')&&!e.target.closest('[data-a=pk]'))closePicker()},true);
addEventListener('resize',()=>closePicker());
document.addEventListener('click',e=>{if(e.target.id==='modal')return closeModal();
  const r=R();if(!e.target.closest('.menu,[data-a=menu]'))shown().forEach(x=>{if(x.menu){x.menu=false;paintSession(x)}});
  const b=e.target.closest('[data-a]');if(!b)return;const a=b.dataset.a,v=b.dataset.v,s=b.dataset.s?SS[b.dataset.s]:b.closest('#mth')?MAIN:paneS(b)||r.s;
  if(b.closest('.ctx'))hideCtx();
  switch(a){
  case 'go':go(v);break;
  case 'new':newSess();break;
  case 'nav':document.body.classList.toggle('nav');break;
  case 'menu':s.menu=!s.menu;paintSession(s);break;
  case 'smenu':{const id=b.dataset.s,w=st.ctxWas;st.ctxWas=null;if(w&&w.id===id&&performance.now()-w.t<800)break;const q=b.getBoundingClientRect();sesMenu(SS[id],q.left,q.bottom+4)}break;
  case 'sren':renStart(s);break;
  case 'gmenu':{const g=GR[b.dataset.g],w=st.ctxWas;st.ctxWas=null;if(!g||(w&&w.id==='g:'+g.id&&performance.now()-w.t<800))break;const q=b.getBoundingClientRect();grpMenu(g,q.left,q.bottom+4)}break;
  case 'gsplit':gSplit(GR[b.dataset.g]);break;
  case 'gout':s.menu=false;gOut(s);break;
  case 'sdel':delAsk(s);break;
  case 'tab':s.tab=v;if(v==='web')webPick(s);setTab(s);break;
  case 'wview':case 'wnav':case 'wext':case 'wopen':webAct(a,b,s);break;
  case 'choose':choose(b.closest('#mth,#mcol')||R().v==='home'?MAIN:paneS(b)||R().s,+v);break;
  case 'steps':{const k=+v;s.open.has(k)?s.open.delete(k):s.open.add(k);s===MAIN?paintMain():paintSession(s)}break;
  case 'mchip':mainAsk(v);break;
  case 'mnew':mainNew();break;
  case 'more':{const s=b.closest('#mth')?MAIN:paneS(b)||R().s;if(!s)break;const sc=b.closest('.log,.mth'),h0=sc?sc.scrollHeight:0;const B=[];let g=-1;s.msgs.forEach((m,i)=>{if(m.r==='t'){if(g<0){g=i;B.push(i)}}else{g=-1;B.push(i)}});
    const k=B.findIndex(i=>i>=s.wfrom);s.wfrom=B[Math.max(0,k-CHUNK)]||0;if(s===MAIN)paintMain();else paintSession(s);if(sc)sc.scrollTop+=sc.scrollHeight-h0}break;
  case 'mshow':MAIN.shown=true;paintMain();setTimeout(()=>{const th=$('#mth');if(th)th.scrollTop=th.scrollHeight},30);break;
  case 'sgo':sgAccept(+v);break;
  case 'mterm':MAIN.tab='term';go('session-main');break;
  case 'bdesk':setBuddy('desk');break;
  case 'bhide':setBuddy('off');break;
  case 'send':{const c=pq(s,'.ci');if(!uploading(s)&&send(s,c.value)){c.value='';size(c)}c.focus()}break;
  case 'stop':stop(s);break;
  case 'revive':revive(s);break;
  case 'pend':pendAct(b.closest('#mth,#mcol')?MAIN:paneS(b)||R().s,v);break;
  case 'perm':answerPerm(s,v);break;
  case 'ans':answerQ(s,v);break;
  case 'auto':s.auto=!s.auto;paintSession(s);break;
  case 'attach':PHONE?phonePick(s):startPick(s);break;
  case 'attrm':s.att.splice(+v,1);paintAtt(s);break;
  case 'mattrm':MAIN.att.splice(+v,1);paintAtt(MAIN);$('#mq')?.focus();break;
  case 'pkok':finishPick([...fm.sel]);break;
  case 'pkno':{const s=SS[fm.pick?.sid];fm.pick=null;s?go('session-'+s.id):fmPaint()}break;
  case 'pk':PK&&PK.id===v?closePicker(true):openPicker(v);break;
  case 'pko':pickProj(v);break;
  case 'file':s.fi=+v;paintSession(s);break;
  case 'review':SS[v].tab=b.dataset.t||'changes';break;
  case 'rediff':loadDiff(s);break;
  case 'settings':openSettings();break;
  case 'phpair':case 'phpings':case 'phawake':case 'phrm':case 'phtest':case 'phallow':case 'phforget':phoneAct(a,v);break;
  case 'upcheck':case 'upgo':case 'upnew':case 'phupcheck':case 'phupgo':case 'phupnew':upAct(a);break;
  case 'key':termKey(s,v);break;
  case 'phcopy':navigator.clipboard.writeText(v).then(()=>toast('Copied the pairing link. It works once, for five minutes.'),()=>{});break;
  case 'resume':newSess(null,undefined,'','','resume');break;
  case 'nstab':nsTab(v);break;
  case 'rsel':{st.rsel=v;$$('#rlist .rr').forEach(x=>{const on=x.dataset.v===v;x.classList.toggle('on',on);x.setAttribute('aria-selected',on)});const g=$('#rgo');g.disabled=false;g.textContent=v[0]==='t'?'Attach':'Resume'}break;
  case 'addskill':addSkill();break;
  case 'sktab':skTab(v);break;
  case 'skscan':{const u=$('#sku').value.trim();if(!u){$('#sku').focus();break}st.sku=u;skScan({url:u})}break;
  case 'skpick':APP.pickFolder().then(r=>{if(!r.dir)return;st.skdir=r.dir;$('#skdir').textContent=tilde(r.dir);skScan({dir:r.dir})});break;
  case 'skrm':ask(`Remove ${v}?`,`Its folder moves to the trash, and Claude Code and Codex stop seeing it.`,'Remove',async()=>{if(APP){const r=await APP.skillRemove(v);if(r.error)return toast(r.error);await initAgentsApp()}else SK=SK.filter(x=>x.n!==v);view();toast(`Removed ${v}`)});break;
  case 'copybr':s.menu=false;paintSession(s);navigator.clipboard.writeText(s.br).then(()=>toast('Branch name copied'),()=>toast('Copying was blocked. Select the branch name in the header instead.'));break;
  case 'merge':ask(`Merge ${s.br} into main?`,`${s.files.length} files go into main, and the worktree is removed.`,'Merge',()=>{clearTimeout(s.tm);s.busy=false;s.merged=`Merged into main at ${hm(Date.now())}.`;s.st='done';paint();toast('Merged into main')});break;
  case 'commit':ask('Commit these changes?',`${s.files.length} files are committed to <code>${esc(s.br)}</code>.`,'Commit',()=>{s.merged=`Committed to ${s.br} at ${hm(Date.now())}.`;s.st='done';paint();toast('Committed')});break;
  case 'discard':ask('Discard this worktree?',`The branch <code>${esc(s.br)}</code> and its ${s.files.length} changed files are deleted. This can't be undone.`,'Discard',()=>{clearTimeout(s.tm);s.busy=false;s.files=[];s.merged='Discarded. Nothing was merged.';s.st='done';paint();toast('Discarded')});break;
  case 'end':s.menu=false;ask(s.foreign?'Detach from this session?':'End this session?',s.foreign?`SI closes its view. The tmux session <code>${esc(s.tmux)}</code> keeps running.`:s.real?`${AG[s.ag].n} stops and its terminal${st.tools.tmux?' and tmux session':''} close. The transcript stays on disk.`:`${AG[s.ag].n} stops and its tmux pane closes. The conversation and changes stay here.`,s.foreign?'Detach':'End session',()=>{if(s.real){if(inTmux(s)){if(!s.foreign)APP.tmux.kill(s.tmux);if(s.pty){APP.pty.kill(s.id,false);s.pty=0}}else APP.pty.kill(s.id,!s.foreign)}clearTimeout(s.tm);clearInterval(s.iv);s.busy=false;s.q=[];s.st='done';lostPend(s);paint();saveSessions();tmWatch();toast(s.foreign?'Detached':'Session ended')});break;
  case 'cfm':{const f=st.cfm;closeModal();if(f)f()}break;
  case 'close':closeModal();break;
  case 'undo':{const f=UNDO[v];delete UNDO[v];b.closest('.toast')?.remove();if(f)f()}break;
  case 'tg':{const x=SK.find(k=>k.n===v),k=b.dataset.k;if(APP){APP.toggleSkill(x.n,k==='cl'?'claude':'codex',!x[k]).then(r=>{if(r.error)return toast(r.error);x[k]=x[k]?null:'link';b.setAttribute('aria-pressed',!!x[k]);$('#skb').innerHTML=budget()});break}x[k]=x[k]?null:'link';b.setAttribute('aria-pressed',!!x[k]);$('#skb').innerHTML=budget()}break;
  case 'sf':st.sf=v;view();break;
  case 'madd':memEdit(v,null);break;
  case 'medit':{const n=b.closest('.note');memEdit(n.dataset.p,n.dataset.k)}break;
  case 'mcancel':memDone();break;
  case 'mrm':{const n=b.closest('.note');memDel(n.dataset.p,n.dataset.k)}break;
  case 'mshare':memShare(b);break;
  case 'awsoff':SK.forEach(x=>{if(x.aws)x.cl=null});view();toast('AWS skills turned off for Claude Code');break;
  case 'link':if(APP){APP.linkSkills(v==='cl'?'claude':'codex').then(async r=>{if(r.error)return toast(r.error);await initAgentsApp();view();toast(`Linked ${r.linked} skill${r.linked===1?'':'s'} into ${v==='cl'?'Claude Code':'Codex'}`)});break}LK[v]=true;SK.forEach(x=>{if(!x[v])x[v]='link'});view();toast(`${v==='cl'?'Claude Code':'Codex'} linked`);break;
  /* file manager */
  case 'fback':fmBack();break;case 'ffwd':fmFwd();break;case 'fup':fmUp();break;
  case 'fview':fm.view=v||(fm.view==='icons'?'details':'icons');fmPaint();M.items($('#fmv').querySelectorAll('.it,.dr'),{stagger:.008});break;
  case 'finfo':toggleInfo();break;
  case 'fplaces':fm.places=!fm.places;fmPaint();break;
  case 'ffq':fm.fq=!fm.fq;fmPaint();if(fm.fq)$('#fq').focus();break;
  case 'fpedit':fm.pedit=true;fmPaint();break;
  case 'fcrumb':fmGo(chain(fm.cur)[+v]);break;
  case 'fsort':if(fm.sort===v)fm.asc=!fm.asc;else{fm.sort=v;fm.asc=v==='name'}fmPaint('view');break;
  case 'fplace':{if(v==='home')fmGo(ROOT);else if(v==='trash')fmGo(TRASH);else if(v==='hub')resolvePath('~/.agents').then(n=>n?fmGo(n):toast('~/.agents doesn’t exist yet. SI creates it when you link a tool.'));else if(v.startsWith('pin:'))resolvePath('~/'+v.slice(4)).then(n=>n&&fmGo(n));else if(v.startsWith('local:'))fmGo(fm.locals[+v.slice(6)])}break;
  case 'fmore':{const bb=b.getBoundingClientRect(),it=(a,i,l,k='')=>`<button role="menuitem" data-a="${a}">${ic(i)}<span>${l}</span>${k?`<kbd>${k}</kbd>`:''}</button>`;
    showCtx(bb.right-240,bb.bottom+6,(narrow()?it('fview','grid',fm.view==='icons'?'Show as details':'Show as icons'):'')+(fm.cur.trash?it('fempty','trash','Empty trash'):it('fnewdir','fnew','New folder','Ctrl Shift N')+it('fnewfile','file','New text file'))+'<hr>'+it('fhid','eye',fm.hidden?'Hide hidden files':'Show hidden files','Ctrl H')+it('fpedit','pencil','Type a path','Ctrl L')+(APP?it('freload','reload','Reload','F5'):it('fopendir','upload','Open a folder from this computer')))}break;
  case 'fopen':fmOpenItem(selArr()[0]);break;
  case 'fstart':fmSession('agent');break;
  case 'fshell':fmSession('shell');break;
  case 'faskfile':fmSession('agent',selArr()[0]);break;
  case 'fcut':case 'fcopy':{const s2=selArr();fm.clip={op:a==='fcut'?'cut':'copy',nodes:s2};fmPaint('view');toast(`${a==='fcut'?'Cut':'Copied'} ${what(s2)}. Paste with Ctrl V.`)}break;
  case 'fpaste':fmPaste();break;
  case 'fpastein':fmPaste(selArr()[0]);break;
  case 'fren':fm.ren=selArr()[0];fmPaint('view');break;
  case 'fcopypath':fmCopyPaths(fm.sel.size?selArr():[fm.cur]);break;
  case 'fpin':{const n=selArr()[0];const i=fm.pins.indexOf(n.n);if(i>=0)fm.pins.splice(i,1);else fm.pins.push(n.n);fmPaint();toast(i>=0?'Unpinned':'Pinned to places')}break;
  case 'funpin':{const i=fm.pins.indexOf(v);if(i>=0)fm.pins.splice(i,1);fmPaint();toast('Unpinned')}break;
  case 'ftrash':opTrash(selArr());break;
  case 'frestore':opRestore(selArr());break;
  case 'fempty':opEmpty();break;
  case 'fnewdir':opNew(true);break;case 'fnewfile':opNew(false);break;
  case 'fselall':fm.sel=new Set(fm.list);fmPaint('sel');break;
  case 'fhid':fm.hidden=!fm.hidden;fm.sel.clear();fmPaint();break;
  case 'freload':refresh();break;
  case 'fopendir':$('#fmdir').click();break;
  }});
document.addEventListener('focusout',e=>{if(e.target.id==='sren'&&st.ren)renEnd(true);if(e.target.id==='fren'&&fm.ren)opRename(fm.ren,e.target.value);if(e.target.id==='fpath'&&fm.pedit){setTimeout(()=>{if(fm.pedit&&document.activeElement?.id!=='fpath'){fm.pedit=false;fmPaint()}},150)}});
document.addEventListener('keydown',e=>{const t=e.target;
  if((t.id==='mq'||t.classList?.contains('ci'))&&(sgKey(e)||mnKey(e)))return;
  if(SD&&SD.on&&e.key==='Escape'){sdEnd(null);return}
  if(t.classList?.contains('ni')){if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();t.form.requestSubmit()}else if(e.key==='Escape'){e.preventDefault();memDone()}return}
  if(t.id==='sren'){if(e.key==='Enter'&&!e.isComposing){e.preventDefault();renEnd(true,true)}else if(e.key==='Escape'){e.preventDefault();renEnd(false,true)}return}
  if(t.matches?.('#slist a.nr[data-s]')&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!$('#modal').classList.contains('on')){const s=SS[t.dataset.s];
    if(e.key==='F2'){e.preventDefault();renStart(s);return}if(e.key==='Delete'){e.preventDefault();delAsk(s);return}}
  if(PK&&e.key==='Escape'){e.preventDefault();closePicker(true);return}
  if(CTX&&e.key==='Escape'){hideCtx(true);return}
  if(CTX&&(e.key==='ArrowDown'||e.key==='ArrowUp')){e.preventDefault();const bs=[...CTX.querySelectorAll('button')],i=bs.indexOf(document.activeElement);bs[(i+(e.key==='ArrowDown'?1:-1)+bs.length)%bs.length].focus();return}
  if(e.key==='Escape'&&(DR||BAND)){if(DR)endDrag(e,true);if(BAND){BAND.el?.remove();BAND=null}return}
  const open=$('#modal').classList.contains('on');
  if(!open&&inFM()&&!t.closest('.launch')&&e.key==='F5'&&APP){e.preventDefault();refresh();return}
  if(!open&&inFM()&&(t===document.body||t.closest('#fm'))&&fmKey(e))return;
  if(e.key==='Escape'){closeModal();document.body.classList.remove('nav');shown().forEach(x=>{if(x.menu){x.menu=false;paintSession(x)}});return}
  if(t.classList?.contains('ci')&&e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();if(!uploading(paneS(t))&&send(paneS(t),t.value)){t.value='';size(t);mnPaint(t)}}
  else if(t.id==='mq'&&e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();mainAsk(t.value)}
  else if(t.id==='nsq'&&e.key==='Enter'&&(e.ctrlKey||e.metaKey)&&!e.isComposing){e.preventDefault();createSess()}
  else if(t.classList?.contains('ti')&&e.key==='Enter')termEnter(paneS(t),t);
  else if(t.id==='pkq'){if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();pkMove(e.key==='ArrowDown'?1:-1)}else if(e.key==='Enter'){e.preventDefault();const p=PK.L[PK.i];if(p)pickProj(p.id)}else if(e.key==='Tab')closePicker()}
  else if(t.id==='rq'&&(e.key==='ArrowDown'||e.key==='ArrowUp')){e.preventDefault();const b=$$('#rlist .rr');if(!b.length)return;let i=b.findIndex(x=>x.dataset.v===st.rsel);i=i<0?0:(i+(e.key==='ArrowDown'?1:-1)+b.length)%b.length;b[i].click();b[i].scrollIntoView({block:'nearest'})}});
document.addEventListener('input',e=>{const t=e.target;
  if(t.classList?.contains('ci')){const s=paneS(t);if(s)s.draft=t.value;size(t);sgUpd(t);mnUpd(t,e)}
  else if(t.id==='mq'){st.mq=t.value;size(t,240);sgUpd(t);mnUpd(t,e)}
  else if(t.id==='sq'){st.sq=t.value;$('#skr').innerHTML=skrows()}
  else if(t.classList?.contains('ni'))nsize(t);
  else if(t.id==='pkq'){PK.i=0;pkRender()}
  else if(t.id==='rq'){st.rq=t.value;st.rsel=null;const g=$('#rgo');if(g)g.disabled=true;$('#rlist').innerHTML=resRows();if(isId(t.value.trim())){const f=$('#rlist .rr');if(f)f.click()}}
  else if(t.id==='skn'){const v=t.value.trim();$('#sknp').textContent=v||'release-notes'}
  else if(t.id==='gas'){PREF.ga=+t.value;t.style.setProperty('--p',gaP(PREF.ga));$('#gav').textContent=Math.round(PREF.ga*100)+'%';applyLook();savePrefs()}
  else if(t.id==='fq'){fm.q=t.value;fm.sel.clear();fmPaint('view');$('#fmst').innerHTML=statusH()}
  else if(t.id==='fzoom'){fm.z=+t.value;const g=$('#fmv .grid');if(g)g.style.setProperty('--z',fm.z+'px')}
  else if(t.id==='nsb')t.dataset.t=1;
  else if(t.id==='nsq'){size(t,260);const b=$('#nsb');if(b&&!b.dataset.t)b.value='agent/'+slug(t.value)}});
document.addEventListener('change',e=>{const t=e.target;
  if(t.id==='fmdir'){openLocalFolder([...t.files]);t.value=''}
  else if(t.id==='lwt')st.lwt=t.checked;
  else if(t.name==='buddy'){M.seg(t.closest('.seg'));setBuddy(t.value)}
  else if(t.name==='theme'){M.seg(t.closest('.seg'));PREF.theme=t.value;savePrefs();applyLook()}
  else if(t.name==='webswitch'){M.seg(t.closest('.seg'));PREF.webSwitch=t.value;savePrefs()}
  else if(t.name==='glass'){M.seg(t.closest('.seg'));PREF.glass=t.value;savePrefs();applyLook();const g=$('#gaset');if(g)g.hidden=t.value==='solid'}
  else if(t.id==='nsp'){$('#nsw').innerHTML=wsOpts(t.value);const q=$('#nsq').value;if(q&&$('#nsb'))$('#nsb').value='agent/'+slug(q)}
  else if(t.id==='nswt'){$('#nsb').hidden=!t.checked;$('#nsw .hint').hidden=!t.checked}
  else if(t.name==='ag'){M.seg(t.closest('.seg'));aiFieldSet(t.value);const sh=t.value==='shell';$('#nsl').textContent=sh?'First command':'First message';$('#nsq').placeholder=sh?'For example git status':'What should it do?'}});
document.addEventListener('submit',e=>{if(e.target.classList?.contains('note')){e.preventDefault();memSave(e.target);return}const f=e.target.id;if(f==='nsf'){e.preventDefault();createSess()}else if(f==='mf'){e.preventDefault();MAIN.wait?mainStop():mainAsk($('#mq').value)}else if(f==='skf'){e.preventDefault();skSubmit()}});
document.addEventListener('dblclick',e=>{const nx=e.target.closest('.note:not(.ed) .nx');if(nx){const n=nx.closest('.note');memEdit(n.dataset.p,n.dataset.k);return}const r=e.target.closest('#rlist .rr');if(r){st.rsel=r.dataset.v;createSess();return}
  const n=e.target.closest('#slist a.nr[data-s] .t');if(n){e.preventDefault();getSelection()?.removeAllRanges();renStart(SS[n.parentNode.dataset.s])}});
// right-click on a session in the sidebar, or the menu key on one: Rename and Delete
document.addEventListener('contextmenu',e=>{const a=e.target.closest('#slist .srow');if(!a)return;const n=a.querySelector('[data-g],[data-s]'),g=GR[n?.dataset.g],s=SS[n?.dataset.s];if(!g&&(!s||st.ren===s.id))return;
  e.preventDefault();let x=e.clientX,y=e.clientY;if(!x&&!y){const q=a.getBoundingClientRect();x=q.left+28;y=q.bottom+4}g?grpMenu(g,x,y):sesMenu(s,x,y)});
addEventListener('hashchange',()=>{document.body.classList.remove('nav');view()});
// where the sidebar is a drawer (a narrow window, the phone): swipe in from the left edge to open it, and back to close it
{let x0=null,y0=0,on=false;
  addEventListener('touchstart',e=>{const t=e.touches[0];x0=null;if(e.touches.length!==1||!(PHONE||innerWidth<761))return;on=document.body.classList.contains('nav');if(on||t.clientX<24){x0=t.clientX;y0=t.clientY}},{passive:true});
  addEventListener('touchmove',e=>{if(x0==null)return;const t=e.touches[0],dx=t.clientX-x0,dy=t.clientY-y0;if(Math.abs(dy)>12&&Math.abs(dy)>Math.abs(dx)){x0=null;return}
    if(!on&&dx>48){document.body.classList.add('nav');x0=null}else if(on&&dx<-48){document.body.classList.remove('nav');x0=null}},{passive:true});
  addEventListener('touchend',()=>{x0=null},{passive:true})}
// the key row's buttons mustn't take the focus from the terminal, or the phone's keyboard would close
document.addEventListener('pointerdown',e=>{if(e.target.closest('.keys button'))e.preventDefault()});

/* start */
(async function boot(){
  document.body.insertAdjacentHTML('afterbegin',DEFS);if(matchMedia('(prefers-reduced-motion: reduce)').matches)document.querySelectorAll('.defs animateTransform').forEach(a=>a.remove());applyLook();
  if(APP){APP.sessions.onChange&&APP.sessions.onChange(d=>sessionsIn(d).catch(()=>{}));APP.memory.onChange(async()=>{const was=JSON.stringify(MEM);await initMemory();if(JSON.stringify(MEM)!==was)memPaint()});APP.onLook(l=>{LOOK=l||LOOK;applyLook();const n=$('#lookn');if(n)n.innerHTML=lookNote()});APP.look().then(l=>{LOOK=l||LOOK;applyLook()})}
  document.querySelectorAll('[data-ic]').forEach(e=>e.insertAdjacentHTML('afterbegin',ic(e.dataset.ic)));
  buildVFS(typeof SNAP!=='undefined'?SNAP:null);
  if(APP){const [w,pr]=await Promise.all([APP.which(),APP.projects()]);st.tools=w;
    setProjects((pr.projects||[]).map(x=>({id:pid(x.name),n:x.name,path:'~/'+x.name,stack:x.stack||'',br:x.branch||null,dirty:x.dirty||0,commit:x.commit||0,amd:x.agents||false,pin:false})));
    fm.pins=P.filter(p=>p.br).slice(0,5).map(p=>p.n);await initAgentsApp();
    // the Home project first: sessions in folders that aren't projects belong to it, and used to be dropped here
    const home=ensureProject(ROOT),saved=(await APP.sessions.load()).sessions||[],tinfo=st.tools.tmux?((await APP.tmux.info()).list||[]):[],alive=new Set(tinfo.map(x=>x.name));
    if(PREF.mainSid)mainPrep().then(o=>{if(!o)return;MAIN.sid=PREF.mainSid;MAIN.created=0;pollTranscript(MAIN);if(alive.has('si-main'))mainStart()});
    // the same conversation saved more than once, none of them running (resumed twice before SI checked for that):
    // keep the newest. Copies that are running all stay
    const one=new Map();for(const o of saved){if(!o.sid||alive.has(o.tmux))continue;const k=o.ag+o.sid,a=one.get(k);if(!a||(o.created||0)>(a.created||0))one.set(k,o)}
    const keep=o=>!o.sid||alive.has(o.tmux)||(one.get(o.ag+o.sid)===o&&!saved.some(x=>x.sid===o.sid&&x.ag===o.ag&&alive.has(x.tmux)));
    const dropped=saved.length-saved.filter(keep).length;
    for(const o of saved.filter(keep)){const p=PJ[o.p]||projAt(o.cwdAbs)||home;const s=mk({...o,p:p.id,real:1,tab:o.ag==='shell'?'term':'chat',st:alive.has(o.tmux)?'run':'done'});S.push(s);SS[s.id]=s;if(s.st==='run')spawnReal(s,[],true)}
    // sessions SI started and then lost track of are still running in tmux: bring them back
    const known=new Set(saved.map(o=>o.tmux));let back=0;
    for(const x of tinfo){if(!/^si-/.test(x.name)||x.name==='si-main'||known.has(x.name))continue;adopt(x,home);back++}
    // groups come back from what each session saved: its group and its place in it
    for(const s of S)if(s.grp)(GR[s.grp]||=({id:s.grp,ids:[],focus:null})).ids.push(s.id);
    for(const id in GR){const g=GR[id];g.ids.sort((a,b)=>(SS[a].gi||0)-(SS[b].gi||0));g.ids.slice(GMAX).forEach(i=>SS[i].grp=null);g.ids=g.ids.slice(0,GMAX);
      if(g.ids.length<2){g.ids.forEach(i=>SS[i].grp=null);delete GR[id]}else g.focus=g.ids[0]}
    if(back||dropped){saveSessions();tmWatch()}}
  else{setProjects(kids(ROOT).filter(n=>n.d&&n.meta).map(projFromNode));
    fm.pins=DEMO_PINS.filter(n=>PJ[pid(n)]);initAgentsDemo();
    const hub=kids(ROOT).find(x=>x.n==='.agents');if(hub){for(const f of HUB){const parts=f.rel.split('/');let d=hub;for(const seg of parts.slice(0,-1)){let x=kids(d).find(k=>k.n===seg&&k.d);if(!x){x={n:seg,d:1,c:[],m:T0/1e3,sample:1};vAdd(d,x)}d=x}vAdd(d,{n:parts.at(-1),d:0,s:f.txt.length,m:T0/1e3,txt:f.txt,sample:1})}}
    for(const o of DEMO_SESSIONS(T0)){const s=mk(o);if(o.tab)s.tab=o.tab;S.push(s);SS[s.id]=s}
    const s2=SS.s2;s2.iv=setInterval(()=>{const m=s2.msgs.find(x=>x.run);if(!m){clearInterval(s2.iv);return}s2.prog=Math.min(58,s2.prog+3);m.d=`${s2.prog} of 58 tests`;
      if(s2.prog>=58){m.run=false;m.d='58 passed';clearInterval(s2.iv);run(s2,[A('All 58 tests pass. Before I call it done I want to time a dry run against the database, which needs network access.'),PERM2],'review')}else{if(R().s===s2)paintSession(s2)}},1800)}
  aiBoot();autoBoot();flBoot();webBoot();MAIN.p=ensureProject(ROOT).id;st.lp=P[0]?.id||'';view()})();
