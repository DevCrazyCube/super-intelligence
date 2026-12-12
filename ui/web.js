/* The Browser tab, and the pages agents open. The page itself is a view the main process draws over the tab's .wv box
   (app/browser.js); this draws the bar above it, the empty and error states, the View rows in the chat and the dot on
   the tab, and decides when a page is shown. What an agent opened comes from its transcript (app/pages.js, as chat rows
   and as web:found events) and from local addresses on its terminal's screen (tmux:state). On the phone there's no
   view: the tab says what the page is, and View opens it in the phone's browser.
   Loaded before app.js; nothing here runs until app.js calls webBoot(). */
const WEBK={artifact:'Artifact',doc:'Claude Doc',local:'Local page',file:'HTML file',nav:'Page'};
const WEB={typed:0,wk:'',last:'',raf:0,ro:null,els:[],save:0};
// a page on the internet opens on the phone too; a local one lives on the computer
const webRemote=p=>{try{const u=new URL(p.u);return /^https?:$/.test(u.protocol)&&!/^(localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0)$/.test(u.hostname)}catch{return false}};
// the computer's window, which has views; the preview and the phone don't
const webW=()=>APP&&!PHONE&&APP.web?APP.web:null;
const webRoot=s=>s.cwdAbs||(APP&&PJ[s.p]?absOf(PJ[s.p].path):'');
const webHost=u=>{try{const x=new URL(u);return x.protocol==='file:'?decodeURIComponent(x.pathname).replace(APP?APP.home:'\u0000','~'):x.host+(x.pathname!=='/'?x.pathname:'')}catch{return u}};
const webShowing=s=>onScreen(s)&&s.tab==='web';
const webPage=p=>p&&typeof p.u==='string'?{u:p.u,t:String(p.t||''),k:WEBK[p.k]?p.k:'nav',v:p.v}:null;

/* the tab */
function webHTML(s){const p=s.web||s.wnext;
  if(PHONE)return `<div class="wph"><div class="empty">${p?`<b>${esc(p.t||webHost(p.u))}</b><p class="wpu mono">${esc(webHost(p.u))}</p>${webRemote(p)?`<button class="btn pri" data-a="wopen">Open</button>`:'<p>This page is on the computer. Open it in SI there.</p>'}`:'<p>Pages this session opens show up here.</p>'}</div></div>`;
  return `<div class="web">${webBar(s)}${webG(s)}${webBody(s)}</div>`}
// on Google's sign-in: Google refuses apps' browsers, so say how else to get in. Claude's email sign-in works here
const webGs=s=>!s.werr&&s.wst&&typeof s.wst.google==='string'?s.wst.google:'';
function webG(s){const g=webGs(s);if(!g)return '';let h='';try{h=new URL(g).hostname}catch{}
  const say=/(^|\.)claude\.ai$/.test(h)?'Google doesn’t allow signing in inside apps. On Claude, choose Continue with email, open the link it sends on your phone, and type the code it shows here.':'Google doesn’t allow signing in inside apps. Sign in with email if the site offers it, or open the site in your browser.';
  return `<div class="callout wnote" data-g="${esc(g)}"><span>${say}</span><button type="button" class="btn sm" data-a="wext" data-v="${esc(g)}">Open in browser</button></div>`}
function webBar(s){const w=s.wst||{},p=s.web,ld=p&&w.loading;
  const nav=p?`<button type="button" class="ib" data-a="wnav" data-v="back" aria-label="Back"${w.back?'':' disabled'}>${ic('back')}</button><button type="button" class="ib" data-a="wnav" data-v="forward" aria-label="Forward"${w.fwd?'':' disabled'}>${ic('fwd')}</button><button type="button" class="ib" data-a="wnav" data-v="${ld?'stop':'reload'}" aria-label="${ld?'Stop':'Reload'}">${ic(ld?'x':'reload')}</button>`:'';
  return `<form class="wbar" data-s="${esc(s.id)}" aria-label="Address bar">${nav}<label class="wurl"><input class="wu" type="text" value="${esc(p?webShown(p.u):'')}" placeholder="Type an address" aria-label="Address" spellcheck="false" autocomplete="off"></label>${p?`<button type="button" class="ib" data-a="wext" aria-label="Open in browser" title="Open in browser">${ic('open')}</button>`:''}</form>`}
// the address as you'd type it: a file as its path
const webShown=u=>{try{const x=new URL(u);return x.protocol==='file:'?decodeURIComponent(x.pathname):u}catch{return u}};
function webErr(s){const e=s.werr||{};return `<div class="tend" data-u="${esc(e.url||'')}"><div class="empty"><b>This page didn’t load</b><p>${esc(webHost(e.url||s.web.u))}: ${esc(String(e.error||'').replace(/^ERR_/,'').replace(/_/g,' ').replace(/[.\s]+$/,'').toLowerCase())}.${/^(localhost|127\.|\[::1\])/.test(webHost(e.url||s.web.u))?' Check that its server is still running.':''}</p><button class="btn" data-a="wnav" data-v="reload">Try again</button></div></div>`}
// what changed since the tab was drawn: the page, the error, the buttons and the address, unless you're typing one
const webBody=s=>!s.web?'<div class="wempty"><p>Pages this session opens show up here.</p></div>':s.werr?webErr(s):'<div class="wv"></div>';
function webPaint(s){const sb=pq(s,'.sbody');if(!sb)return;
  if(PHONE){const h=webHTML(s);if(sb.dataset.w!==h){sb.dataset.w=h;sb.innerHTML=h}return}
  const f=sb.querySelector('.wbar'),body=sb.querySelector('.web')?.lastElementChild;if(!f||!body)return;const w=s.wst||{},p=s.web;
  if(!!f.querySelector('[data-a=wext]')!==!!p)f.outerHTML=webBar(s);
  const want=!p?'wempty':s.werr?'tend':'wv';if(!body.classList.contains(want)||(s.werr&&body.dataset.u!==s.werr.url)){body.outerHTML=webBody(s);webSync()}
  const gn=sb.querySelector('.wnote'),gw=p?webGs(s):'';if((gn?gn.dataset.g:'')!==gw){gn?.remove();if(gw)sb.querySelector('.web')?.lastElementChild?.insertAdjacentHTML('beforebegin',webG(s))}
  if(!p)return;const g=sb.querySelector('.wbar'),b=g.querySelector('[data-v=back]'),fw=g.querySelector('[data-v=forward]'),r=g.querySelector('[data-v=reload],[data-v=stop]');
  if(b)b.disabled=!w.back;if(fw)fw.disabled=!w.fwd;
  if(r){const ld=!!w.loading&&!s.werr;if(r.dataset.v!==(ld?'stop':'reload')){r.dataset.v=ld?'stop':'reload';r.setAttribute('aria-label',ld?'Stop':'Reload');r.innerHTML=ic(ld?'x':'reload')}}
  const u=g.querySelector('.wu');if(u&&document.activeElement!==u&&u.value!==webShown(p.u))u.value=webShown(p.u)}
// the tab coming up: the newest page if one waits, loaded into the session's view
function webPick(s){if(!s.wnext&&!s.web){const m=[...(s.msgs||[])].reverse().find(x=>x.r==='w');if(m)s.wnext=webPage(m)}
  if(s.wnext){s.web=s.wnext;s.wnext=null;s.werr=null;s.wst=null;webSave(s)}s.wnew=0}
function webShow(s,again){const W=webW();if(W&&s.web&&!s.werr)W.open(s.id,s.web.u,webRoot(s),!!again).then(r=>{if(r&&r.error){s.werr={error:r.error,url:s.web.u};webPaint(s)}});webSync()}
// show a page in the session's Browser tab, from a View row or when switching to it
function webGo(s,p){p=webPage(p);if(!p)return;
  if(PHONE){s.web=p;s.wnext=null;s.wnew=0;webSave(s);if(webRemote(p))APP.shell?.open(p.u);else toast('This page is on the computer. Open it in SI there.');if(onScreen(s))paintSession(s);return}
  const same=s.web&&s.web.u===p.u;s.web=same?{...s.web,t:p.t||s.web.t,v:p.v}:p;s.wnext=null;s.wnew=0;if(!same){s.werr=null;s.wst=null}webSave(s);
  s.tab='web';if(onScreen(s))setTab(s);else go('session-'+s.id)}
function webSave(s){if(s.main){PREF.mainWeb=s.web?{u:s.web.u,t:s.web.t,k:s.web.k}:null;savePrefs();return}clearTimeout(WEB.save);WEB.save=setTimeout(saveSessions,600)}

/* a page an agent opened (live: from the watcher, or a local address on its screen) */
async function webSaw(s,p,from){p=webPage(p);if(!s||!p)return;
  const seen=s.wseen||(s.wseen=new Map()),v=p.v==null?'':String(p.v);if(seen.has(p.u)&&seen.get(p.u)===v)return;seen.set(p.u,v);
  if(seen.size>200)seen.delete(seen.keys().next().value);
  if(s.web&&s.web.u===p.u){
    // a new version of the page that's open: load it again, even out of sight. A Claude Doc updates itself
    s.web={...s.web,t:p.t||s.web.t,v:p.v};webSave(s);if(p.k!=='doc')webW()?.reload(s.id,p.u);
    if(!webShowing(s)){s.wnew=1;webDot(s)}return}
  s.wnext=p;
  if(!PHONE&&PREF.webSwitch==='switch'&&webLooking(s)&&Date.now()-WEB.typed>3000&&await webW()?.focused()){
    if(s.main&&R().v==='home'){webPick(s);MAIN.tab='web';go('session-main');return}
    webPick(s);s.tab='web';setTab(s);return}
  s.wnew=1;webDot(s)}
const webLooking=s=>onScreen(s)||(s.main&&R().v==='home');
function webDot(s){if(onScreen(s))paintSession(s)}
// local addresses on a session's screen: the first look only notes what's there already
function webScreen(s,urls){if(!Array.isArray(urls))return;if(!s.wurls){s.wurls=new Set(urls);return}
  for(const u of urls)if(!s.wurls.has(u)){s.wurls.add(u);let t=u;try{const x=new URL(u);t=x.host+(x.pathname!=='/'?x.pathname:'')}catch{}webSaw(s,{k:'local',u,t},'screen')}}
// what the view is showing: its address and title become the session's page, which SI remembers
function webState(s,w){if(!s||!w)return;
  if(w.download){toast(`Downloads are off in SI’s browser. Open the page in your browser to get ${w.download||'the file'}.`);return}
  if(w.blocked){toast(w.blocked==='file'?'Only HTML files in this session’s folder open here.':`SI’s browser opens web pages only, not ${w.blocked}: links.`);return}
  if(w.error){s.werr={error:w.error,url:w.url||(s.web&&s.web.u)};if(onScreen(s)&&s.tab==='web')webPaint(s);return}
  // a page that loaded clears an error; the state that follows a failed load doesn't
  if(w.nav)s.werr=null;s.wst=w;
  if(s.web&&w.url&&w.url!=='about:blank'&&!s.werr){const was=s.web.u+'|'+s.web.t;s.web={...s.web,u:w.url,t:w.title&&w.title!==w.url?w.title:s.web.t};if(s.web.u+'|'+s.web.t!==was)webSave(s)}
  if(onScreen(s)&&s.tab==='web')webPaint(s)}

/* the views: each shown Browser tab's box, sent to the main process, which places its view there. Nothing may be drawn
   over a view, so a dialog, a menu, the drawer or a drag hides them all, and toasts get room below the page */
function webSync(){if(!webW())return;cancelAnimationFrame(WEB.raf);WEB.raf=requestAnimationFrame(()=>{
  const b=document.body.classList,cover=$('#modal.on')||(typeof CTX!=='undefined'&&CTX)||(typeof PK!=='undefined'&&PK)||b.contains('nav')||b.contains('dragging')||$('.pane .menu');
  const L=[],els=[];
  if(!cover)for(const s of shown()){if(s.tab!=='web'||!s.web||s.werr)continue;const e=pq(s,'.wv');if(!e)continue;els.push(e);const r=e.getBoundingClientRect();if(r.width<8||r.height<8)continue;
    let h=r.height-2;const t=$('#toasts');if(t&&t.children.length){const top=innerHeight-20-t.offsetHeight,tr=t.getBoundingClientRect();if(tr.right>r.left&&tr.left<r.right&&top<r.bottom)h=Math.max(0,top-8-r.top-1)}
    if(h>=40)L.push({id:s.id,x:r.left+1,y:r.top+1,w:r.width-2,h,r:11})}
  if(!WEB.ro)WEB.ro=new ResizeObserver(()=>webSync());if(els.length!==WEB.els.length||els.some((e,i)=>e!==WEB.els[i])){WEB.ro.disconnect();els.forEach(e=>WEB.ro.observe(e));WEB.els=els}
  const k=JSON.stringify(L);if(k===WEB.last)return;WEB.last=k;webW().place(L)})}
// the sessions whose transcripts the main process follows for pages
function pgWatch(){const W=webW();if(!W)return;
  const L=[...S,MAIN].filter(s=>s.real&&(s.ag==='claude'||s.ag==='codex')&&s.cwdAbs&&(s.main?!!s.sid:s.st!=='done')).map(s=>({id:s.id,agent:s.ag,cwd:s.cwdAbs,since:(s.created||0)-5000,sid:s.sid||null}));
  const k=JSON.stringify(L);if(k===WEB.wk)return;WEB.wk=k;W.watch(L)}

/* the chat's row for a page: its title, what it is, and View. Only its latest row shows */
function webRow(m){const host=m.k==='local'?'':webHost(m.u),far=PHONE&&!webRemote(m),btn=far?'<span class="wk">On the computer</span>':`<button class="btn sm" data-a="wview" data-v="${esc(m.u)}" data-t="${esc(m.t)}" data-k="${esc(m.k)}">View</button>`;
  return `<div class="wrow">${ic('globe')}<p><b>${esc(m.t||host)}</b>${far?'':`<span class="wk">${esc(WEBK[m.k]||'Page')}</span>`}</p>${btn}</div>`}

/* Settings */
const webSets=()=>PHONE?'':`<h3 class="sg">Browser</h3><div class="sets"><div class="set"><div><b>When an agent opens a page</b><small>A View button shows where it happens in the chat. Switching waits until you’re watching that session and not typing.</small></div><div class="seg" data-k="webswitch" role="radiogroup" aria-label="When an agent opens a page">${[['view','Show a View button'],['switch','Switch to it automatically']].map(([k,l])=>`<label><input type="radio" name="webswitch" value="${k}"${(PREF.webSwitch||'view')===k?' checked':''}><span>${l}</span></label>`).join('')}</div></div></div>`;

/* events */
// app.js's click handler sends wview, wnav, wext and wopen here; s is the session the button belongs to
function webAct(a,b,s){if(!s)return;
  if(a==='wview'){const m=[...(s.msgs||[])].reverse().find(x=>x.r==='w'&&x.u===b.dataset.v);webGo(s,m||{u:b.dataset.v,t:b.dataset.t,k:b.dataset.k});return}
  if(a==='wopen'){const p=s.web||s.wnext;if(p&&webRemote(p))APP?.shell?.open(p.u);return}
  const W=webW();if(!W){if(a==='wext'&&s.web&&webRemote(s.web))window.open(s.web.u,'_blank','noopener');return}
  if(a==='wnav'){if(s.werr&&b.dataset.v==='reload'){const u=s.werr.url;s.werr=null;if(u&&s.web)s.web={...s.web,u};webPaint(s);webShow(s,1)}else W.nav(s.id,b.dataset.v)}
  else if(a==='wext')W.external(s.id,b.dataset.v).then(r=>{if(r&&r.error)toast(r.error)})}
// what you type in the address bar: a web address, a local server, or a file's path
function webAddr(v){v=String(v||'').trim();if(!v||/\s/.test(v))return null;
  if(/^(localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0)(:\d+)?([/?#]|$)/i.test(v))return 'http://'+v;
  if(/^[a-z][\w+.-]*:\/\//i.test(v)||/^(about|mailto):/i.test(v))return v;
  if(v.startsWith('/')||v.startsWith('~/')){const f=v.startsWith('~/')&&APP?APP.home+v.slice(1):v;return 'file://'+encodeURI(f)}
  return /^[\w-]+(\.[\w-]+)+(:\d+)?([/?#]|$)/.test(v)?'https://'+v:null}
function webBoot(){
  document.addEventListener('submit',e=>{const f=e.target;if(!f.classList?.contains('wbar'))return;e.preventDefault();const s=SS[f.dataset.s],i=f.querySelector('.wu');if(!s||!i)return;
    const u=webAddr(i.value);if(!u){toast('Type a web address, like example.com or localhost:3000.');return}
    if(!webW()){toast('In the SI app, pages open here.');return}i.blur();webGo(s,{u,t:'',k:'nav'})});
  document.addEventListener('keydown',e=>{const t=e.target;if(t.classList?.contains('wu')&&e.key==='Escape'){e.stopPropagation();const s=SS[t.closest('.wbar')?.dataset.s];t.value=s&&s.web?webShown(s.web.u):'';t.blur()}},true);
  document.addEventListener('focusin',e=>{if(e.target.classList?.contains('wu'))e.target.select()});
  // the reply boxes: switching to a page waits for a few seconds of quiet there
  document.addEventListener('input',e=>{const t=e.target;if(t.id==='mq'||t.classList?.contains('ci'))WEB.typed=Date.now()},true);
  if(APP&&APP.web){APP.web.onFound((id,p)=>{const s=SS[id];if(!s)return;webSaw(s,p,'tx');if(onScreen(s)&&s.tab==='chat')pollTranscript(s)});
    if(webW())APP.web.onState((id,w)=>webState(SS[id],w))}
  if(PREF.mainWeb)MAIN.web=webPage(PREF.mainWeb);
  if(!webW())return;
  const mo=new MutationObserver(()=>webSync());
  // a context menu and the project picker are added to the body
  mo.observe(document.body,{attributes:true,attributeFilter:['class'],childList:true});mo.observe($('#modal'),{attributes:true,attributeFilter:['class']});mo.observe($('#toasts'),{childList:true});
  // a session's menu comes and goes with clicks and keys
  for(const ev of ['pointerdown','click','keydown'])document.addEventListener(ev,()=>setTimeout(webSync,0),true);
  addEventListener('resize',webSync);pgWatch()}
