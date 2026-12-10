/* Session mentions. Type # in SI's box, or in a session's box, for a list of the sessions; arrows and Enter or Tab pick
   one, Esc closes the list. A pick shows as a chip in the text, and #<id> typed out turns into one too. On send each
   mention is spelled out as [session: title · project · id], with the title the session has at that moment, so SI's
   agent can act on it. Loaded before app.js; it uses app.js's sessions (S, SS, PJ) only when something happens. */
const MN={tok:{},el:null,box:null,L:[],i:0,at:-1,qq:'',no:-1,nb:null,raf:0};
const MIR=new WeakMap();
// the boxes that take mentions: SI's box ('mq'), and each session's reply box ('s:<id>')
const mnK=box=>box?.id==='mq'?'mq':box?.classList?.contains('ci')?'s:'+(paneS(box)?.id||''):null;
const mnPre=c=>c===undefined||/[\s([{"'“‘]/.test(c);
const mnPost=c=>c===undefined||/[\s.,;:!?)\]}"'”’]/.test(c);
const mnProj=s=>PJ[s.p]?.n||String(s.cwd||'').split('/').filter(Boolean).pop()||'home';

/* where the mentions are in a text: a chip picked in this box, or # and any session's title or id, standing on its own */
function mnCands(key){const C=(MN.tok[key]||[]).map(t=>({x:t.text,id:t.id}));
  for(const s of S){C.push({x:'#'+s.t,id:s.id},{x:'#'+s.id,id:s.id})}
  return C.filter(c=>c.x.length>1).sort((a,b)=>b.x.length-a.x.length)}
function mnFind(v,key){const out=[];if(!v||!v.includes('#'))return out;const C=mnCands(key),lv=v.toLowerCase();
  for(let i=v.indexOf('#');i>=0;i=v.indexOf('#',i+1)){if(!mnPre(v[i-1]))continue;
    for(const c of C){const n=c.x.length;if(lv.startsWith(c.x.toLowerCase(),i)&&mnPost(v[i+n])){out.push({i,j:i+n,id:c.id});i+=n-1;break}}}
  return out}

/* sending: each mention spelled out for SI's agent, with the session's current title */
const mnSpell=(id,was)=>{const s=SS[id];return s?`[session: ${s.t} · ${mnProj(s)} · ${s.id}]`:`[session: ${was.replace(/^#/,'')}, no longer open]`};
function mnExpand(v,key){const M=mnFind(v,key);let o=v;for(const m of M.reverse())o=o.slice(0,m.i)+mnSpell(m.id,v.slice(m.i,m.j))+o.slice(m.j);if(key)delete MN.tok[key];return o}
// Claude Code reads a message that starts with # / @ or ! as something else: a memory note, a command, a file, the
// shell. A zero-width space in front keeps it plain text. It doesn't show, trim() keeps it, and it isn't whitespace,
// so neither a check on the first character nor a key typed into an empty input sees one of those four
const mnSafe=t=>/^[#\/@!]/.test(t)?'\u200b'+t:t;
// in the conversation a spelled-out mention shows as a chip again
const mnShow=h=>h.replace(/^\u200b(?=[#\/@!])/,'').replace(/\[session: (.+?) · ([^·\]]+?) · ([\w-]+)\]/g,(_,t,p)=>`<span class="mchip" title="${p}">#${t}</span>`);

/* the chips: the text box keeps plain text, drawn transparent; a copy behind it draws the same text with the
   mentions as chips. Only while the box holds a mention: otherwise the box is left as it is */
const MSTY=['fontFamily','fontSize','fontWeight','fontStyle','fontStretch','letterSpacing','wordSpacing','lineHeight','textIndent','tabSize','textTransform','fontKerning','fontFeatureSettings','fontVariationSettings','paddingTop','paddingRight','paddingBottom','paddingLeft'];
function mnPaint(box){if(!box)return;const k=mnK(box),M=k==null?[]:mnFind(box.value,k);let m=MIR.get(box);
  if(!M.length){if(m){m.remove();MIR.delete(box)}box.classList.remove('mn-on');return}
  if(!m||!m.isConnected){m=document.createElement('div');m.className='mmir';m.setAttribute('aria-hidden','true');box.before(m);MIR.set(box,m)}
  const cs=getComputedStyle(box);for(const p of MSTY)if(m.style[p]!==cs[p])m.style[p]=cs[p];
  Object.assign(m.style,{left:box.offsetLeft+'px',top:box.offsetTop+'px',width:box.clientWidth+'px',height:box.clientHeight+'px'});
  const v=box.value;let h='',o=0;for(const x of M){h+=esc(v.slice(o,x.i))+`<span class="mch">${esc(v.slice(x.i,x.j))}</span>`;o=x.j}
  // a last line that ends in a line break still takes its height, as in the text box
  // written only when it changed: the page watches for new elements, and an unchanged copy mustn't wake it
  h+=esc(v.slice(o))+'\u200b';if(m._h!==h){m._h=h;m.innerHTML=h}box.classList.add('mn-on');m.scrollTop=box.scrollTop}

/* the list */
function mnQuery(box,key){const v=box.value,c=box.selectionStart;if(box.selectionEnd!==c)return null;
  const a=v.lastIndexOf('#',c-1);if(a<0||!mnPre(v[a-1]))return null;const q=v.slice(a+1,c);
  if(q.length>60||/[\n#]/.test(q))return null;
  // a chip already stands there
  if(mnFind(v,key).some(m=>m.i===a))return null;
  return {a,q}}
function mnItems(q){const w=q.toLowerCase().trim(),ws=w.split(/\s+/).filter(Boolean);
  const ord=[...S.filter(needs),...S.filter(s=>!needs(s)&&s.st!=='done'),...S.filter(s=>s.st==='done')];
  const sc=s=>{if(!w)return 0;const t=s.t.toLowerCase(),p=mnProj(s).toLowerCase(),id=s.id.toLowerCase();
    return t.startsWith(w)?0:t.includes(w)?1:p.includes(w)?2:id.includes(w)?3:ws.every(x=>`${t} ${p} ${id}`.includes(x))?4:-1};
  return ord.map(s=>({s,k:sc(s)})).filter(x=>x.k>=0).sort((a,b)=>a.k-b.k).slice(0,8)}
const mnDot=s=>stDot(s).replace(/<span class="sr">.*?<\/span>/,'');
const mnRow=(x,i,q)=>{const s=x.s;return `<button type="button" class="sgo" role="option" id="mno${i}" aria-selected="${i===MN.i}" data-i="${i}" tabindex="-1">${logo(s.ag)}<b class="sgn">${mark1(s.t,q?[q]:[])}</b><span>${esc(mnProj(s))} · ${esc(STL[s.st]||'')}${x.k===3?` · <code>${mark1(s.id,[q])}</code>`:''}</span>${mnDot(s)}</button>`};
function mnPaintList(){const q=MN.qq.trim().toLowerCase();
  MN.el.innerHTML=MN.L.length?MN.L.map((x,i)=>mnRow(x,i,q)).join(''):`<div class="sgx">${S.length?`No session matches “${esc(MN.qq.trim())}”`:'No sessions yet. Start one and it shows up here.'}</div>`;
  MN.el.querySelectorAll('.sgo').forEach((b,i)=>b.classList.toggle('on',i===MN.i));
  MN.el.querySelector('.on')?.scrollIntoView({block:'nearest'});
  if(MN.L.length)MN.box.setAttribute('aria-activedescendant','mno'+MN.i);else MN.box.removeAttribute('aria-activedescendant')}
function mnPlace(){const f=(MN.box.closest('form,.cbox')||MN.box).getBoundingClientRect(),h=MN.el.offsetHeight,below=innerHeight-f.bottom>h+16||f.top<h+16;
  Object.assign(MN.el.style,{left:f.left+'px',width:f.width+'px',top:(below?f.bottom+8:f.top-h-8)+'px'})}
function mnClose(){if(!MN.el)return;MN.el.remove();MN.el=null;const b=MN.box;MN.box=null;MN.L=[];
  if(b){b.removeAttribute('aria-activedescendant');b.setAttribute('aria-expanded','false')}}
function mnOpen(box){mnClose();const el=document.createElement('div');el.className='sug mn';el.id='mnl';el.setAttribute('role','listbox');el.setAttribute('aria-label','Sessions');
  el.addEventListener('mousedown',e=>e.preventDefault());
  el.addEventListener('mousemove',e=>{const b=e.target.closest('.sgo');if(b&&+b.dataset.i!==MN.i){MN.i=+b.dataset.i;mnPaintList()}});
  el.addEventListener('click',e=>{const b=e.target.closest('.sgo');if(b)mnPick(+b.dataset.i)});
  document.body.append(el);MN.el=el;MN.box=box;MN.i=0;box.setAttribute('aria-controls','mnl');box.setAttribute('aria-autocomplete','list')}

// what the box shows after each change: chips, and the list while a # is being typed
function mnUpd(box,e){if(!box)return;if(e)mnLive(box,e);mnPaint(box);const k=mnK(box);
  if(k==null||SG){mnClose();return}
  const v=box.value;if(MN.no>=0&&(MN.nb!==box||v[MN.no]!=='#'))MN.no=-1;
  const Q=mnQuery(box,k);if(!Q||(Q.a===MN.no&&MN.nb===box)){mnClose();return}
  const L=mnItems(Q.q);
  // a # and then ordinary words that match nothing: just text
  if(!L.length&&/\s/.test(Q.q)){mnClose();return}
  if(!MN.el||MN.box!==box)mnOpen(box);
  if(MN.at!==Q.a||MN.qq!==Q.q)MN.i=0;MN.at=Q.a;MN.qq=Q.q;MN.L=L;
  box.setAttribute('aria-expanded','true');mnPaintList();mnPlace()}
// put the pick in place of what was typed after the #, through the text box's own editing so Ctrl+Z still works
function mnPick(i){const x=MN.L[i],box=MN.box;if(!x||!box)return;const v=box.value,a=MN.at,c=box.selectionStart,t='#'+x.s.t,sp=/\s/.test(v[c]||'')?'':' ';
  (MN.tok[mnK(box)]||=[]).push({id:x.s.id,text:t});mnClose();box.focus();box.setSelectionRange(a,c);
  if(!document.execCommand('insertText',false,t+sp)){box.setRangeText(t+sp,a,c,'end');box.dispatchEvent(new Event('input',{bubbles:true}))}
  const p=a+t.length+1;box.setSelectionRange(p,p)}
// #<id> typed out, then a space or a full stop: it becomes the session's chip
function mnLive(box,e){if(e.inputType!=='insertText'||!e.data||e.data.length!==1||!mnPost(e.data))return;
  const c=box.selectionStart,m=box.value.slice(0,c-1).match(/(^|[\s([{"'“‘])#([\w-]+)$/);if(!m)return;
  const s=S.find(x=>x.id.toLowerCase()===m[2].toLowerCase());if(!s)return;
  const a=c-1-m[2].length-1,t='#'+s.t;(MN.tok[mnK(box)]||=[]).push({id:s.id,text:t});box.setSelectionRange(a,c-1);
  if(!document.execCommand('insertText',false,t)){box.setRangeText(t,a,c-1,'end');box.dispatchEvent(new Event('input',{bubbles:true}))}box.setSelectionRange(a+t.length+1,a+t.length+1)}
// keys: the list's arrows, Enter, Tab and Esc, and Backspace or Delete taking a whole chip at once
function mnKey(e){const box=e.target;
  if(MN.el&&MN.box===box){const n=MN.L.length;
    if(n&&(e.key==='ArrowDown'||e.key==='ArrowUp')){e.preventDefault();MN.i=(MN.i+(e.key==='ArrowDown'?1:-1)+n)%n;mnPaintList();return true}
    if(n&&(e.key==='Tab'||(e.key==='Enter'&&!e.shiftKey&&!e.isComposing))){e.preventDefault();mnPick(MN.i);return true}
    if(e.key==='Escape'){e.preventDefault();MN.no=MN.at;MN.nb=box;mnClose();return true}}
  if((e.key==='Backspace'||e.key==='Delete')&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&box.selectionStart===box.selectionEnd){
    const c=box.selectionStart,m=mnFind(box.value,mnK(box)).find(m=>e.key==='Backspace'?m.j===c:m.i===c);
    if(m){e.preventDefault();box.setSelectionRange(m.i,m.j);if(!document.execCommand('delete')){box.setRangeText('',m.i,m.j,'end');box.dispatchEvent(new Event('input',{bubbles:true}))}return true}}
  return false}

const mnBox=t=>t&&(t.id==='mq'||t.classList?.contains('ci'));
document.addEventListener('keyup',e=>{if(mnBox(e.target)&&/^(Arrow(Left|Right)|Home|End)$/.test(e.key))mnUpd(e.target)});
document.addEventListener('click',e=>{if(mnBox(e.target))mnUpd(e.target)});
document.addEventListener('mousedown',e=>{if(MN.el&&!e.target.closest('#mnl')&&e.target!==MN.box)mnClose()});
document.addEventListener('focusout',e=>{if(MN.el&&e.target===MN.box)setTimeout(()=>{if(MN.el&&document.activeElement!==MN.box)mnClose()},0)});
document.addEventListener('scroll',e=>{const m=MIR.get(e.target);if(m)m.scrollTop=e.target.scrollTop},true);
const mnAll=()=>{for(const b of document.querySelectorAll('textarea#mq,textarea.ci'))if(MIR.has(b)||b.value.includes('#'))mnPaint(b);if(MN.el&&!MN.box?.isConnected)mnClose()};
addEventListener('resize',()=>{if(MN.el)mnPlace();mnAll()});
// a page drawn again brings its boxes back with their text: their chips come back with them
new MutationObserver(()=>{if(!MN.raf)MN.raf=requestAnimationFrame(()=>{MN.raf=0;mnAll()})}).observe(document.documentElement,{childList:true,subtree:true});
