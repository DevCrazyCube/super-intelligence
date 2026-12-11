/* SI's first look. On a computer SI hasn't learned about yet (no notes, no first look on record), its chat opens with
   SI asking whether it may look around, and the Memory page asks again whenever you like. Only Look around does
   anything: the starter pack goes in if it stays ticked, app/setup.js lists what's on the computer (no AI), and SI's
   agent is asked to read what the list points at and keep notes. FL.st is app/setup.js's state. Its record
   (~/.agents/si/setup/state.json) keeps the choice, what was done, and where the question sits in SI's conversation:
   anchor={sid,n}, n messages in, the way PREF.briefs places a briefing. Claude Code's transcript can't hold a message SI
   didn't write, so the question goes in at its place each time the conversation is read (briefMerge calls flMerge). */
const FL={st:null,pack:true,busy:0,q:Promise.resolve()};
const FL_HEAD='First look at this computer.';
const flIs=m=>m.r==='u'&&typeof m.x==='string'&&m.x.startsWith(FL_HEAD);
const flRec=()=>FL.st&&FL.st.record;
// the record is kept here and written through, one write at a time
function flSave(o){if(!FL.st)return FL.q;FL.st.record=Object.assign(FL.st.record||{},o);FL.q=FL.q.then(()=>APP.setup.record(o)).catch(()=>{});return FL.q}
async function flState(){await FL.q;const s=await APP.setup.state();if(s&&!s.error)FL.st=s;return FL.st}
const flSid=()=>MAIN.sid||PREF.mainSid||null;
// in SI's current conversation, or not at all. A question asked before there was a conversation goes with the first one
function flHere(){const r=flRec();if(!r||!r.anchor||(r.choice!=='offer'&&r.choice!=='look'))return false;const a=r.anchor,sid=flSid();
  if(a.sid==null&&sid){a.sid=sid;flSave({anchor:a})}return a.sid===sid}
const flBase=msgs=>msgs.filter(m=>m.r!=='f'&&!m.fl);
function flMerge(out){if(!flHere())return out;const r=flRec(),a=r.anchor;
  if(a.n==null&&MAIN.tx&&!MAIN.wait){a.n=MAIN.tx.length;flSave({anchor:a})}
  let i=0;if(a.n==null)i=out.length;else for(let k=0;i<out.length&&k<a.n;i++)if(out[i].r!=='b')k++;
  const ins=[{r:'f',k:'ask',x:'',d:`${r.choice}${FL.busy}${FL.pack?1:0}`}];
  if(r.choice==='look'){const steps=(r.steps||[]).map(x=>({r:'f',k:'step',x})),j=out.findIndex((m,x)=>x>=i&&flIs(m));
    // once asked, SI's agent has the look's message in its conversation, and what SI did goes under it
    if(j>=0)out.splice(j+1,0,...steps);
    else{ins.push({r:'u',x:FL_HEAD,fl:1},...steps);const w=flWhy(r);if(w)ins.push({r:'f',k:'say',x:w})}}
  out.splice(i,0,...ins);return out}
// a look that didn't reach SI's agent, and why
function flWhy(r){if(r.sent||FL.busy)return '';const inv='`~/.agents/si/setup/inventory.json`';
  if(r.ai==='missing')return `I couldn't read any of it: Claude Code, the AI I run on, isn't installed. Install it, then look around again from the Memory page. What I found is listed in ${inv}.`;
  if(r.ai==='signed-out')return `I couldn't read any of it: Claude Code isn't signed in. Run \`claude\` in a terminal to sign in, then look around again from the Memory page. What I found is listed in ${inv}.`;
  return 'I stopped before reading anything. Look around again from the Memory page.'}
const flAnd=L=>L.length>1?L.slice(0,-1).join(', ')+' and '+L[L.length-1]:L[0]||'';
function flPackH(){const p=FL.st.starter||{},ags=['claude','codex','gemini'].filter(k=>st.tools[k]).map(k=>AG[k].n),n=p.missing||0;
  const ex=['debugging','git-worktrees'].filter(k=>(p.add||[]).includes(k)).map(k=>k.replace(/-/g,' '));
  let t=[p.agents?`working rules for ${ags.length?flAnd(ags):'your agents'}`:'',n?`${n} skill${n>1?'s':''}${ex.length?`, like ${flAnd(ex)}`:''}`:''].filter(Boolean).join(', and ');
  t=t.charAt(0).toUpperCase()+t.slice(1)+'. Nothing of yours is replaced.';
  return `<label class="flp"><button class="tg" data-fl="pack" aria-pressed="${FL.pack}" aria-describedby="flph"></button><span><b>Add the starter pack</b><span class="hint" id="flph">${esc(t)}</span></span></label>`}
function flH(s,m){if(m.r==='u')return `<div class="mu">Look around</div>`;
  if(m.k==='step')return `<div class="done">${ic(/^Couldn/.test(m.x)?'x':'check')}<span>${esc(m.x)}</span></div>`;
  if(m.k==='say')return `<div class="ma">${md(m.x)}</div>`;
  const r=flRec()||{},open=r.choice==='offer'&&!FL.busy,p=FL.st.starter||{};
  return `<div class="ma flo"><p>Hi, I'm SI. I run your coding agents, and I keep notes on how you work and what's in each project.</p>
<p>To start, I can look around this computer: your projects and their READMEs, your notes and Markdown files, and the tools you have installed. I never open keys, passwords, .env files, SSH, browsers or mail. What I read goes to Claude, the AI I run on.</p>
${open&&(p.missing>0||p.agents)?flPackH():''}${open?`<div class="acts"><button class="btn pri" data-fl="look">Look around</button><button class="btn gh" data-fl="later">Not now</button></div>`:''}</div>`}
function flPaint(){MAIN.msgs=briefMerge(MAIN.msgs);if(R().v==='home')paintMain();else if(R().v==='memory')memPaint()}
// what the steps say
function flAdded(i){const n=(i.skills||[]).length,k=i.kept||[];
  const t=i.agents==='added'?`Added the starter pack: working rules for every agent and ${n} skill${n===1?'':'s'}`:n?`Added ${n} skill${n===1?'':'s'} from the starter pack`:'The starter pack was already here';
  return t+(k.length?`, and kept your own ${flAnd(k)}`:'')}
const flN=(n,w)=>`${n} ${w}${n===1?'':'s'}`;
const flFound=s=>`Listed ${flN(s.projects,'project')}, ${flN(s.notes,'note')} and ${flN(s.tools,'installed tool')}${s.cut?', then stopped to keep it quick':''}`;

async function flLook(){const r=flRec();if(FL.busy||!r||r.choice!=='offer')return;if(MAIN.wait){toast('SI is still answering. Stop it, or wait a moment.');return}
  const sid=flSid(),p=FL.st.starter||{},pack=FL.pack&&(p.missing>0||!!p.agents),steps=[];
  FL.busy=1;MAIN.wait=true;MAIN.shown=true;
  flSave({choice:'look',starter:pack,anchor:{sid,n:sid?(MAIN.tx||[]).length:0},steps:[],ai:null,sent:false,at:Date.now()});flPaint();
  const step=x=>{steps.push(x);flSave({steps:steps.slice()});flPaint()};
  try{
    if(pack){const i=await APP.setup.install();step(i.error?`Couldn't add the starter pack: ${i.error}`:flAdded(i));if(!i.error)initAgentsApp().catch(()=>{})}
    const s=await APP.setup.scan();if(s.error){step(`Couldn't look around: ${s.error}`);return}
    step(flFound(s));
    const ai=await APP.setup.ai();if(!ai.ok){flSave({ai:ai.why||'missing'});return}
    // Stop, meanwhile
    if(!MAIN.wait)return;
    flSave({sent:true,ai:'ok'});FL.busy=0;MAIN.wait=false;
    // asked the way a question typed into the box is; the conversation shows it as your Look around
    mainAsk(s.prompt,[]);MAIN.msgs=briefMerge(MAIN.msgs);paintMain()}
  finally{if(FL.busy){FL.busy=0;MAIN.wait=false;flPaint()}}}
function flLater(){flSave({choice:'later',at:Date.now()});flPaint();toast('Look around any time from the Memory page.')}
// the Memory page: ask again, at the end of SI's conversation
async function flAgain(){if(!FL.st)return;const sid=flSid();
  flSave({choice:'offer',anchor:{sid,n:sid?null:0},steps:[],ai:null,sent:false,starter:null});FL.pack=true;
  await flState();MAIN.shown=true;MAIN.msgs=briefMerge(MAIN.msgs);go('home')}
const flMemH=()=>FL.st?`<button class="lk" data-fl="again">${ic('search')}${flRec()?.sent?'Look around again':'Look around'}</button>`:'';

document.addEventListener('click',e=>{const b=e.target.closest('[data-fl]');if(!b||b.disabled)return;const a=b.dataset.fl;
  if(a==='pack'){FL.pack=!FL.pack;b.setAttribute('aria-pressed',FL.pack);MAIN.msgs=briefMerge(MAIN.msgs)}
  else if(a==='look')flLook();else if(a==='later')flLater();else if(a==='again')flAgain()});
// New conversation while the question is still open: you've passed on it, as with Not now
document.addEventListener('click',e=>{if(e.target.closest?.('[data-a="mnew"]')&&flHere()&&flRec().choice==='offer')flSave({choice:'later',at:Date.now()})},true);

// on the computer only: the phone shows the same conversation, and the look is the computer's
async function flBoot(){if(!APP||!APP.setup||PHONE)return;const s=await flState();if(!s)return;
  if(s.first&&!s.record){flSave({choice:'offer',anchor:{sid:flSid(),n:flSid()?null:0},at:Date.now()})}
  if(flHere()&&flRec().choice==='offer')MAIN.shown=true;
  flPaint()}
