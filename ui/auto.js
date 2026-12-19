/* Connectors and sessions on a schedule, in the page: the Connectors page under Agents, Scheduled above Sessions in the
   sidebar with a page for each, When in the New session dialog, and the morning briefing as SI's message in its chat.
   The main process's side is app/autohost.js; the runs themselves are app/sirun.py. This file loads before app.js and
   only runs once app.js has: app.js calls in at a few places, each marked by a call to a function from here. */
I.clock='<circle class="f" cx="10" cy="10" r="7"/><circle cx="10" cy="10" r="7"/><path d="M10 6.2V10l2.6 1.7"/>';
I.plug='<path class="f" d="M6 7h8v3.5a4 4 0 0 1-8 0z"/><path d="M7.5 3v4M12.5 3v4M5.5 7h9v3.5a4.5 4.5 0 0 1-9 0zM10 15v2.5"/>';
const AU={items:[],text:{},cn:null,busy:{},sign:null,draft:{},notes:[],loaded:0,x:null};
const AUD=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const AUE={15:'Every 15 minutes',30:'Every 30 minutes',60:'Every hour',120:'Every 2 hours',180:'Every 3 hours',240:'Every 4 hours',360:'Every 6 hours',720:'Every 12 hours'};
const CNA=['claude','codex','gemini'];
// the reply that goes to SI after a briefing carries the briefing with it; in the chat you see only your reply
const AU_HEAD='About your morning briefing of ',AU_MARK='\n\nMy reply: ';
const auSafe=t=>typeof mnSafe==='function'?mnSafe(t):/^[#\/@!]/.test(t)?'\u200b'+t:t;
const auMon=d=>[...d].sort((a,b)=>(a+6)%7-(b+6)%7);
const auKey=d=>[...new Set(d||[])].sort().join('');
const auDaysTxt=d=>{const k=auKey(d);return !k||k==='0123456'?'Every day':k==='12345'?'Weekdays':k==='06'?'Weekends':auMon(d).map(x=>AUD[x].slice(0,3)).join(', ')};
const auDaysLong=d=>{const k=auKey(d);if(!k||k==='0123456')return 'Every day of the week';if(k==='12345')return 'Monday to Friday';if(k==='06')return 'Saturday and Sunday';const n=auMon(d).map(x=>AUD[x]);return n.length>1?n.slice(0,-1).join(', ')+' and '+n.at(-1):n[0]};
const auWhen=s=>!s?'':s.every?(AUE[s.every]||`Every ${s.every} minutes`):`${auDaysTxt(s.days)} at ${s.at}`;
const auShort=a=>{const s=a.schedule;return s.every?(s.every<60?`${s.every} min`:s.every===60?'Hourly':`${s.every/60} h`):s.at};
const auPlus=(at,m)=>{const [h,mi]=at.split(':').map(Number),t=Math.min(23*60+59,h*60+mi+m);return `${String(t/60|0).padStart(2,'0')}:${String(t%60).padStart(2,'0')}`};
const auSame=(a,b)=>a.toDateString()===b.toDateString();
function auDay(t){const d=new Date(t),n=new Date(),y=new Date(n);y.setDate(n.getDate()-1);
  return auSame(d,n)?`Today, ${hm(d)}`:auSame(d,y)?`Yesterday, ${hm(d)}`:`${AUD[d.getDay()]} ${d.getDate()} ${d.toLocaleString('en',{month:'short'})}, ${hm(d)}`}
function auNext(t){if(!t)return '';const d=new Date(t),n=new Date(),m=new Date(n);m.setDate(n.getDate()+1);return auSame(d,n)?`today at ${hm(d)}`:auSame(d,m)?`tomorrow at ${hm(d)}`:`${AUD[d.getDay()]} at ${hm(d)}`}
const auGet=n=>AU.items.find(a=>a.name===n);
// a briefing that started and hasn't said anything yet; any other run is a session, with its own state
const auRunning=a=>a.kind==='briefing'&&a.runs?.[0]?.st==='start'&&Date.now()-(a.runs[0].t0||0)<50*MIN;

/* routes: app.js asks here first */
function autoRoute(h){if(h==='connectors')return {v:'connectors',tab:'agents',title:'Connectors'};
  if(h.startsWith('auto-')){const a=auGet(h.slice(5));if(a)return {v:'auto',a,tab:'',title:a.title}}return null}
async function autoLoad(){const r=await AU.x.auto.list();if(!r||r.error)return;AU.items=r.items||[];
  for(const a of AU.items)if(a.kind==='briefing')for(const x of a.runs||[])if(x.st==='done'&&x.text)AU.text[a.name+'|'+x.slot]={name:a.name,slot:x.slot,t:x.t||x.t0,text:x.text,id:x.id||null,on:a.message!==false};
  const first=!AU.loaded;AU.loaded=1;briefSync();
  if(first&&/^#(auto-|connectors$)/.test(location.hash))view();else auPaint()}
async function cnLoad(){const r=await AU.x.conn.list();if(r&&!r.error){AU.cn=r;auPaint()}}
// draw the page again in place: no fade, the same scroll, a half-written prompt kept
function auPaint(){const r=R();side();if(!['connectors','auto','agents'].includes(r.v))return;
  const ta=$('#aup'),sel=ta&&document.activeElement===ta?[ta.selectionStart,ta.selectionEnd]:null,y=main.scrollTop;
  main.innerHTML=V[r.v](r);main.scrollTop=y;M.segs(main);if(sel){const t=$('#aup');t.focus();t.setSelectionRange(...sel)}}

/* the sidebar: Scheduled, above Sessions */
function schedPaint(r){const e=$('#sched');if(!e)return;const L=AU.items;
  const h=L.length?`<div class="slab">Scheduled</div><div class="sgrp" id="sgrp">${L.map(a=>{const on=r.v==='auto'&&r.a.name===a.name;
    return `<a class="nr${on?' on':''}" href="#auto-${a.name}"${on?' aria-current="page"':''} title="${esc(a.on?auWhen(a.schedule):a.title+', off')}">${ic('clock')}<span class="t">${esc(a.title)}</span>${auRunning(a)?`<span class="alive" title="Running"></span><span class="sr">Running</span>`:`<span class="ra">${a.on?esc(auShort(a)):'Off'}</span>`}</a>`}).join('')}</div>`:'';
  if(e.dataset.h!==h){e.innerHTML=h;e.dataset.h=h}M.ind($('#sgrp'))}

/* a scheduled session's page */
function autoPage(r){const a=auGet(r.a.name)||r.a,b=a.kind==='briefing',s=a.schedule,runs=a.runs||[],dr=AU.draft[a.name],dirty=dr!=null&&dr!==a.prompt;
  const where=b?"In SI's own folder, with its notes about you and your projects. Each run is a session called "+esc(a.title)+'.':`In <span class="mono">${esc(tilde(a.cwd||''))}</span>. Each run is a new session there.`;
  const late=s.every?'If the laptop was asleep or off, it runs once when it wakes.':`If the laptop is asleep or off at ${s.at}, it runs when it wakes, until ${a.until||auPlus(s.at,180)}. After that the day is skipped.`;
  const sub=b?`${esc(auWhen(s))}, SI reads your sessions, errors, pull requests, calendar and mail, and messages you in its chat: what needs you first.`:`${esc(auWhen(s))}, ${esc(AG[a.agent]?.n||a.agent)} starts a session with what's below.`;
  const tg=(k,on,l)=>`<button class="tg" data-au="aflag" data-v="${k}" aria-pressed="${on}" aria-label="${l}"></button>`;
  return `<div class="page aupage">${hdr({t:esc(a.title),sub,act:`<button class="btn" data-au="arun">${ic('reload')}Run now</button><span class="auon"><span class="ra">${a.on?'Next: '+esc(auNext(a.next)):'Off'}</span><button class="tg" data-au="aon" aria-pressed="${!!a.on}" aria-label="${esc(a.title)} on"></button></span>`})}
<section class="sec first"><div class="sh"><h2>When</h2></div><div class="box"><div class="row"><div class="rm"><b>${esc(auWhen(s))}</b><small class="wrap">${s.every?'Through the day, every day':auDaysLong(s.days)}. ${late}</small></div><button class="btn sm" data-au="aedit">Change</button></div></div></section>
<section class="sec"><div class="sh"><h2>Who runs it</h2></div><div class="box"><div class="row tool">${b?`<span class="cnt cn-si" aria-hidden="true">${ic('orbit')}</span>`:logo(a.agent,'l20')}<div class="rm"><b>${b?'SI':esc(AG[a.agent]?.n||a.agent)}</b><small class="wrap">${where}</small></div></div></div></section>
${b?`<section class="sec"><div class="sh"><h2>What it may do without asking</h2></div><div class="box"><div class="row"><div class="rm"><b>Only read</b><small class="wrap">It reads your sessions, errors, pull requests, events and mail. Anything else, like sending mail or writing to a session, is refused without a question, and the briefing says what it couldn't check.</small></div></div></div></section>`:''}
<section class="sec"><div class="sh"><h2>${b?'What SI is asked':'What it’s asked'}</h2></div><textarea class="auprompt" id="aup" spellcheck="false" aria-label="What it's asked">${esc(dr??a.prompt)}</textarea><div class="aurow"><p class="hint">${b?"SI adds when the last briefing ran, so it reports only what's new. Each thing to do gets a button in the message.":a.agent==='shell'?'The command each run starts with.':'The first message of each run.'}</p><button class="btn sm" data-au="asave"${dirty?'':' disabled'}>Save</button></div></section>
${b?`<section class="sec"><div class="sh"><h2>When it's done</h2></div><div class="box"><div class="row"><div class="rm"><b>Message me in SI's chat</b><small class="wrap">Short, what needs you first, with a button to open, review or fix each thing</small></div>${tg('message',a.message!==false,"Message me in SI's chat")}</div><div class="row"><div class="rm"><b>Desktop notification</b><small class="wrap">“Your morning briefing is ready”. Clicking it opens SI's chat.</small></div>${tg('notify',!!a.notify,'Desktop notification')}</div></div></section>`:''}
<section class="sec"><div class="sh"><h2>Runs</h2><span>Each run is a session you can open</span></div><div class="box">${runs.length?runs.slice(0,12).map(x=>auRunH(a,x)).join(''):`<div class="empty"><b>No runs yet</b><p>${a.on&&a.next?`The first is ${esc(auNext(a.next))}.`:'Turn it on, or run it now.'}</p></div>`}</div></section>
${a.builtin?'':`<section class="sec"><button class="btn gh dan" data-au="adel">${ic('trash')}Delete</button></section>`}</div>`}
function auRunH(a,x){const t=x.t0||x.t||0,d=new Date(t),late=x.why==='late';let ico='check',cls='',txt;
  if(x.st==='done'){cls=' ok';txt=x.gist?`Done: ${x.gist}`:'Done'}
  else if(x.st==='start'){if(auRunning({...a,runs:[x]})){ico='';txt='Running'}else{ico='chat';txt='Started a session'}}
  else if(x.st==='skip'){ico='x';txt=late?`Skipped: the laptop was asleep or off until ${esc((x.woke||'').slice(11,16))}`:'Skipped'}
  else if(x.st==='ask'){ico='info';txt='Still going after 30 minutes. Open it to see whether it is waiting on you.'}
  else{ico='x';txt=`Didn't finish: ${x.why||'it stopped'}`}
  const day=auSame(d,new Date())?'Today':auDay(t).split(',')[0];
  return `<div class="aurun"><div class="d">${esc(day)}<small>${hm(d)}${x.manual?' · Run now':''}${x.secs?` · ${x.secs<90?x.secs+' s':Math.round(x.secs/60)+' min'}`:''}</small></div><div class="st${cls}">${ico?ic(ico):'<span class="alive"></span>'}<span>${esc(txt)}</span></div>${x.id&&SS[x.id]?`<a class="btn gh sm" href="#session-${esc(x.id)}">Open</a>`:'<span></span>'}</div>`}

/* when it runs: the same few fields in New session and in Change */
function auSchedH(s){const ev=+s.every||0,days=s.days||[1,2,3,4,5];
  return `<div class="ausch"><select id="aue" aria-label="How often">${[[0,'Once a day'],...Object.entries(AUE).map(([k,v])=>[+k,v])].map(([k,v])=>`<option value="${k}"${k===ev?' selected':''}>${v}</option>`).join('')}</select><input type="text" class="autime auat" id="aut" value="${esc(s.at||'09:00')}" aria-label="At, as hours and minutes" placeholder="08:30" maxlength="5" inputmode="numeric" autocomplete="off" spellcheck="false"${ev?' hidden':''}><span class="audays auat" role="group" aria-label="On"${ev?' hidden':''}>${auMon([0,1,2,3,4,5,6]).map(d=>`<button type="button" data-au="day" data-v="${d}" aria-pressed="${days.includes(d)}" aria-label="${AUD[d]}">${AUD[d][0]}</button>`).join('')}</span></div>`}
// a time as you'd type it: 8:30, 08.30 or 0830
const auTime=v=>{const m=/^\s*(\d{1,2})[:.h]?(\d\d)\s*$/.exec(v||'');if(!m||+m[1]>23||+m[2]>59)return null;return m[1].padStart(2,'0')+':'+m[2]};
function auSchedRead(){const ev=+($('#aue')?.value||0);if(ev)return {schedule:{every:ev}};
  const at=auTime($('#aut')?.value),days=$$('.audays [aria-pressed=true]').map(b=>+b.dataset.v);
  if(!at)return {error:'Give a time like 08:30.'};if(!days.length)return {error:'Pick at least one day.'};return {schedule:{at,days}}}
// New session: Now, or On a schedule
const auWhenH=()=>`<div class="fld auwhen"><span class="lb">When</span><div class="seg" data-k="auw" role="radiogroup" aria-label="When"><button type="button" class="on" role="radio" aria-checked="true" data-au="when" data-v="now">Now</button><button type="button" role="radio" aria-checked="false" data-au="when" data-v="sch">On a schedule</button></div><div id="aufs" hidden>${auSchedH({at:'09:00',days:[1,2,3,4,5]})}<p class="hint" id="auhint">If the laptop is asleep then, it runs when it wakes. Each run is a new session.</p></div></div>`;
function auWhenSet(v){const f=$('#nsf');if(!f)return;f.dataset.when=v;$$('[data-au=when]',f).forEach(b=>{const on=b.dataset.v===v;b.classList.toggle('on',on);b.setAttribute('aria-checked',on)});M.seg(f.querySelector('[data-k=auw]'));
  $('#aufs').hidden=v!=='sch';const w=$('#nsw');if(w)w.hidden=v==='sch';aiFieldSet($('input[name=ag]:checked')?.value);const go=f.querySelector('.dact .btn.pri');if(go)go.textContent=v==='sch'?'Schedule it':'Start session'}
// app.js's createSess asks here first: true when this was a scheduled one
function auCreate(){const f=$('#nsf');if(!f||f.dataset.when!=='sch')return false;
  const ag=$('input[name=ag]:checked').value,id=$('#nsp').value,q=$('#nsq').value.trim(),p=PJ[id];
  if(!q){toast(ag==='shell'?'Give the command it should run.':'Say what it should do.');$('#nsq').focus();return true}
  const w=auSchedRead();if(w.error){toast(w.error);return true}
  const cwd=st.ncwd&&p&&st.ncwd!==p.path&&st.ncwd.startsWith(p.path)?st.ncwd:p?.path||'~';
  const until=w.schedule.at?auPlus(w.schedule.at,150):null;
  AU.x.auto.save({title:ttl(q),agent:ag,cwd:APP?absOf(cwd):cwd,prompt:q,schedule:w.schedule,until,on:true}).then(async r=>{
    if(r.error&&!r.saved){toast(r.error);return}closeModal();await autoLoad();go('auto-'+(r.name||r.saved));
    toast(r.error?`Saved, but it isn't scheduled: ${r.error}`:`Scheduled: ${auWhen(w.schedule).toLowerCase()}`)});
  return true}

/* changing when it runs, and its name */
function auEdit(n){const a=auGet(n);if(!a)return;const s=a.schedule;
  openModal(`<form class="dlg glow" id="auf" data-n="${esc(n)}" aria-label="Change ${esc(a.title)}">${dhd('Change '+a.title)}<div class="fld"><label class="lb" for="aun">Name</label><input type="text" class="sans" id="aun" value="${esc(a.title)}" autocomplete="off" spellcheck="false"></div><div class="fld"><span class="lb">When</span>${auSchedH(s)}</div><div class="fld" id="auuf"${s.every?' hidden':''}><label class="lb" for="auu">Catch up until</label><input type="text" class="autime" id="auu" value="${esc(a.until||auPlus(s.at||'09:00',180))}" placeholder="11:00" maxlength="5" inputmode="numeric" autocomplete="off" spellcheck="false"><p class="hint">If the laptop is asleep or off at the time, it runs when it wakes, until then. After that the run is skipped.</p></div><div class="dact"><button type="button" class="btn gh" data-a="close">Cancel</button><button type="submit" class="btn pri">Save</button></div></form>`)}
async function auEditSave(f){const n=f.dataset.n,w=auSchedRead();if(w.error)return toast(w.error);const title=$('#aun').value.trim();if(!title)return toast('Give it a name.');
  const u=w.schedule.at?auTime($('#auu')?.value):null;if(w.schedule.at&&!u)return toast('Give the catch-up time like 11:00.');if(w.schedule.at&&u<=w.schedule.at)return toast('Catch up until a time after it starts.');
  const r=await AU.x.auto.save({name:n,title,schedule:w.schedule,until:w.schedule.at?u:null});if(r.error&&!r.saved)return toast(r.error);closeModal();await autoLoad();if(r.error)toast(r.error)}

/* the Connectors page, and its row on Agents */
const CNC={github:['#24292f','#fff','G'],sentry:['#362d59','#fff','S'],linear:['#5e6ad2','#fff','L'],slack:['#4a154b','#fff','S'],supabase:['#3ecf8e','#0b2e1e','S'],gmail:['#ea4335','#fff','M'],gcal:['#4285f4','#fff','31'],gdrive:['#1fa463','#fff','D']};
/* Brand logos from Simple Icons 16.36.0 (CC0, ui/vendor/SIMPLE-ICONS-LICENSE.md). Slack isn't in Simple Icons, so it keeps its letter. */
const SIP={"github":"M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12","sentry":"M13.91 2.505c-.873-1.448-2.972-1.448-3.844 0L6.904 7.92a15.478 15.478 0 0 1 8.53 12.811h-2.221A13.301 13.301 0 0 0 5.784 9.814l-2.926 5.06a7.65 7.65 0 0 1 4.435 5.848H2.194a.365.365 0 0 1-.298-.534l1.413-2.402a5.16 5.16 0 0 0-1.614-.913L.296 19.275a2.182 2.182 0 0 0 .812 2.999 2.24 2.24 0 0 0 1.086.288h6.983a9.322 9.322 0 0 0-3.845-8.318l1.11-1.922a11.47 11.47 0 0 1 4.95 10.24h5.915a17.242 17.242 0 0 0-7.885-15.28l2.244-3.845a.37.37 0 0 1 .504-.13c.255.14 9.75 16.708 9.928 16.9a.365.365 0 0 1-.327.543h-2.287c.029.612.029 1.223 0 1.831h2.297a2.206 2.206 0 0 0 1.922-3.31z","linear":"M2.886 4.18A11.982 11.982 0 0 1 11.99 0C18.624 0 24 5.376 24 12.009c0 3.64-1.62 6.903-4.18 9.105L2.887 4.18ZM1.817 5.626l16.556 16.556c-.524.33-1.075.62-1.65.866L.951 7.277c.247-.575.537-1.126.866-1.65ZM.322 9.163l14.515 14.515c-.71.172-1.443.282-2.195.322L0 11.358a12 12 0 0 1 .322-2.195Zm-.17 4.862 9.823 9.824a12.02 12.02 0 0 1-9.824-9.824Z","supabase":"M11.9 1.036c-.015-.986-1.26-1.41-1.874-.637L.764 12.05C-.33 13.427.65 15.455 2.409 15.455h9.579l.113 7.51c.014.985 1.259 1.408 1.873.636l9.262-11.653c1.093-1.375.113-3.403-1.645-3.403h-9.642z","gmail":"M24 5.457v13.909c0 .904-.732 1.636-1.636 1.636h-3.819V11.73L12 16.64l-6.545-4.91v9.273H1.636A1.636 1.636 0 0 1 0 19.366V5.457c0-2.023 2.309-3.178 3.927-1.964L5.455 4.64 12 9.548l6.545-4.91 1.528-1.145C21.69 2.28 24 3.434 24 5.457z","gcal":"M18.316 5.684H24v12.632h-5.684V5.684zM5.684 24h12.632v-5.684H5.684V24zM18.316 5.684V0H1.895A1.894 1.894 0 0 0 0 1.895v16.421h5.684V5.684h12.632zm-7.207 6.25v-.065c.272-.144.5-.349.687-.617s.279-.595.279-.982c0-.379-.099-.72-.3-1.025a2.05 2.05 0 0 0-.832-.714 2.703 2.703 0 0 0-1.197-.257c-.6 0-1.094.156-1.481.467-.386.311-.65.671-.793 1.078l1.085.452c.086-.249.224-.461.413-.633.189-.172.445-.257.767-.257.33 0 .602.088.816.264a.86.86 0 0 1 .322.703c0 .33-.12.589-.36.778-.24.19-.535.284-.886.284h-.567v1.085h.633c.407 0 .748.109 1.02.327.272.218.407.499.407.843 0 .336-.129.614-.387.832s-.565.327-.924.327c-.351 0-.651-.103-.897-.311-.248-.208-.422-.502-.521-.881l-1.096.452c.178.616.505 1.082.977 1.401.472.319.984.478 1.538.477a2.84 2.84 0 0 0 1.293-.291c.382-.193.684-.458.902-.794.218-.336.327-.72.327-1.149 0-.429-.115-.797-.344-1.105a2.067 2.067 0 0 0-.881-.689zm2.093-1.931l.602.913L15 10.045v5.744h1.187V8.446h-.827l-2.158 1.557zM22.105 0h-3.289v5.184H24V1.895A1.894 1.894 0 0 0 22.105 0zm-3.289 23.5l4.684-4.684h-4.684V23.5zM0 22.105C0 23.152.848 24 1.895 24h3.289v-5.184H0v3.289z","gdrive":"M12.01 1.485c-2.082 0-3.754.02-3.743.047.01.02 1.708 3.001 3.774 6.62l3.76 6.574h3.76c2.081 0 3.753-.02 3.742-.047-.005-.02-1.708-3.001-3.775-6.62l-3.76-6.574zm-4.76 1.73a789.828 789.861 0 0 0-3.63 6.319L0 15.868l1.89 3.298 1.885 3.297 3.62-6.335 3.618-6.33-1.88-3.287C8.1 4.704 7.255 3.22 7.25 3.214zm2.259 12.653-.203.348c-.114.198-.96 1.672-1.88 3.287a423.93 423.948 0 0 1-1.698 2.97c-.01.026 3.24.042 7.222.042h7.244l1.796-3.157c.992-1.734 1.85-3.23 1.906-3.323l.104-.167h-7.249z"};
const cnTile=k=>{const c=CNC[k];return c?`<span class="cnt" style="--bc:${c[0]};--bf:${c[1]}" aria-hidden="true">${SIP[k]?`<svg class="cnsv" viewBox="0 0 24 24"><path fill="currentColor" d="${SIP[k]}"/></svg>`:c[2]}</span>`:`<span class="cnt cn-own" aria-hidden="true">${ic('plug')}</span>`};
const cnItem=k=>AU.cn?.items.find(c=>c.key===k)||AU.cn?.more.find(c=>c.key===k);
function connSecH(){const c=AU.cn,L=c?.items||[],need=L.filter(x=>Object.values(x.agents).includes('in')).length;
  const names=L.map(x=>x.n);const b=!c?'Connectors':L.length?`${L.length} connector${L.length>1?'s':''}${need?`, ${need} waiting for a sign-in`:''}`:'No connectors yet';
  const sm=L.length?`${names.slice(0,3).join(', ')}${names.length>3?' and more':''}. Every agent gets the same ones.`:'GitHub, Sentry, Linear and the rest, for Claude Code, Codex and Gemini CLI at once.';
  return `<section class="sec"><div class="sh"><h2>Connectors</h2><a class="lk" href="#connectors" style="margin-left:auto">${ic('plus')}Add connector</a></div><div class="box"><a class="row" href="#connectors"><span class="cnt cn-own" aria-hidden="true">${ic('plug')}</span><div class="rm"><b>${b}</b><small>${esc(sm)}</small></div>${ic('chev','chev')}</a></div></section>`}
function cnCell(c,ag){const v=c.agents[ag],k=c.key,lab=`<span class="cnl" aria-hidden="true">${logo(ag)}</span>`;
  if(AU.busy[k+'/'+ag])return `<span class="cell">${lab}<span class="alive" title="Working"></span><span class="sr">Working</span></span>`;
  if(v==='na')return `<span class="cell" title="${AG[ag].n} isn't installed">${lab}<span class="cnna">—</span></span>`;
  if(v==='in')return `<span class="cell">${lab}<button class="btn sm" data-au="csign" data-k="${k}" data-v="${ag}" aria-label="Sign in to ${esc(c.n)} for ${AG[ag].n}">Sign in</button></span>`;
  return `<span class="cell">${lab}<button class="tg" data-au="cset" data-k="${k}" data-v="${ag}" aria-pressed="${v==='on'}" aria-label="${esc(c.n)} for ${AG[ag].n}"></button></span>`}
const cnHead=()=>`<div class="ch"><span class="cnh">Connector</span>${CNA.map(a=>`<span class="ag">${logo(a)}${AG[a].s}</span>`).join('')}<span></span></div>`;
function connPage(){const c=AU.cn;if(!c)return `<div class="page">${hdr({back:['agents','Agents'],t:'Connectors'})}<div class="empty"><span class="alive"></span></div></div>`;
  const row=x=>`<div class="cr">${cnTile(x.key)}<div class="rm"><b>${esc(x.n)}</b><small>${esc(x.outside?.length?`Added outside SI, for ${x.outside.map(a=>AG[a].s).join(' and ')}`:x.d)}</small></div>${CNA.map(a=>cnCell(x,a)).join('')}<button class="ib" data-au="crm" data-k="${x.key}" aria-label="Remove ${esc(x.n)}">${ic('trash')}</button></div>`;
  return `<div class="page cnpage">${hdr({back:['agents','Agents'],t:'Connectors',sub:'Connectors let your agents use other services: your errors, your pull requests, your mail. Add one here and Claude Code, Codex and Gemini CLI all get it. Each agent signs in once.',act:`<button class="btn pri" data-au="cadd" data-k="">${ic('plus')}Add your own</button>`})}
<section class="sec first"><div class="sh"><h2>Added</h2><span>${c.items.length||'None yet'}</span></div><div class="box ct">${c.items.length?cnHead()+c.items.map(row).join(''):`<div class="empty"><b>Nothing added yet</b><p>Add GitHub or Sentry from the list below, or your own server, and every agent can use it.</p></div>`}</div></section>
<section class="sec"><div class="sh"><h2>Through your Claude account</h2><span>Claude Code only</span></div><div class="box">${c.account.map(x=>`<div class="row">${cnTile(x.key)}<div class="rm"><b>${esc(x.n)}</b><small>${esc(x.d)}</small></div><span class="ra">${logo('claude')}</span></div>`).join('')}<div class="row aunote"><p class="hint">Claude Code gets these from your Claude account, where you turn them on and sign in. Codex and Gemini CLI can't use them.</p><button class="btn sm" data-au="curl" data-v="https://claude.ai/settings/connectors">${ic('open')}Manage on claude.ai</button></div></div></section>
${c.more.length?`<section class="sec"><div class="sh"><h2>Add more</h2></div><div class="box">${c.more.map(x=>`<div class="row">${cnTile(x.key)}<div class="rm"><b>${esc(x.n)}</b><small>${esc(x.d)}</small></div><button class="btn sm" data-au="cadd" data-k="${x.key}">Add</button></div>`).join('')}</div></section>`:''}
<p class="hint aufoot">SI keeps this list in <code>~/.agents/connectors.json</code> and writes each agent's own settings with its own command: <code>claude mcp</code>, <code>codex mcp</code> and <code>gemini mcp</code>. Sign-ins stay with each agent; SI never sees them.</p></div>`}
function cnAdd(k){const known=k?cnItem(k):null,tools=CNA.filter(a=>AU.cn.tools[a]);
  openModal(`<form class="dlg glow" id="cnf" data-k="${esc(k||'')}" aria-label="Add a connector">${dhd(known?`Add ${known.n}`:'Add your own server')}${known?`<p>${esc(known.d)}. SI adds ${esc(known.n)}'s own server to each agent you tick, and you sign in once for each.</p>`:`<p>Give its web address, or the command that starts it.</p><div class="fld"><label class="lb" for="cnn">Name</label><input type="text" id="cnn" placeholder="For example notion" autocomplete="off" spellcheck="false" autofocus></div><div class="fld"><label class="lb" for="cnu">Web address or command</label><input type="text" id="cnu" placeholder="https://mcp.example.com/mcp, or npx -y some-server" autocomplete="off" spellcheck="false"></div>`}<div class="fld"><span class="lb">For</span>${tools.map(a=>`<label class="chk"><input type="checkbox" name="cna" value="${a}" checked>${logo(a)}${AG[a].n}</label>`).join('')||'<p class="hint">None of Claude Code, Codex and Gemini CLI is installed.</p>'}</div><div class="dact"><button type="button" class="btn gh" data-a="close">Cancel</button><button type="submit" class="btn pri">Add</button></div></form>`)}
const cnWords=t=>(t.match(/"[^"]*"|'[^']*'|\S+/g)||[]).map(w=>/^(["']).*\1$/.test(w)?w.slice(1,-1):w);
async function cnAddGo(f){const k=f.dataset.k,ags=$$('input[name=cna]:checked',f).map(i=>i.value);let spec=k;
  if(!k){const name=$('#cnn').value.trim().toLowerCase(),u=$('#cnu').value.trim();if(!name||!u)return toast('Give it a name, and its address or command.');spec=/^https?:\/\//.test(u)?{name,url:u}:{name,cmd:cnWords(u)}}
  const b=f.querySelector('.btn.pri');b.disabled=true;b.textContent='Adding…';
  const r=await AU.x.conn.add(spec,ags);if(r.error&&!r.partial){b.disabled=false;b.textContent='Add';return toast(r.error)}
  closeModal();await cnLoad();toast(r.error?`Added, but not everywhere. ${r.error}`:`Added ${cnItem(k||spec.name)?.n||spec.name||k}`)}
async function cnSet(k,ag,on){AU.busy[k+'/'+ag]=1;auPaint();const r=await AU.x.conn.set(k,ag,on);delete AU.busy[k+'/'+ag];await cnLoad();const c=cnItem(k);
  if(r.error)return toast(r.error);if(on&&c?.agents[ag]==='in')cnSign(k,ag);else toast(on?`${AG[ag].n} can use ${c?.n||k} now`:`Took ${c?.n||k} away from ${AG[ag].n}`)}
function cnRemove(k){const c=cnItem(k);if(!c)return;const has=CNA.filter(a=>c.agents[a]==='on'||c.agents[a]==='in').map(a=>AG[a].n);
  ask(`Remove ${c.n}?`,`SI takes it out of ${has.length?esc(has.join(', ')):'its list'}. ${has.length?'Their sign-ins stay with each agent.':''}`,'Remove',async()=>{const r=await AU.x.conn.remove(k);await cnLoad();toast(r.error||`Removed ${c.n}`)},'dan')}
// signing in: each agent's own command, on your click. Gemini has none, so it gets a session that types /mcp auth
function cnSign(k,ag){const c=cnItem(k);if(!c)return;
  if(ag==='gemini')return ask(`Sign in to ${c.n} for Gemini CLI`,`Gemini CLI has no sign-in command, so SI starts Gemini in a session of its own and types <code>/mcp auth ${esc(k)}</code> for you. Sign in in your browser; SI ends the session once Gemini has the sign-in.`,'Start Gemini',()=>cnGemini(k));
  AU.sign={k,ag,st:'ready'};
  openModal(`<div class="dlg glow" role="dialog" aria-label="Sign in to ${esc(c.n)}"><h2>${cnTile(k)}Sign in to ${esc(c.n)} for ${AG[ag].n}</h2><p id="cnsp">${AG[ag].n} opens ${esc(c.n)}'s sign-in page in your browser. Sign in there, then come back.</p><p class="hint cnh2">SI runs <code>${AG[ag].cmd} mcp login ${esc(k)}</code> for you.</p><div class="dact" id="cnsa"><button class="btn gh" data-au="scancel">Cancel</button><button class="btn pri" data-au="sgo">Open the sign-in page</button></div></div>`)}
function cnSignEv(ev){const s=AU.sign;if(!s||s.k!==ev.key||s.ag!==ev.agent)return;const c=cnItem(s.k),p=$('#cnsp'),a=$('#cnsa');s.st=ev.state;
  if(ev.state==='url')s.url=ev.url;
  if(ev.state==='done'){AU.sign=null;closeModal();cnLoad();toast(`${AG[s.ag].n} can use ${c?.n||s.k} now`);return}
  if(!p||!a)return;
  if(ev.state==='failed'){p.innerHTML=`<b>That didn't work.</b> ${esc(ev.why||'The sign-in stopped.')}`;a.innerHTML=`<button class="btn gh" data-a="close">Close</button><button class="btn pri" data-au="sgo">Try again</button>`;return}
  p.innerHTML=`<span class="alive"></span> Waiting for you to sign in, in your browser.`;
  a.innerHTML=`<button class="btn gh" data-au="scancel">Cancel</button>${s.url?`<button class="btn" data-au="curl" data-v="${esc(s.url)}">${ic('open')}Open the page again</button>`:''}`}
async function cnGemini(k){const c=cnItem(k);if(!APP)return toast('In the SI app this starts Gemini CLI and types /mcp auth for you.');const id=await startSession({ag:'gemini',pid:ensureProject(ROOT).id,q:'',t:`Sign in to ${c?.n||k} for Gemini`});if(!id)return;const s=SS[id],t0=Date.now();
  setTimeout(()=>{if(s.st==='done')return;if(inTmux(s))APP.tmux.send(s.tmux,'/mcp auth '+k,{agent:'gemini'});else APP.pty.write(id,'/mcp auth '+k+'\r')},6000);
  const iv=setInterval(async()=>{if(s.st==='done'||Date.now()-t0>10*MIN){clearInterval(iv);return}
    if(await AU.x.conn.geminiSigned(k)){clearInterval(iv);toast(`Gemini CLI can use ${c?.n||k} now`);if(inTmux(s))APP.tmux.kill(s.tmux);cnLoad()}},2000)}

/* the morning briefing in SI's chat. Claude Code's transcript can't take a message SI didn't write, so SI keeps where
   each briefing goes: PREF.briefs[name|slot]={sid,n,seen}, its place in that conversation (n messages in; null, the end) */
const AU_TAG=/\s*\[(open|review|fix):\s*([^\]]*)\]\s*$/i;
function briefSync(){const B=PREF.briefs||={},keys=Object.keys(AU.text).filter(k=>AU.text[k].on).sort((a,b)=>AU.text[a].t-AU.text[b].t);let ch=0;
  const fresh=keys.filter(k=>!B[k]);fresh.forEach((k,i)=>{B[k]={sid:PREF.mainSid||null,n:null,seen:i<fresh.length-1};ch=1});
  const ks=Object.keys(B);if(ks.length>40){ks.sort((a,b)=>(AU.text[a]?.t||0)-(AU.text[b]?.t||0)).slice(0,ks.length-40).forEach(k=>delete B[k]);ch=1}
  if(ch)savePrefs();MAIN.msgs=briefMerge(MAIN.msgs);
  if(fresh.length&&R().v==='home'){MAIN.shown=true;view()}else if(R().v==='home')paintMain()}
const briefShown=()=>{const sid=MAIN.sid||PREF.mainSid||null,B=PREF.briefs||{};return Object.keys(B).filter(k=>{const b=B[k];if(b.hid||!AU.text[k]?.on)return false;
  if(b.sid==null&&sid){b.sid=sid;b.n=0;savePrefs()}return b.sid===sid})};
const briefUnseen=()=>briefShown().some(k=>!PREF.briefs[k].seen);
// app.js's pollTranscript runs SI's conversation through here: the briefings go in at their places, and a reply to one
// shows as what you wrote
function briefMerge(msgs){const base=flBase(msgs||[]).filter(m=>m.r!=='b').map(m=>{if(m.r!=='u'||!m.x?.startsWith(AU_HEAD))return m;const i=m.x.indexOf(AU_MARK);return i<0?m:{...m,x:m.x.slice(i+AU_MARK.length)}});
  const L=briefShown();if(!L.length)return flMerge(base);const B=PREF.briefs,out=base.slice(),tx=MAIN.tx;
  if(tx)for(const k of L)if(B[k].n==null&&!MAIN.wait){B[k].n=tx.length;savePrefs()}
  L.sort((a,b)=>(B[b].n??1e9)-(B[a].n??1e9)||AU.text[b].t-AU.text[a].t).forEach(k=>out.splice(Math.min(B[k].n??1e9,out.length),0,{r:'b',x:AU.text[k].text,b:{key:k,...AU.text[k]}}));
  // and SI's first look, at its own place (ui/setup.js)
  return flMerge(out)}
// app.js's mainAsk: a reply to the briefing takes the briefing along, so SI knows what you're answering
function briefWrap(full){const m=MAIN.msgs[MAIN.msgs.length-1];if(!m||m.r!=='b')return full;const B=PREF.briefs[m.b.key];if(B&&B.n==null){B.n=(MAIN.tx||[]).filter(x=>x.r!=='b').length;savePrefs()}
  return `${AU_HEAD}${auDay(m.b.t).replace(', ',' at ')}, which said:\n${m.b.text}${AU_MARK}${full}`}
function briefH(m){const b=m.b,B=PREF.briefs[b.key];if(B&&!B.seen&&R().v==='home'){B.seen=true;clearTimeout(AU.sv);AU.sv=setTimeout(savePrefs,300)}
  const L=b.text.split('\n').map(l=>l.trim()).filter(Boolean).map(l=>{const t=AU_TAG.exec(l);let x=(t?l.slice(0,t.index):l).replace(/^#+\s*/,'').replace(/^([-*•]|\d+[.)])\s+/,'');
    const h=inl(esc(x).replace(/\*\*([^*]+)\*\*/g,'<b>$1</b>'));let btn='';
    if(t){const k=t[1].toLowerCase(),v=t[2].trim();
      if(k==='fix'){const [pj,...task]=v.split('|'),p=P.find(z=>z.n.toLowerCase()===pj.trim().toLowerCase());if(p&&task.join('|').trim())btn=`<button class="btn sm" data-au="bfix" data-k="${esc(p.id)}" data-v="${esc(task.join('|').trim())}">Fix it</button>`}
      else{const s=v&&findS(v);if(s&&!s.main)btn=`<button class="btn sm" data-au="bgo" data-k="${k}" data-v="${esc(s.id)}">${k==='review'?'Review':'Open'}</button>`}}
    return btn?`<div class="bl"><p>${h}</p>${btn}</div>`:`<p>${h}</p>`});
  return `<div class="brief" data-brief="${esc(b.key)}"><div class="bday">${esc(auDay(b.t))}</div><div class="ma">${L.join('')}</div>${b.id&&SS[b.id]?`<a class="lk" href="#session-${esc(b.id)}">${ic('chat')}Open the run</a>`:''}</div>`}
// the notification, clicked: SI's chat, at that briefing
function briefOpen(k){MAIN.shown=true;if(PREF.briefs?.[k]){PREF.briefs[k].hid=0;PREF.briefs[k].seen=true;savePrefs()}MAIN.msgs=briefMerge(MAIN.msgs);go('home');
  setTimeout(()=>{const e=$(`[data-brief="${CSS.escape(k)}"]`);if(e)e.scrollIntoView({block:'center',behavior:'smooth'})},120)}
// New conversation: a briefing that came while there was none goes with it
document.addEventListener('click',e=>{if(e.target.closest?.('[data-a="mnew"]')){const B=PREF.briefs||{};for(const k of briefShown())B[k].hid=1;savePrefs()}},true);
addEventListener('hashchange',()=>{if((location.hash.slice(1)||'home')==='home'&&AU.loaded&&briefUnseen())MAIN.shown=true});

/* what SI's control socket asks the page, past what app.js answers: si run starting a session, and saying it's done */
async function autoCtl(q){switch(q.cmd){
  case 'autorun':{const ag=['claude','codex','gemini','shell'].includes(q.agent)?q.agent:'claude';if(typeof q.cwd!=='string'||!q.cwd.startsWith('/'))return {error:'Bad folder.'};
    const p=projAt(q.cwd)||ensureProject(ROOT),rel=tilde(q.cwd);
    const id=await startSession({ag,pid:p.id,q:'',t:String(q.title||'Scheduled').slice(0,80),cwd:rel!==p.path?rel:'',args:Array.isArray(q.args)?q.args.map(String):null,sid:q.sid||null,quiet:true});
    setTimeout(autoLoad,400);return id?{id,tmux:SS[id].tmux}:{error:'The session did not start.'}}
  case 'autodone':{await autoLoad();const a=auGet(q.name);if(a?.notify)AU.x.auto.done(q.name,q.slot);return {ok:true}}
  default:return {error:`Unknown command ${q.cmd}.`}}}

/* clicks, forms and fields of their own */
document.addEventListener('click',async e=>{const t=e.target.closest('[data-au]');if(!t||t.disabled)return;const a=t.dataset.au,v=t.dataset.v,k=t.dataset.k,r=R(),it=r.v==='auto'?auGet(r.a.name):null;
  switch(a){
  case 'when':auWhenSet(v);break;
  case 'day':t.setAttribute('aria-pressed',t.getAttribute('aria-pressed')!=='true');break;
  case 'aon':{if(!it)break;const on=!it.on,x=await AU.x.auto.on(it.name,on);await autoLoad();const n=auGet(it.name);toast(x.error||(on?`${n.title} is on. Next: ${auNext(n.next)}.`:`${n.title} is off`));break}
  case 'arun':{if(!it)break;const x=await AU.x.auto.run(it.name);toast(x.error||(x.demo?'In the SI app this runs it now, as a session.':it.kind==='briefing'?`Started ${it.title}. SI messages you when it's done.`:`Started ${it.title}. It shows under Sessions.`));setTimeout(autoLoad,1500);break}
  case 'aedit':if(it)auEdit(it.name);break;
  case 'asave':{if(!it)break;const x=await AU.x.auto.save({name:it.name,prompt:$('#aup').value});if(x.error&&!x.saved){toast(x.error);break}delete AU.draft[it.name];await autoLoad();toast(x.error||'Saved');break}
  case 'aflag':{if(!it)break;const x=await AU.x.auto.save({name:it.name,[v]:t.getAttribute('aria-pressed')!=='true'});await autoLoad();if(x.error)toast(x.error);break}
  case 'adel':if(it)ask(`Delete ${it.title}?`,it.kind==='briefing'?'Its timer and its runs go. The briefing SI comes with stays, turned off.':'Its timer and its list of runs go. The sessions it started stay.','Delete',async()=>{const x=await AU.x.auto.remove(it.name);if(x.error)return toast(x.error);delete AU.draft[it.name];await autoLoad();go('home');toast(`Deleted ${it.title}`)},'dan');break;
  case 'cadd':cnAdd(k);break;
  case 'cset':cnSet(k,v,t.getAttribute('aria-pressed')!=='true');break;
  case 'csign':cnSign(k,v);break;
  case 'crm':cnRemove(k);break;
  case 'curl':AU.x.conn.open(v);break;
  case 'sgo':{const s=AU.sign;if(!s)break;t.disabled=true;const x=await AU.x.conn.signIn(s.k,s.ag);if(x.error){t.disabled=false;toast(x.error)}break}
  case 'scancel':{const s=AU.sign;AU.sign=null;if(s&&s.st!=='ready')AU.x.conn.cancel(s.k,s.ag);closeModal();break}
  case 'bgo':{const s=SS[v];if(!s)break;if(k==='review'&&s.files)s.tab='changes';go('session-'+s.id);break}
  case 'bfix':newSess(k,'claude',auSafe(v));break}});
document.addEventListener('submit',e=>{const f=e.target;if(f.id==='auf'){e.preventDefault();auEditSave(f)}else if(f.id==='cnf'){e.preventDefault();cnAddGo(f)}});
document.addEventListener('change',e=>{if(e.target.id!=='aue')return;const ev=+e.target.value;$$('.auat').forEach(x=>x.hidden=!!ev);const u=$('#auuf');if(u)u.hidden=!!ev});
document.addEventListener('input',e=>{if(e.target.id!=='aup')return;const r=R();if(r.v!=='auto')return;const a=auGet(r.a.name);AU.draft[a.name]=e.target.value;const b=$('[data-au=asave]');if(b)b.disabled=e.target.value===a.prompt});

/* start: app.js's boot calls this before it draws the first page */
function autoBoot(){V.connectors=connPage;V.auto=autoPage;
  AU.x=APP&&APP.auto?{auto:APP.auto,conn:APP.conn}:auFake();
  AU.x.conn.onSignIn(cnSignEv);if(APP&&APP.auto){APP.auto.onChange(()=>autoLoad());APP.auto.onOpen(k=>briefOpen(k));APP.auto.onNotified(n=>AU.notes.push(n))}
  autoLoad();cnLoad()}

/* the browser preview has no system to schedule on: the same calls, kept in the page */
function auFake(){const days=[1,2,3,4,5];
  const A=[{name:'morning-briefing',title:'Morning briefing',kind:'briefing',agent:'si',schedule:{at:'08:30',days},until:'11:00',on:false,notify:true,message:true,builtin:true,runs:[],
    prompt:'Write my morning briefing, as a short message to me.\n\n1. Run si status. The sessions waiting on me, then the ones ready for review.\n2. Sentry: new issues in my projects since the last briefing, worst first.\n3. GitHub: failed CI on main, and pull requests waiting for my review.\n4. Calendar: today\'s events.\n5. Gmail: mail from the last day that needs a reply from me. Skip newsletters and receipts.\n\nWhat needs me goes first. One line per thing, the way a colleague would write it. Say what you couldn\'t check.'}];
  const K={github:['GitHub','Issues, pull requests and CI runs'],sentry:['Sentry','Errors and slow spots in your apps'],linear:['Linear','Issues, projects and cycles'],slack:['Slack','Search and read messages and channels'],supabase:['Supabase','Your databases, logs and functions']};
  const C={github:{claude:'on',codex:'on',gemini:'off'},sentry:{claude:'on',codex:'in',gemini:'off'}};let cb=()=>{};
  const next=a=>{const s=a.schedule,t=new Date();if(s.every){t.setMinutes(Math.floor(t.getMinutes()/s.every)*s.every+s.every,0,0);return +t}const [h,m]=s.at.split(':').map(Number);for(let i=0;i<8;i++){const d=new Date();d.setDate(d.getDate()+i);d.setHours(h,m,0,0);if(d>new Date()&&s.days.includes(d.getDay()))return +d}return null};
  const ok=async()=>({ok:true});
  return {auto:{list:async()=>({items:A.map(a=>({...a,next:a.on?next(a):null}))}),
      save:async o=>{let a=o.name&&A.find(x=>x.name===o.name);if(!a){a={name:slug(o.title||'scheduled'),runs:[],on:true,notify:false};A.push(a)}for(const k of ['title','agent','cwd','prompt','schedule','until','on','notify','message'])if(o[k]!==undefined)a[k]=o[k];delete a.builtin;return {ok:true,name:a.name}},
      on:async(n,on)=>{const a=A.find(x=>x.name===n);a.on=on;delete a.builtin;return {ok:true}},remove:async n=>{const i=A.findIndex(x=>x.name===n);if(A[i].kind==='briefing')Object.assign(A[i],{on:false,builtin:true});else A.splice(i,1);return {ok:true}},
      run:async()=>({ok:true,demo:true}),done:ok},
    conn:{list:async()=>({tools:{claude:true,codex:true,gemini:true},items:Object.keys(C).map(k=>({key:k,n:K[k][0],d:K[k][1],agents:{...C[k]},outside:[]})),more:Object.keys(K).filter(k=>!C[k]).map(k=>({key:k,n:K[k][0],d:K[k][1]})),
        account:[{key:'gmail',n:'Gmail',d:'Search and read your mail, and write drafts'},{key:'gcal',n:'Google Calendar',d:'Your events and free time'},{key:'gdrive',n:'Google Drive',d:'Find and read your documents'}]}),
      add:async(spec,ags)=>{const k=typeof spec==='string'?spec:spec.name;if(!K[k])K[k]=[k,spec.url||spec.cmd.join(' ')];C[k]={claude:'off',codex:'off',gemini:'off'};ags.forEach(a=>C[k][a]=spec.cmd?'on':'in');return {ok:true}},
      set:async(k,a,on)=>{C[k][a]=on?'in':'off';return {ok:true}},remove:async k=>{delete C[k];return {ok:true}},
      signIn:async(k,a)=>{setTimeout(()=>cb({key:k,agent:a,state:'waiting'}),300);setTimeout(()=>{C[k][a]='on';cb({key:k,agent:a,state:'done'})},1800);return {ok:true}},
      cancel:ok,geminiSigned:async()=>false,open:ok,onSignIn:f=>{cb=f}}}}
