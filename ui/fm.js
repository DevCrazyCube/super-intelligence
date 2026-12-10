/* SI file manager. One model for three sources: the snapshot in the browser preview,
   a folder opened from this computer, and the real disk through the SI app bridge. */
const fm={io:false,cur:null,back:[],fwd:[],sel:new Set(),anchor:null,view:'icons',z:64,hidden:false,q:'',sort:'name',asc:true,info:true,clip:null,ren:null,pedit:false,list:[],places:false,fq:false,locals:[],ta:'',tat:0,pins:null};
let ROOT=null,TRASH=null;
const kids=n=>n.c||n.extra||[];
const hiddenName=n=>n.n.startsWith('.');
function fromSnap(a,p){
  if(Array.isArray(a[2])){const n={n:a[0],d:1,m:a[1],p,meta:a[4]||null};
    if(!a[2].length&&a[3]>0){n.c=null;n.cnt=a[3]}else{n.c=[];n.trunc=a[3]||0;for(const x of a[2])n.c.push(fromSnap(x,n))}
    return n}
  return {n:a[0],d:0,s:a[1],m:a[2],p}}
function buildVFS(snap){
  ROOT={n:'Home',d:1,root:1,c:[],p:null,m:Date.now()/1e3};
  if(APP){ROOT.abs=APP.home;ROOT.c=undefined}else for(const a of snap||[])ROOT.c.push(fromSnap(a,ROOT));
  TRASH={n:'Trash',d:1,c:[],trash:1,root:1,p:null};
  fm.cur=ROOT}
const cnt=n=>n.c?n.c.length+(n.trunc||0):(n.cnt||0)+(n.extra?n.extra.length:0);
function chain(n){const a=[];for(let x=n;x;x=x.p)a.unshift(x);return a}
function pathOf(n){if(n.trash)return 'Trash';if(APP&&n.abs)return n.abs===APP.home?'~':n.abs.startsWith(APP.home+'/')?'~'+n.abs.slice(APP.home.length):n.abs;
  const c=chain(n);if(c[0].local)return c.map(x=>x.n).join('/');return ['~',...c.slice(1).map(x=>x.n)].join('/')}
const isAnc=(a,b)=>{for(let x=b;x;x=x.p)if(x===a)return true;return false};
const topOf=n=>{const c=chain(n);return c[0]===ROOT&&c[1]?c[1]:null};

/* loading: only the app has to fetch */
async function ensure(n,force){if(!APP||!n.d||n.trash&&!force&&n.c)return;
  if(n.trash){const r=await APP.trashList();n.c=(r.items||[]).map(x=>({n:x.name,d:x.dir?1:0,s:x.size,m:x.mtime,cnt:x.count,abs:x.path,orig:x.orig,tid:x.id,p:TRASH}));return}
  if(n.c!==undefined&&!force)return;
  n.loading=1;const r=await APP.list(n.abs);n.loading=0;
  if(r.error){n.err=r.error;n.c=[];return}
  n.err=null;const old=new Map((n.c||[]).map(x=>[x.n,x]));
  n.c=r.entries.map(e=>{const o=old.get(e.name);const x=o&&o.d===(e.dir?1:0)?o:{n:e.name,d:e.dir?1:0,p:n};Object.assign(x,{s:e.size,m:e.mtime,cnt:e.count,abs:n.abs+'/'+e.name,git:e.git});if(x.d&&o!==x)x.c=undefined;return x})}
async function resolvePath(t){t=t.trim().replace(/\/+$/,'');if(t==='~'||t==='')return ROOT;
  if(/^trash$/i.test(t))return TRASH;
  let segs,n;
  if(APP&&t.startsWith('/')){if(t===APP.home)return ROOT;if(!t.startsWith(APP.home+'/'))return null;segs=t.slice(APP.home.length+1).split('/');n=ROOT}
  else if(t.startsWith('~/')){segs=t.slice(2).split('/');n=ROOT}
  else{const l=fm.locals.find(x=>t===x.n||t.startsWith(x.n+'/'));if(l){segs=t.slice(l.n.length+1).split('/').filter(Boolean);n=l}else{segs=t.split('/');n=fm.cur}}
  for(const s of segs){if(!s||s==='.')continue;if(s==='..'){n=n.p||n;continue}await ensure(n);const k=kids(n).find(x=>x.n===s&&x.d);if(!k)return null;n=k}
  return n}

/* listing */
function sorted(n){
  let a=kids(n).filter(x=>fm.hidden||!hiddenName(x)||n.trash);
  if(fm.q){const q=fm.q.toLowerCase();a=a.filter(x=>x.n.toLowerCase().includes(q))}
  const by={name:(x,y)=>x.n.localeCompare(y.n,undefined,{numeric:true,sensitivity:'base'}),size:(x,y)=>(x.d?cnt(x):x.s||0)-(y.d?cnt(y):y.s||0),mtime:(x,y)=>(x.m||0)-(y.m||0)}[fm.sort];
  return a.sort((x,y)=>(y.d-x.d)||(fm.asc?1:-1)*(by(x,y)||x.n.localeCompare(y.n)))}
const KiB=b=>b==null?'':b<1024?`${b} B`:b<1048576?`${(b/1024).toFixed(b<10240?1:0)} KiB`:b<1073741824?`${(b/1048576).toFixed(1)} MiB`:`${(b/1073741824).toFixed(1)} GiB`;
const MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
function when(sec){if(!sec)return '';const d=new Date(sec*1e3),now=new Date(),t=d.toTimeString().slice(0,5);
  const day=x=>new Date(x.getFullYear(),x.getMonth(),x.getDate()).getTime(),dd=Math.round((day(now)-day(d))/864e5);
  if(dd===0)return `Today at ${t}`;if(dd===1)return `Yesterday at ${t}`;return `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}`}
const items=n=>n.d?`${cnt(n)} item${cnt(n)===1?'':'s'}`:KiB(n.s);
function icoFor(n){if(n.trash)return trashIco(kids(n).length);if(n===ROOT)return folderIco('home');if(!n.d)return fileIco(n.n);
  if(n.n==='.agents'&&n.p===ROOT)return folderIco('hub');
  if(n.meta?.branch||n.git)return folderIco('git');return folderIco()}

/* rendering */
const narrow=()=>($('#fm')?.clientWidth||innerWidth)<=980;
function toggleInfo(){if(narrow())fm.io=!fm.io;else fm.info=!fm.info;fmPaint()}
function placesH(){const c=fm.cur,top=c&&chain(c)[0],on=n=>c===n?' on':'';const hub=kids(ROOT).find(x=>x.n==='.agents');
  const pin=(fm.pins||[]).map(n=>kids(ROOT).find(x=>x.n===n)).filter(Boolean);
  return `<h3>Places</h3><button class="pi${on(ROOT)}" data-a="fplace" data-v="home" data-drop="p:home">${folderIco('home')}<span>Home</span></button>${hub||APP?`<button class="pi${c&&c.n==='.agents'&&c.p===ROOT?' on':''}" data-a="fplace" data-v="hub" data-drop="p:hub">${folderIco('hub')}<span>Agents</span></button>`:''}<button class="pi${on(TRASH)}" data-a="fplace" data-v="trash" data-drop="p:trash">${trashIco(kids(TRASH).length)}<span>Trash</span></button>
  ${pin.length?`<h3>Pinned</h3>${pin.map(n=>`<button class="pi${on(n)}" data-a="fplace" data-v="pin:${esc(n.n)}" data-drop="p:pin:${esc(n.n)}">${icoFor(n)}<span>${esc(n.n)}</span></button>`).join('')}`:''}
  ${fm.locals.length?`<h3>From this computer</h3>${fm.locals.map((n,i)=>`<button class="pi${top===n?' on':''}" data-a="fplace" data-v="local:${i}" data-drop="p:local:${i}">${folderIco()}<span>${esc(n.n)}</span></button>`).join('')}`:''}
  ${APP?'':`<div class="pfoot"><button class="btn" data-a="fopendir">${ic('upload')}Open a folder</button>Moves and renames stay in this preview. The SI app changes real files.</div>`}`}
function crumbsH(){if(fm.pedit)return `<input id="fpath" value="${esc(pathOf(fm.cur))}" aria-label="Folder path" spellcheck="false" autocomplete="off">`;
  const c=chain(fm.cur);return c.map((n,i)=>`<span class="cs">${i?ic('chev','sep'):''}<button data-a="fcrumb" data-v="${i}" data-drop="c:${i}">${i===0&&n===ROOT?'Home':esc(n.n)}</button></span>`).join('')+'<span class="fill" data-a="fpedit" title="Type a path (Ctrl L)"></span>'}
function viewH(){const n=fm.cur;fm.list=sorted(n);const L=fm.list,cl=x=>`${fm.sel.has(x)?' sel':''}${hiddenName(x)&&!n.trash?' hid':''}${fm.clip&&fm.clip.op==='cut'&&fm.clip.nodes.includes(x)?' cut':''}`;
  const nm=(x,cls='nm')=>fm.ren===x?`<input class="ren" id="fren" value="${esc(x.n)}" aria-label="New name" spellcheck="false">`:`<span class="${cls}">${esc(x.n)}</span>`;
  if(n.loading)return '<div class="empty"><p>Loading…</p></div>';
  if(n.err)return `<div class="empty"><b>Can't open this folder</b><p>${esc(n.err)}</p></div>`;
  if(!L.length){let t='This folder is empty',p='Drag files here, or right-click to create a folder.';
    if(fm.q){t='Nothing matches';p=`No items here contain “${esc(fm.q)}”.`}
    else if(n.trash){t='Trash is empty';p='Items you move to the trash wait here until you empty it.'}
    else if(!n.c&&n.cnt){t=`${n.cnt} items aren't in this preview`;p='The browser preview only includes your projects, a few levels deep. The SI app shows every folder.'}
    else if(kids(n).length&&!fm.hidden){t='Only hidden items';p='Press Ctrl H to show them.'}
    return `<div class="empty"><b>${t}</b><p>${p}</p></div>`}
  const more=n.trunc?`<div class="more">And ${n.trunc} more item${n.trunc>1?'s':''} the preview didn't load.</div>`:!n.c&&n.cnt?`<div class="more">And ${n.cnt} items the preview didn't load.</div>`:'';
  if(fm.view==='details'){const hd=(k,l)=>`<button data-a="fsort" data-v="${k}">${l}${fm.sort===k?ic(fm.asc?'sortu':'sortd'):''}</button>`;
    return `<div class="det" role="listbox" aria-multiselectable="true" aria-label="${esc(n.n)}"><div class="dh2">${hd('name','Name')}${hd('size','Size')}${hd('mtime','Modified')}</div>${L.map((x,i)=>`<div class="dr${cl(x)}" data-k="${i}" role="option" aria-selected="${fm.sel.has(x)}"${x.d?` data-drop="k:${i}"`:''}><span class="dn">${icoFor(x)}${nm(x,'')}</span><span class="ds">${items(x)}</span><span class="dm">${when(x.m)}</span></div>`).join('')}${more}</div>`}
  return `<div class="grid" role="listbox" aria-multiselectable="true" aria-label="${esc(n.n)}" style="--z:${fm.z}px">${L.map((x,i)=>`<div class="it${cl(x)}" data-k="${i}" role="option" aria-selected="${fm.sel.has(x)}" title="${esc(x.n)}"${x.d?` data-drop="k:${i}"`:''}>${icoFor(x)}${nm(x)}</div>`).join('')}${more}</div>`}
function selTotal(a){return a.reduce((t,x)=>t+(x.d?0:x.s||0),0)}
function statusH(){const L=fm.list,s=[...fm.sel];let t;
  if(s.length)t=s.length===1?`“${s[0].n}” selected${s[0].d?`, ${items(s[0])}`:`, ${KiB(s[0].s)}`}`:`${s.length} items selected${selTotal(s)?`, ${KiB(selTotal(s))}`:''}`;
  else{const d=L.filter(x=>x.d).length,f=L.length-d;t=[d?`${d} folder${d>1?'s':''}`:'',f?`${f} file${f>1?'s':''}`:''].filter(Boolean).join(', ')||'No items';if(f)t+=` (${KiB(selTotal(L))})`}
  return `<span>${esc(t)}</span>${fm.view==='icons'?`<input type="range" id="fzoom" min="40" max="112" step="8" value="${fm.z}" aria-label="Icon size">`:''}`}
function projOf(n){const t=topOf(n);return t?PJ[pid(t.n)]:null}
function infoH(){const s=[...fm.sel],n=s.length===1?s[0]:s.length?null:fm.cur;
  if(!n){return `<div class="big">${fileIco('x')}</div><h2>${s.length} items</h2><p class="kind">${KiB(selTotal(s))||'Folders only'}</p><div class="acts">${fm.cur.trash?'<button class="btn" data-a="frestore">'+ic('undo')+'Restore</button>':`<button class="btn" data-a="fcopypath">${ic('link')}Copy paths</button><button class="btn dan" data-a="ftrash">${ic('trash')}Move to trash</button>`}</div>`}
  const p=n.trash||n===ROOT?null:projOf(n),isTop=p&&topOf(n)===n,ses=p?S.filter(x=>x.p===p.id):[];
  let big=icoFor(n);if(n.img)big=`<img src="${n.img}" alt="">`;
  const kind=n===ROOT?'Your home folder':n.trash?'Items waiting to be deleted':n.d?`Folder, ${items(n)}`:`${kindOf(n.n)}, ${KiB(n.s)}`;
  const rows=[['Modified',when(n.m)],...(n.orig?[['From',n.origPath||n.orig]]:[]),['Path',`<span class="mono">${esc(pathOf(n))}</span>`]].filter(r=>r[1]);
  let proj='';
  if(p){const m=p;proj=`<h3>${isTop?'Project':`In ${esc(p.n)}`}</h3><dl>${[['Branch',m.br?`<span class="mono">${esc(m.br)}</span>`:'Not a git repository'],...(m.br?[['Uncommitted',m.dirty?`${m.dirty} file${m.dirty>1?'s':''}`:'None']]:[]),...(m.commit?[['Last commit',ago(Math.round((Date.now()/1e3-m.commit)/60))]]:[]),['Instructions',m.amd?(m.amd===true?'AGENTS.md':m.amd):'None yet'],...(m.stack?[['Stack',esc(m.stack)]]:[])].map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
    ${ses.length?`<h3>Sessions</h3>${ses.map(x=>`<a class="slink" href="#session-${x.id}">${logo(x.ag)}<span class="t">${esc(x.t)}</span>${stDot(x)}</a>`).join('')}`:''}`}
  const acts=n.trash?'':n.d?`<button class="btn pri" data-a="fstart">${logo(st.lag||'claude')}Start session here</button><button class="btn" data-a="fshell">${ic('term')}Open terminal here</button>`:`<button class="btn" data-a="faskfile">${logo(st.lag||'claude')}Ask about this file</button>`;
  const prev=n.txt!=null?`<pre class="prev">${esc(n.txt.slice(0,6000))}</pre>`:'';
  return `<div class="big">${big}</div><h2>${n===ROOT?'Home':esc(n.n)}</h2><p class="kind">${esc(kind)}</p><dl>${rows.map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>${proj}${prev}${acts?`<div class="acts">${acts}</div>`:''}${n.sample?'<p class="hint" style="margin-top:12px">A sample of the hub file SI writes. It isn\'t on your disk yet.</p>':''}`}
function fmH(){return `<div class="fm${fm.places?' pl':''}${fm.fq?' fq':''}${fm.io?' io':''}" id="fm">
<div class="fmbar"><button class="ib fmonly" data-a="fplaces" aria-label="Places" aria-pressed="${fm.places}">${ic('places')}</button><button class="ib" data-a="fback" aria-label="Back (Alt Left)" ${fm.back.length?'':'disabled'}>${ic('back')}</button><button class="ib" data-a="ffwd" aria-label="Forward (Alt Right)" ${fm.fwd.length?'':'disabled'}>${ic('fwd')}</button><button class="ib" data-a="fup" aria-label="Up to the parent folder (Alt Up)" ${fm.cur.p?'':'disabled'}>${ic('up')}</button>
<div class="crumbs" id="crumbs" aria-label="Location">${crumbsH()}</div>
<button class="ib fmonly" data-a="ffq" aria-label="Filter">${ic('filter')}</button><input class="fmfilter" id="fq" type="search" placeholder="Filter" aria-label="Filter this folder" value="${esc(fm.q)}">
<div class="seg ico" role="group" aria-label="View"><button class="${fm.view==='icons'?'on':''}" data-a="fview" data-v="icons" aria-label="Icons" aria-pressed="${fm.view==='icons'}">${ic('grid')}</button><button class="${fm.view==='details'?'on':''}" data-a="fview" data-v="details" aria-label="Details" aria-pressed="${fm.view==='details'}">${ic('list')}</button></div>
<button class="ib" data-a="finfo" aria-label="Information panel (F11)" aria-pressed="${narrow()?fm.io:fm.info}">${ic('info')}</button><button class="ib" data-a="fmore" aria-label="More" aria-haspopup="menu">${ic('dots')}</button></div>
<div class="fmb${fm.info?'':' noinfo'}"><nav class="places" id="fplaces" aria-label="Places">${placesH()}</nav><div class="fmv" id="fmv" tabindex="0">${viewH()}</div><aside class="fmi" id="fmi" aria-label="Information">${infoH()}</aside></div>
<div class="fmst" id="fmst">${statusH()}</div>${fm.pick?pickBarH():''}<input type="file" id="fmdir" hidden webkitdirectory multiple></div>`}
function pickBarH(){const s=SS[fm.pick.sid],n=fm.sel.size;return `<div class="fmpk" id="fmpk">${ic('clip')}<span>Pick files or folders for <b>${esc(s?s.t:'the session')}</b>. Double-click a file to attach it.</span><button class="btn gh" data-a="pkno">Cancel</button><button class="btn pri" data-a="pkok"${n?'':' disabled'}>${n?`Attach ${n}`:'Attach'}</button></div>`}
function fmPaint(part){if(!$('#fm'))return;
  if(!part||part==='view'){const v=$('#fmv'),top=v.scrollTop;v.innerHTML=viewH();v.scrollTop=top;if(fm.ren){const r=$('#fren');if(r){r.focus();const i=r.value.lastIndexOf('.');r.setSelectionRange(0,fm.ren.d||i<1?r.value.length:i)}}}
  if(!part||part==='view'||part==='sel'){if(part==='sel')$('#fmv').querySelectorAll('[data-k]').forEach(e=>{const x=fm.list[+e.dataset.k],on=fm.sel.has(x);e.classList.toggle('sel',on);e.setAttribute('aria-selected',on)});$('#fmi').innerHTML=infoH();$('#fmst').innerHTML=statusH();if(fm.pick&&$('#fmpk'))$('#fmpk').outerHTML=pickBarH();loadPreview()}
  if(!part){$('#crumbs').innerHTML=crumbsH();$('#fplaces').innerHTML=placesH();
    const b=$('.fmbar');b.querySelector('[data-a=fback]').disabled=!fm.back.length;b.querySelector('[data-a=ffwd]').disabled=!fm.fwd.length;b.querySelector('[data-a=fup]').disabled=!fm.cur.p;
    b.querySelectorAll('[data-a=fview]').forEach(x=>{const on=x.dataset.v===fm.view;x.classList.toggle('on',on);x.setAttribute('aria-pressed',on)});b.querySelector('[data-a=finfo]').setAttribute('aria-pressed',narrow()?fm.io:fm.info);$('.fmb').classList.toggle('noinfo',!fm.info);$('#fm').classList.toggle('pl',fm.places);$('#fm').classList.toggle('io',fm.io);$('#fm').classList.toggle('fq',fm.fq);
    if(fm.pedit){const p=$('#fpath');p.focus();p.select()}M.segs($('.fmbar'))}
  if(R().v==='files'||R().v==='project')$('#ttl').textContent=fm.cur===ROOT?'Home':fm.cur.n}
async function loadPreview(){const s=[...fm.sel],n=s.length===1?s[0]:null;if(!n||n.d||n.txt!=null||n.img||n.pv)return;n.pv=1;
  const e=extOf(n.n),textish=!IMG.has(e)&&!VID.has(e)&&!ARC.has(e)&&!['pdf','jar','parquet','xlsx','ico'].includes(e)&&(n.s||0)<1048576;
  try{if(n.file){if(IMG.has(e))n.img=URL.createObjectURL(n.file);else if(textish)n.txt=(await n.file.slice(0,65536).text())}
    else if(APP&&n.abs){if(IMG.has(e))n.img='file://'+encodeURI(n.abs);else if(textish){const r=await APP.readText(n.abs,65536);if(r.text!=null)n.txt=r.text}}}catch{}
  if(fm.sel.has(n)&&fm.sel.size===1&&$('#fmi'))$('#fmi').innerHTML=infoH()}

/* navigation */
async function fmGo(n,mode){if(!n||!n.d)return;
  if(mode!=='hist'&&fm.cur&&n!==fm.cur){fm.back.push(fm.cur);fm.fwd=[]}
  const prev=fm.cur;fm.cur=n;fm.sel.clear();fm.anchor=null;fm.q='';fm.ren=null;fm.pedit=false;fm.places=false;fm.io=false;
  const pick=()=>{if(prev&&isAnc(n,prev)){const c=kids(n).find(x=>isAnc(x,prev));if(c){fm.sel.add(c);fm.anchor=c}}};
  const show=()=>{if($('#fq'))$('#fq').value='';fmPaint();const v=$('#fmv');if(v){v.scrollTop=0;M.items(v.querySelectorAll('.it,.dr'))}};
  if(APP&&(n.c===undefined||n.trash||mode!=='keep')){
    // a folder seen before shows at once from what SI knows, then is read again; it's only redrawn if something changed
    const cached=n.c!==undefined&&!n.trash,sig=cached?lsig(n):'';n.loading=cached?0:1;
    if(cached){pick();show()}else if(R().v==='files'||R().v==='project')fmPaint();
    await ensure(n,true);if(fm.cur!==n)return;
    if(cached){if(lsig(n)!==sig){const k=new Set(kids(n));fm.sel=new Set([...fm.sel].filter(x=>k.has(x)));fmPaint('view')}return}}
  pick();show()}
const lsig=n=>kids(n).map(x=>`${x.n}/${x.d}/${x.m}/${x.s}/${x.cnt}/${x.git}`).join('\n');
async function fmBack(){const n=fm.back.pop();if(!n)return;fm.fwd.push(fm.cur);await fmGo(n,'hist')}
async function fmFwd(){const n=fm.fwd.pop();if(!n)return;fm.back.push(fm.cur);await fmGo(n,'hist')}
const fmUp=()=>fm.cur.p&&fmGo(fm.cur.p);
async function fmOpenItem(x){if(!x)return;if(x.d)return fmGo(x);if(fm.pick)return finishPick([x]);
  if(APP&&x.abs){const r=await APP.openPath(x.abs);if(r&&r.error)toast(r.error);return}
  await loadPreview();
  if(x.txt!=null||x.img)openModal(`<div class="dlg wide" role="dialog" aria-label="${esc(x.n)}"><h2 class="mono" style="font-size:16px">${esc(x.n)}</h2>${x.img?`<img src="${x.img}" alt="" style="max-width:100%;border-radius:8px">`:`<pre class="prev">${esc(x.txt)}</pre>`}<div class="dact"><button class="btn pri" data-a="close">Close</button></div></div>`);
  else toast('This preview has file names and sizes, not their contents. Open a folder from your computer to read files.')}

/* operations */
const fmUndo=[];
function uniq(dir,name){const has=t=>kids(dir).some(x=>x.n===t);if(!has(name))return name;const m=/^(.+?)(\.[^.]*)?$/.exec(name),stem=m[1],ext=m[2]||'';for(let i=2;;i++){const t=`${stem} (${i})${ext}`;if(!has(t))return t}}
function vAdd(dir,n){n.p=dir;if(dir.c)dir.c.push(n);else{(dir.extra||(dir.extra=[])).push(n)}dir.m=Date.now()/1e3}
function vDel(n){const p=n.p;if(!p)return;for(const k of ['c','extra'])if(p[k]){const i=p[k].indexOf(n);if(i>=0)p[k].splice(i,1)}}
function vClone(n,p){const c={...n,p,sel:0};if(n.c)c.c=n.c.map(x=>vClone(x,c));if(n.extra)c.extra=n.extra.map(x=>vClone(x,c));return c}
const ok=(n,dest,copy)=>dest&&dest.d&&n!==dest&&!isAnc(n,dest)&&(copy||n.p!==dest);
const what=a=>a.length>1?`${a.length} items`:`“${a[0].n}”`;
function elOf(n){const i=fm.list?fm.list.indexOf(n):-1;return i<0?null:document.querySelector(`#fmv [data-k="${i}"] .fi`)}
async function opMove(nodes,dest,copy){
  if(dest.trash)return opTrash(nodes);
  nodes=nodes.filter(n=>ok(n,dest,copy)&&!n.p?.trash);if(!nodes.length)return false;
  const label=`${copy?'Copied':'Moved'} ${what(nodes)} to ${dest===ROOT?'Home':dest.n}`;
  if(APP){const r=await APP.move(nodes.map(n=>n.abs),dest.abs,!!copy);if(r.error){toast(r.error);await refresh();return false}
    await refresh();M.bump(elOf(dest));toast(label,{undo:copy?async()=>{await APP.trash(r.done.map(x=>x.to));await refresh()}:async()=>{for(const x of r.done)await APP.move([x.to],x.from.slice(0,x.from.lastIndexOf('/')),false);await refresh()}});return true}
  const rec=nodes.map(n=>({n,from:n.p,name:n.n})),out=[];
  for(const n of nodes){if(copy){const c=vClone(n,dest);c.n=uniq(dest,n.n);vAdd(dest,c);out.push(c)}else{vDel(n);n.n=uniq(dest,n.n);vAdd(dest,n);out.push(n)}}
  fm.sel=new Set(dest===fm.cur?out:[]);fmPaint();M.bump(elOf(dest));
  toast(label,{undo:()=>{if(copy)out.forEach(vDel);else rec.forEach(r=>{vDel(r.n);r.n.n=uniq(r.from,r.name);vAdd(r.from,r.n)});fm.sel.clear();fmPaint()}});return true}
async function opTrash(nodes){nodes=nodes.filter(n=>!n.trash&&n!==ROOT&&!n.p?.trash);if(!nodes.length)return;
  const label=`Moved ${what(nodes)} to the trash`;
  if(APP){const r=await APP.trash(nodes.map(n=>n.abs));if(r.error)toast(r.error);else toast(label);TRASH.c=undefined;await refresh();return}
  const rec=nodes.map(n=>({n,from:n.p}));for(const n of nodes){vDel(n);n.orig=n.p;n.origPath=pathOf(n.p);n.tm=Date.now()/1e3;n.p=TRASH;TRASH.c.unshift(n)}
  fm.sel.clear();fmPaint();toast(label,{undo:()=>{rec.forEach(r=>{vDel(r.n);delete r.n.orig;delete r.n.origPath;vAdd(r.from,r.n)});fmPaint()}})}
async function opRestore(nodes){if(!nodes.length)return;
  if(APP){const r=await APP.trashRestore(nodes.map(n=>n.tid));if(r.error)toast(r.error);else toast(`Restored ${what(nodes)}`);await refresh();return}
  for(const n of nodes){vDel(n);const to=n.orig||ROOT;n.n=uniq(to,n.n);delete n.orig;delete n.origPath;vAdd(to,n)}fm.sel.clear();fmPaint();toast(`Restored ${what(nodes)}`)}
function opEmpty(){const n=kids(TRASH).length;if(!n)return toast('Trash is already empty');
  ask('Empty the trash?',`${n} item${n>1?'s are':' is'} deleted for good. This can't be undone.`,'Empty trash',async()=>{if(APP){const r=await APP.trashEmpty();if(r.error)return toast(r.error)}TRASH.c=[];fm.sel.clear();fmPaint();toast('Emptied the trash')})}
async function opRename(n,t){t=t.trim();fm.ren=null;
  if(!t||t===n.n){fmPaint('view');return}
  if(/[/\0]/.test(t)||t==='.'||t==='..'){toast('Names can’t contain a slash.');fmPaint('view');return}
  if(kids(n.p).some(x=>x!==n&&x.n===t)){toast(`There’s already an item named “${t}” here.`);fmPaint('view');return}
  const old=n.n;
  if(APP){const r=await APP.rename(n.abs,t);if(r.error){toast(r.error);fmPaint('view');return}await refresh();const nn=kids(fm.cur).find(x=>x.n===t);fm.sel=new Set(nn?[nn]:[]);fmPaint('sel');toast(`Renamed to “${t}”`,{undo:async()=>{await APP.rename(r.path,old);await refresh()}});return}
  n.n=t;n.m=Date.now()/1e3;fm.sel=new Set([n]);fmPaint();toast(`Renamed to “${t}”`,{undo:()=>{n.n=old;fmPaint()}})}
async function opNew(dir){const d=fm.cur;if(d.trash||(!d.c&&!APP&&d.cnt))return toast('Open a folder from your projects to create items here.');
  const name=uniq(d,dir?'New folder':'New text file.txt');
  if(APP){const r=await APP.create(d.abs+'/'+name,!!dir);if(r.error)return toast(r.error);await refresh();const n=kids(d).find(x=>x.n===name);if(n){fm.sel=new Set([n]);fm.ren=n;fmPaint('view');fmPaint('sel')}return}
  const n=dir?{n:name,d:1,c:[],m:Date.now()/1e3}:{n:name,d:0,s:0,m:Date.now()/1e3,txt:''};vAdd(d,n);fm.sel=new Set([n]);fm.ren=n;fmPaint()}
async function refresh(){if(APP){await ensure(fm.cur,true);const keep=new Set([...fm.sel].map(x=>x.n));fm.sel=new Set(kids(fm.cur).filter(x=>keep.has(x.n)))}fmPaint()}
function fmCopyPaths(nodes){const t=nodes.map(n=>pathOf(n).replace(/^~/,APP?APP.home:'~')).join('\n');navigator.clipboard.writeText(t).then(()=>toast(nodes.length>1?'Paths copied':'Path copied'),()=>toast('Copying was blocked. The path is in the information panel.'))}
function fmPaste(dest=fm.cur){const c=fm.clip;if(!c||!c.nodes.length)return;const cut=c.op==='cut';opMove(c.nodes,dest,!cut).then(r=>{if(r&&cut)fm.clip=null})}
function fmSession(kind,n){n=n||([...fm.sel].length===1?[...fm.sel][0]:fm.cur);if(!n)return;
  const dir=n.d?n:n.p,p=ensureProject(dir),cwd=pathOf(dir);
  if(kind==='shell')return startSession({ag:'shell',pid:p.id,cwd,q:'',wt:false});
  newSess(p.id,st.lag||'claude',n.d?'':`Look at \`${pathOf(n).replace(pathOf(topOf(n)||ROOT)+'/','')}\` and `,cwd)}

/* pointer: select, rubber band, drag to move */
let PD=null,DR=null,BAND=null;
const elK=e=>e.closest('[data-k]');
const nodeAtEl=el=>{const k=el.dataset.k;return k!=null?fm.list[+k]:null};
function dropTarget(el){const t=el&&el.closest('[data-drop]');if(!t)return null;const v=t.dataset.drop;let n=null;
  if(v.startsWith('k:'))n=fm.list[+v.slice(2)];else if(v.startsWith('c:'))n=chain(fm.cur)[+v.slice(2)];
  else if(v==='p:home')n=ROOT;else if(v==='p:trash')n=TRASH;else if(v==='p:hub')n=kids(ROOT).find(x=>x.n==='.agents');
  else if(v.startsWith('p:pin:'))n=kids(ROOT).find(x=>x.n===v.slice(6));else if(v.startsWith('p:local:'))n=fm.locals[+v.slice(8)];
  return n?{el:t,n}:null}
function selectOnly(x){fm.sel=new Set(x?[x]:[]);fm.anchor=x}
function selRange(x){const a=fm.list.indexOf(fm.anchor),b=fm.list.indexOf(x);if(a<0)return selectOnly(x);const [i,j]=a<b?[a,b]:[b,a];fm.sel=new Set(fm.list.slice(i,j+1))}
document.addEventListener('pointerdown',e=>{const v=e.target.closest('#fmv');if(!v||e.button!==0||e.target.closest('input'))return;
  hideCtx();const el=elK(e.target);
  if(el){const x=nodeAtEl(el);if(fm.ren&&fm.ren!==x)$('#fren')?.blur();
    if(e.shiftKey)selRange(x);else if(e.ctrlKey||e.metaKey){}else if(!fm.sel.has(x))selectOnly(x);
    if(!(e.ctrlKey||e.metaKey))fm.anchor=e.shiftKey?fm.anchor:x;
    fmPaint('sel');PD={x:e.clientX,y:e.clientY,node:x,ctrl:e.ctrlKey||e.metaKey,id:e.pointerId,touch:e.pointerType==='touch'};}
  else if(e.pointerType!=='touch'){const r=v.getBoundingClientRect();if(e.clientX>r.right-14)return;
    if(!(e.ctrlKey||e.metaKey||e.shiftKey)){fm.sel.clear();fmPaint('sel')}
    BAND={x:e.clientX,y:e.clientY,base:new Set(fm.sel),el:null};v.focus({preventScroll:true})}
  v.focus({preventScroll:true})});
function startDrag(){const nodes=[...fm.sel].filter(x=>!x.trash);if(!nodes.length){PD=null;return}
  const g=document.createElement('div');g.className='ghost';g.innerHTML=`${icoFor(nodes[0])}<div><b>${esc(nodes.length>1?`${nodes.length} items`:nodes[0].n)}</b><small id="ghl">Drag onto a folder</small></div>${nodes.length>1?`<span class="cnt uc">${nodes.length}</span>`:''}`;
  document.body.append(g);document.body.classList.add('dragging');DR={nodes,g,over:null,spring:0}}
function dragMove(e){const g=DR.g;g.style.left=e.clientX+'px';g.style.top=e.clientY+'px';
  const t=dropTarget(document.elementFromPoint(e.clientX,e.clientY)),copy=e.ctrlKey||e.metaKey,valid=t&&(t.n.trash?DR.nodes.every(x=>!x.p?.trash):DR.nodes.some(x=>ok(x,t.n,copy)));
  if(DR.over&&DR.over.el!==t?.el){DR.over.el.classList.remove('drop');clearTimeout(DR.spring)}
  if(valid){if(DR.over?.el!==t.el){t.el.classList.add('drop');if(t.el.dataset.drop.startsWith('k:')||t.el.dataset.drop.startsWith('p:'))DR.spring=setTimeout(()=>{if(DR&&DR.over&&DR.over.n===t.n&&!t.n.trash){DR.over.el.classList.remove('drop');DR.over=null;fmGo(t.n)}},900)}DR.over=t}else DR.over=null;
  $('#ghl').textContent=valid?(t.n.trash?'Move to trash':`${copy?'Copy':'Move'} to ${t.n===ROOT?'Home':t.n.n}`):'Drag onto a folder';
  const v=$('#fmv');if(v){const r=v.getBoundingClientRect();if(e.clientY<r.top+28)v.scrollTop-=14;else if(e.clientY>r.bottom-28)v.scrollTop+=14}}
function endDrag(e,cancel){const d=DR;DR=null;d.g.remove();document.body.classList.remove('dragging');clearTimeout(d.spring);if(d.over)d.over.el.classList.remove('drop');
  if(!cancel&&d.over)opMove(d.nodes,d.over.n,e.ctrlKey||e.metaKey)}
document.addEventListener('pointermove',e=>{
  if(PD&&!DR&&!PD.touch&&Math.hypot(e.clientX-PD.x,e.clientY-PD.y)>5){startDrag()}
  if(DR){dragMove(e);return}
  if(BAND){const v=$('#fmv');if(!v){BAND=null;return}const r=v.getBoundingClientRect();
    if(!BAND.el&&Math.hypot(e.clientX-BAND.x,e.clientY-BAND.y)<4)return;
    if(!BAND.el){BAND.el=document.createElement('div');BAND.el.className='band';v.append(BAND.el);BAND.sx=BAND.x-r.left+v.scrollLeft;BAND.sy=BAND.y-r.top+v.scrollTop}
    const cx=e.clientX-r.left+v.scrollLeft,cy=e.clientY-r.top+v.scrollTop,x1=Math.min(cx,BAND.sx),y1=Math.min(cy,BAND.sy),x2=Math.max(cx,BAND.sx),y2=Math.max(cy,BAND.sy);
    Object.assign(BAND.el.style,{left:x1+'px',top:y1+'px',width:x2-x1+'px',height:y2-y1+'px'});
    const s=new Set(BAND.base);v.querySelectorAll('[data-k]').forEach(el=>{const b=el.getBoundingClientRect(),bx1=b.left-r.left+v.scrollLeft,by1=b.top-r.top+v.scrollTop;if(bx1<x2&&bx1+b.width>x1&&by1<y2&&by1+b.height>y1){const n=fm.list[+el.dataset.k];BAND.base.has(n)?s.delete(n):s.add(n)}});
    fm.sel=s;fmPaint('sel');if(e.clientY<r.top+20)v.scrollTop-=12;else if(e.clientY>r.bottom-20)v.scrollTop+=12}});
document.addEventListener('pointerup',e=>{
  if(DR){endDrag(e);PD=null;return}
  if(BAND){BAND.el?.remove();BAND=null;return}
  if(PD){const x=PD.node;if(PD.ctrl){fm.sel.has(x)?fm.sel.delete(x):fm.sel.add(x);fmPaint('sel')}else if(!e.shiftKey&&fm.sel.size>1&&!PD.touch){selectOnly(x);fmPaint('sel')}
    if(PD.touch&&x.d&&!PD.ctrl&&Math.hypot(e.clientX-PD.x,e.clientY-PD.y)<8)fmGo(x);PD=null}});
document.addEventListener('pointercancel',e=>{if(DR)endDrag(e,true);PD=null;if(BAND){BAND.el?.remove();BAND=null}});
document.addEventListener('dblclick',e=>{const el=e.target.closest('#fmv [data-k]');if(!el||e.target.closest('input'))return;const x=nodeAtEl(el);if(fm.cur.trash)return;fmOpenItem(x)});

/* context menu */
let CTX=null;
function hideCtx(back){if(CTX){const f=CTX._off;CTX.remove();CTX=null;if(f)f(back)}}
function ctxItems(){const s=[...fm.sel],one=s.length===1?s[0]:null,tr=fm.cur.trash,canPaste=fm.clip&&fm.clip.nodes.length&&!tr;
  const it=(a,i,l,k,cls='')=>`<button role="menuitem" data-a="${a}"${cls?` class="${cls}"`:''}>${i.startsWith('<')?i:ic(i)}<span>${l}</span>${k?`<kbd>${k}</kbd>`:''}</button>`;
  if(tr)return s.length?it('frestore','undo','Restore')+'<hr>'+it('fempty','trash','Empty trash','', 'mi'):it('fempty','trash','Empty trash','','mi');
  if(!s.length)return it('fnewdir','fnew','New folder','Ctrl Shift N')+it('fnewfile','file','New text file')+(canPaste?it('fpaste','paste','Paste','Ctrl V'):'')+'<hr>'+it('fstart',logo(st.lag||'claude'),'Start session here')+it('fshell','term','Open terminal here')+'<hr>'+it('fselall','check','Select all','Ctrl A')+it('fhid','eye',fm.hidden?'Hide hidden files':'Show hidden files','Ctrl H')+it('fcopypath','link','Copy path');
  return (one?it('fopen',one.d?'folder':'open','Open','Enter'):'')+(one&&one.d?it('fstart',logo(st.lag||'claude'),'Start session here')+it('fshell','term','Open terminal here'):one?it('faskfile',logo(st.lag||'claude'),'Ask about this file'):'')+'<hr>'+it('fcut','cut','Cut','Ctrl X')+it('fcopy','copy','Copy','Ctrl C')+(canPaste&&one&&one.d?it('fpastein','paste','Paste into folder'):'')+(one?it('fren','pencil','Rename','F2'):'')+it('fcopypath','link',s.length>1?'Copy paths':'Copy path')+(one&&one.d&&one.p===ROOT&&!APP?it('fpin','places',(fm.pins||[]).includes(one.n)?'Unpin from places':'Pin to places'):'')+'<hr>'+it('ftrash','trash','Move to trash','Del','mi')}
function showCtx(x,y,html){hideCtx();const m=document.createElement('div');m.className='ctx';m.setAttribute('role','menu');m.innerHTML=html||ctxItems();document.body.append(m);
  const w=m.offsetWidth,h=m.offsetHeight,l=Math.min(x,innerWidth-w-8),tp=Math.min(y,innerHeight-h-8);m.style.left=l+'px';m.style.top=tp+'px';CTX=m;M.pop(m,{y:0,scale:.94,d:.4,origin:`${x-l}px ${y-tp}px`});m.querySelector('button')?.focus()}
document.addEventListener('contextmenu',e=>{const v=e.target.closest('#fmv');const pl=e.target.closest('#fplaces [data-v^="pin:"]');
  if(pl&&!APP){e.preventDefault();const name=pl.dataset.v.slice(4);showCtx(e.clientX,e.clientY,`<button role="menuitem" data-a="funpin" data-v="${esc(name)}">${ic('places')}<span>Unpin from places</span></button>`);return}
  if(!v)return;e.preventDefault();const el=elK(e.target);if(el){const x=nodeAtEl(el);if(!fm.sel.has(x)){selectOnly(x);fmPaint('sel')}}else{fm.sel.clear();fmPaint('sel')}showCtx(e.clientX,e.clientY)});
addEventListener('blur',()=>hideCtx());

/* keyboard */
function cols(){const els=[...$('#fmv').querySelectorAll('[data-k]')];if(fm.view!=='icons'||els.length<2)return 1;const t=els[0].offsetTop;let c=0;for(const e of els){if(e.offsetTop!==t)break;c++}return c||1}
function moveSel(d,ext){const L=fm.list;if(!L.length)return;let i=L.indexOf(fm.anchor&&fm.sel.has(fm.anchor)?fm.anchor:[...fm.sel].pop());
  i=i<0?0:Math.max(0,Math.min(L.length-1,i+d));const x=L[i];if(ext){const a=fm.anchor;selRange(x);fm.anchor=a}else selectOnly(x);
  fm.anchor=ext?fm.anchor:x;if(ext){fm.cursor=x}fmPaint('sel');$('#fmv').querySelector(`[data-k="${i}"]`)?.scrollIntoView({block:'nearest'})}
function fmKey(e){const k=e.key,c=e.ctrlKey||e.metaKey,inp=e.target.closest('input,textarea,select');
  if(e.target.id==='fren'){if(k==='Enter'){e.preventDefault();opRename(fm.ren,e.target.value)}else if(k==='Escape'){e.preventDefault();fm.ren=null;fmPaint('view')}return true}
  if(e.target.id==='fpath'){if(k==='Enter'){e.preventDefault();resolvePath(e.target.value.replace(APP?.home||'\0','~')).then(n=>{if(n){fm.pedit=false;fmGo(n)}else toast(`No folder at ${e.target.value}`)})}else if(k==='Escape'){fm.pedit=false;fmPaint()}return true}
  if(c&&k.toLowerCase()==='l'){e.preventDefault();fm.pedit=true;fmPaint();return true}
  if(c&&k.toLowerCase()==='h'){e.preventDefault();fm.hidden=!fm.hidden;fm.sel.clear();fmPaint();toast(fm.hidden?'Showing hidden files':'Hiding hidden files');return true}
  if(e.altKey&&k==='ArrowLeft'){e.preventDefault();fmBack();return true}
  if(e.altKey&&k==='ArrowRight'){e.preventDefault();fmFwd();return true}
  if(e.altKey&&k==='ArrowUp'){e.preventDefault();fmUp();return true}
  if(k==='F11'){e.preventDefault();toggleInfo();return true}
  if(c&&e.shiftKey&&k.toLowerCase()==='n'){e.preventDefault();opNew(true);return true}
  if(inp)return false;
  const s=[...fm.sel];
  if(k==='Backspace'){e.preventDefault();fmBack();return true}
  if(k==='Enter'){if(s.length===1)fmOpenItem(s[0]);return true}
  if(k==='F2'&&s.length===1&&!fm.cur.trash){fm.ren=s[0];fmPaint('view');return true}
  if(k==='Delete'&&s.length){if(fm.cur.trash&&APP){toast('Use Empty trash to delete items for good.');return true}fm.cur.trash?ask(`Delete ${what(s)} for good?`,"This can't be undone.",'Delete',()=>{s.forEach(vDel);fm.sel.clear();fmPaint();toast(`Deleted ${what(s)}`)}):opTrash(s);return true}
  if(c&&k.toLowerCase()==='a'){e.preventDefault();fm.sel=new Set(fm.list);fmPaint('sel');return true}
  if(c&&(k.toLowerCase()==='c'||k.toLowerCase()==='x')&&s.length&&!window.getSelection().toString()){fm.clip={op:k.toLowerCase()==='x'?'cut':'copy',nodes:s};fmPaint('view');toast(`${k.toLowerCase()==='x'?'Cut':'Copied'} ${what(s)}. Paste with Ctrl V.`);return true}
  if(c&&k.toLowerCase()==='v'){fmPaste();return true}
  if(c&&k.toLowerCase()==='f'){e.preventDefault();fm.fq=true;fmPaint();$('#fq').focus();return true}
  if(k==='ContextMenu'||(e.shiftKey&&k==='F10')){e.preventDefault();const el=$('#fmv .sel')||$('#fmv');const b=el.getBoundingClientRect();showCtx(b.left+20,b.top+20);return true}
  const C=cols();
  if(k==='ArrowRight'){e.preventDefault();moveSel(fm.view==='icons'?1:0,e.shiftKey);return true}
  if(k==='ArrowLeft'){e.preventDefault();moveSel(fm.view==='icons'?-1:0,e.shiftKey);return true}
  if(k==='ArrowDown'){e.preventDefault();moveSel(fm.view==='icons'?C:1,e.shiftKey);return true}
  if(k==='ArrowUp'){e.preventDefault();moveSel(fm.view==='icons'?-C:-1,e.shiftKey);return true}
  if(k==='Home'){e.preventDefault();moveSel(-1e6,e.shiftKey);return true}
  if(k==='End'){e.preventDefault();moveSel(1e6,e.shiftKey);return true}
  if(k==='Escape'){if(fm.sel.size){fm.sel.clear();fmPaint('sel')}hideCtx();return true}
  if(k.length===1&&!c&&!e.altKey&&/\S/.test(k)){const now=Date.now();fm.ta=(now-fm.tat<900?fm.ta:'')+k.toLowerCase();fm.tat=now;const x=fm.list.find(n=>n.n.toLowerCase().startsWith(fm.ta));if(x){selectOnly(x);fmPaint('sel');$('#fmv').querySelector(`[data-k="${fm.list.indexOf(x)}"]`)?.scrollIntoView({block:'nearest'})}return true}
  return false}

/* files from outside: dropped from the desktop, or a folder opened from this computer */
function addLocalFiles(dest,files){let n=0;for(const f of files){const parts=(f.relPath!=null?f.relPath:(f.webkitRelativePath||f.name)).split('/');let d=dest;
  for(const seg of parts.slice(0,-1)){let x=kids(d).find(k=>k.n===seg&&k.d);if(!x){x={n:seg,d:1,c:[],m:f.lastModified/1e3};vAdd(d,x)}d=x}
  vAdd(d,{n:uniq(d,parts.at(-1)),d:0,s:f.size,m:f.lastModified/1e3,file:f});n++}return n}
function openLocalFolder(files){if(!files.length)return;const name=(files[0].webkitRelativePath||'Folder').split('/')[0];
  const root={n:name,d:1,c:[],local:1,root:1,p:null,m:Date.now()/1e3};
  for(const f of files)f.relPath=f.webkitRelativePath.split('/').slice(1).join('/');
  addLocalFiles(root,files);fm.locals.push(root);fmGo(root);toast(`Opened “${name}”, ${files.length} files. Nothing leaves your computer.`)}
async function readEntries(entry,path,out){if(entry.isFile){await new Promise(r=>entry.file(f=>{f.relPath=path+f.name;out.push(f);r()},r));return}
  const rd=entry.createReader();let batch;do{batch=await new Promise(r=>rd.readEntries(r,()=>r([])));for(const e of batch)await readEntries(e,path+entry.name+'/',out)}while(batch.length)}
document.addEventListener('dragover',e=>{const v=e.target.closest('#fmv');if(!v||!e.dataTransfer.types.includes('Files'))return;e.preventDefault();e.dataTransfer.dropEffect='copy';v.classList.add('dz')});
document.addEventListener('dragleave',e=>{const v=e.target.closest('#fmv');if(v&&!v.contains(e.relatedTarget))v.classList.remove('dz')});
document.addEventListener('drop',async e=>{const v=e.target.closest('#fmv');if(!v)return;e.preventDefault();v.classList.remove('dz');const d=fm.cur;if(d.trash)return;
  if(APP){const paths=[...e.dataTransfer.files].map(f=>APP.pathFor(f)).filter(Boolean);if(!paths.length)return;const r=await APP.move(paths,d.abs,true);if(r.error)toast(r.error);else toast(`Copied ${paths.length>1?paths.length+' items':'“'+paths[0].split('/').pop()+'”'} to ${d===ROOT?'Home':d.n}`);await refresh();return}
  const out=[];for(const it of e.dataTransfer.items){const en=it.webkitGetAsEntry&&it.webkitGetAsEntry();if(en)await readEntries(en,'',out)}
  if(!out.length)out.push(...e.dataTransfer.files);if(!out.length)return;
  const n=addLocalFiles(d,out);fmPaint();toast(`Copied ${n} file${n>1?'s':''} into ${d===ROOT?'Home':d.n}. They stay in this window.`)});
