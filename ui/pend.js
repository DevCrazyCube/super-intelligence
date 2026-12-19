/* Messages on their way to an agent (app.js, sendPend). Each is in the chat as yours at once, and ends one of three
   ways: taken in (its copy is in the conversation, and the bubble gives way to it), queued (Claude Code's own log of its
   queue says it waits there, or Codex shows it queued on its screen), or not sent, with the reason and a way to send it
   again. No page in here, so it's checked in plain Node too (scripts/shots/chatsend_unit.mjs) */
const PQ=(()=>{
  const norm=t=>String(t||'').replace(/\s+/g,' ').trim();
  // the same message: the same words, or a long one that starts the same
  const same=(u,k)=>u===k||(u.length>40&&k.length>40&&u.slice(0,60)===k.slice(0,60));
  // Esc gives queued messages back to the input line together, a line each; sent from there they're one message
  const among=(raw,x)=>{const L=String(raw).split('\n').map(norm),X=String(x).trim().split('\n').map(norm);
    for(let i=0;i+X.length<=L.length;i++)if(X.every((l,j)=>L[i+j]===l))return true;return false};
  // a copy written before the message was sent is an earlier message with the same words; this much for the clock.
  // A message typed in is looked for on the agent's screen after FIRST, then every AGAIN; after LOST with no sign of
  // it anywhere, it didn't get there
  const SLACK=1500,FIRST=3000,AGAIN=5000,LOST=10000;
  /* pend: the messages, oldest first, each {x: what was sent, at: when typing it began (the computer's clock, which
     the transcript's times are in; null until it's typed in), t0: when the window sent it on its way, for a copy that
     comes back before SI's main process has said it's typed in, n0: the conversation's length then}. tx: the
     conversation's messages ({r, x, t}); q: Claude Code's log of its queue ({op, x, t}). Returns those still on their
     way, each with q: 'queued', 'took' (taken in, its copy not read yet), 'back' (in the input line again, unsent), or
     null when the log has nothing on it. Each copy and each line of the log counts for one message only */
  function settle(pend,tx,q){const used=new Set(),qu=new Set(),out=[];q=q||[];
    for(const p of pend){const t=p.at??p.t0;if(t==null){out.push(p);continue}
      const k=norm(p.x),from=t-SLACK,loose=p.q==='back'||p.left||p.joined;
      const after=(m,j)=>m.r==='u'&&(m.t?m.t>=from:j>=(p.n0??Infinity));
      const i=tx.findIndex((m,j)=>!used.has(j)&&after(m,j)&&same(norm(m.x),k));
      if(i>=0){used.add(i);continue}
      // given back together and sent from the input line as one: that one copy holds each of them
      if(loose&&tx.some((m,j)=>after(m,j)&&among(m.x,p.x)))continue;
      // a slash command (/compact): the conversation has no copy, Claude Code's line for the command says it went in
      const c=q.findIndex((o,j)=>!qu.has(j)&&o.op==='command'&&o.t>=from&&norm(o.x)===k);
      if(c>=0){qu.add(c);continue}
      let st=null,enq=-1;
      for(let j=0;j<q.length;j++){const o=q[j];if(o.t<from||o.x==null||qu.has(j))continue;
        if(enq<0){if(o.op==='enqueue'&&same(norm(o.x),k)){qu.add(j);enq=j;st='queued'}continue}
        if(o.op==='remove'&&same(norm(o.x),k)){qu.add(j);st='took';break}
        if(o.op==='popAll'&&among(o.x,p.x)){st='back';p.joined=1;break}}
      p.q=st;out.push(p)}
    return out}
  /* what its bubble says: sending; queued; held (behind a question); back or left (in the input line, unsent);
     notsent; or took: it's in, as a plain bubble of yours until its copy is read. On the agent's screen is as good as
     queued for Codex, which keeps no log of its queue; for Claude Code, whose log says when it queues, it means taken in */
  const state=(p,ag)=>p.err?'notsent':p.held?'held':p.q==='back'?'back':p.left?'left':p.q==='took'?'took':
    p.q==='queued'?'queued':p.seen?(ag==='codex'&&!p.gone?'queued':'took'):'sending';
  // typed in, and nothing heard of it: time to look at the agent's screen. Codex's queue is only there, so it's
  // watched for as long as it shows
  const due=(p,now)=>p.at!=null&&!p.err&&!p.held&&!p.q&&!p.left&&!p.gone&&!p.peeking&&now-(p.pk||p.ui||0)>=(p.pk?AGAIN:FIRST);
  // what the screen said (tmux:peek): in the input line still; somewhere else on it (queued, or taken in); gone from
  // it after being there (taken in); or never anywhere, which after LOST means it didn't get there. Can't tell (a
  // question is open, an error, or the agent is still starting with it as its first prompt): look again later, and
  // count LOST from when it's up
  function judge(p,r,now,who){p.pk=now;if(!r||r.error||r.menu)return;
    if(r.gone){p.err='Its terminal is gone.';return}
    if(r.input){p.left=1;return}
    if(r.screen){p.seen=1;return}
    if(p.seen){p.gone=1;return}
    if(r.ready===false){p.nr=now;return}
    if(now-Math.max(p.ui||0,p.nr||0)>=LOST)p.err=`It didn't reach ${who}.`}
  return {norm,same,among,settle,state,due,judge,SLACK,LOST}})();
if(typeof module!=='undefined')module.exports=PQ;
