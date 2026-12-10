/* SI motion. Everything eases out fast and settles slowly (expo.out); exits are quicker than entrances.
   GSAP drives what CSS transitions can't: page entrances, dialogs, toasts, sliding indicators.
   With reduced motion, or without GSAP, every helper jumps straight to the end state. */
const G=window.gsap||null;
const RM=matchMedia('(prefers-reduced-motion: reduce)');
if(G)G.defaults({ease:'expo.out',duration:.5});
/* entrances only touch opacity and transform, so they run in the browser's own animation engine: GSAP reads each
   element's computed style as it starts, which on a big grid forced a full layout per item and froze Files for a second */
const EXPO='cubic-bezier(.16,1,.3,1)';
const enter=(els,from,o={})=>{const a=[...els];a.forEach((el,i)=>{if(el.animate)el.animate([from,{opacity:1,transform:'none'}],{duration:(o.d??.5)*1000,delay:i*(o.stagger??0)*1000,easing:o.ease||EXPO,fill:'backwards'})})};
const M={
  on:()=>!!G&&!RM.matches,
  /* a page arrives: its blocks rise in one after another */
  page(el){if(!el||!M.on())return;const k=[...el.children].filter(e=>!e.classList.contains('sr')&&e.offsetParent!==null);
    enter(k,{opacity:0,transform:'translateY(12px)'},{d:.7,stagger:.05})},
  fade(el,d=.35){if(!el||!M.on()||!el.animate)return;el.animate([{opacity:0},{opacity:1}],{duration:d*1000,easing:'cubic-bezier(.25,.46,.45,.94)'})},
  /* a panel opens from where it was asked for */
  pop(el,o={}){if(!el||!M.on())return;G.killTweensOf(el);G.fromTo(el,{opacity:0,scale:o.scale??.96,y:o.y??8,transformOrigin:o.origin||'50% 0%'},{opacity:1,scale:1,y:0,duration:o.d??.5,clearProps:'opacity,transform'})},
  out(el,done,o={}){if(!el||!M.on()){done&&done();return}G.killTweensOf(el);G.to(el,{opacity:0,scale:o.scale??.98,y:o.y??4,duration:.16,ease:'power2.in',onComplete:done})},
  scrim(el,show,done){if(!el||!M.on()){done&&done();return}G.killTweensOf(el);G.fromTo(el,{opacity:show?0:1},{opacity:show?1:0,duration:show?.3:.18,ease:show?'power2.out':'power2.in',onComplete:done,clearProps:show?'opacity':''})},
  /* items in a list or grid arrive in a quick wave; only the first screenful moves */
  items(els,o={}){if(!M.on())return;const a=[...els].slice(0,o.max??40);if(!a.length)return;
    enter(a,{opacity:0,transform:`translateY(${o.y??6}px) scale(${o.scale??.985})`},{d:o.d??.45,stagger:o.stagger??.014})},
  /* something just changed or received a drop */
  bump(el){if(!el||!M.on())return;G.fromTo(el,{scale:1.14},{scale:1,duration:.7,ease:'elastic.out(1,.45)',clearProps:'transform'})},
  rise(el){if(!el||!M.on())return;enter([el],{opacity:0,transform:'translateY(10px)'},{d:.6})},
  slideIn(el){if(!el||!M.on())return;enter([el],{opacity:0,transform:'translateX(-10px)'},{d:.55})},
  /* the pill behind the current page or session slides to its new place */
  ind(c){if(!c)return;let k=c.querySelector(':scope>.ind');if(!k){k=document.createElement('i');k.className='ind';k.setAttribute('aria-hidden','true');c.prepend(k)}c.classList.add('has-ind');
    const on=c.querySelector(':scope>.nr.on,:scope>.srow>.nr.on');if(!on){k.style.opacity=0;c._ind=null;return}
    const r={y:on.offsetTop,h:on.offsetHeight},p=c._ind;c._ind=r;
    if(!p||!M.on()){if(G)G.set(k,{y:r.y,height:r.h,opacity:1});else Object.assign(k.style,{transform:`translateY(${r.y}px)`,height:r.h+'px',opacity:1});return}
    G.fromTo(k,{y:p.y,height:p.h,opacity:1},{y:r.y,height:r.h,duration:.55})},
  /* segmented controls get a thumb that slides between options */
  SEG:{},
  seg(s){if(!s||!s.offsetParent)return;let t=s.querySelector(':scope>.thumb');if(!t){t=document.createElement('i');t.className='thumb';t.setAttribute('aria-hidden','true');s.prepend(t)}s.classList.add('js');
    const on=s.querySelector(':scope>button.on,:scope>label>input:checked+span');if(!on){t.style.opacity=0;return}
    const x=on.tagName==='SPAN'?on.parentElement.offsetLeft+on.offsetLeft:on.offsetLeft,r={x,w:on.offsetWidth},key=s.dataset.k||s.getAttribute('aria-label')||'',p=M.SEG[key];M.SEG[key]=r;
    if(!p||!M.on()||p.x===r.x&&p.w===r.w){if(G)G.set(t,{x:r.x,width:r.w,opacity:1});else Object.assign(t.style,{transform:`translateX(${r.x}px)`,width:r.w+'px',opacity:1});return}
    G.fromTo(t,{x:p.x,width:p.w,opacity:1},{x:r.x,width:r.w,duration:.5})},
  segs(root=document){root.querySelectorAll('.seg').forEach(s=>M.seg(s))},
  /* a height change that would otherwise jump */
  grow(el,from){if(!el||!M.on())return;const to=el.offsetHeight;if(Math.abs(to-from)<2)return;G.fromTo(el,{height:from},{height:to,duration:.5,clearProps:'height'})}
};
