/* A question one agent asked another (app/asks.js). The asked agent reads a framing line, then the question; its chat
   shows the question with who asked under it instead, the title opening that session. No page in here, so it's
   checked in plain Node too (scripts/shots/ask_unit.mjs), against the line app/asks.js writes */
const ASK=(()=>{
  const RX=/^\[Question from another agent, not the user(?:: "(.*?)"(?: in (.*?))? \(SI session ([\w-]+)\)|, in a terminal)\. Your reply goes back to it automatically\.[^\n]*\]\n([\s\S]*)$/;
  // {title, project, id (null from a terminal), q} or null
  function parse(x){const m=RX.exec(String(x||''));return m?{title:m[1]||'',project:m[2]||'',id:m[3]||null,q:m[4]}:null}
  // Claude Code in plan mode ends a turn by asking to leave it: for a helper that only answers, that's done, not a
  // question for the user (app/asks.js reads it the same way)
  const planEnd=a=>!!a&&((a.opts||[]).some(o=>/keep planning/i.test(o.label||''))||/ready to code\?|exit plan mode/i.test(a.q||''));
  return {parse,planEnd}})();
if(typeof module!=='undefined')module.exports=ASK;
