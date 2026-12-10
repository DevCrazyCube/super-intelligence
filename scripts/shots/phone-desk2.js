/* SI opened again by `si launch` from the phone (phone.sh): stays open until phone.sh says it's done. */
(async () => {
  const w = ms => new Promise(r => setTimeout(r, ms));
  for (const t0 = Date.now(); Date.now() - t0 < 5 * 60000; await w(200)) if ([...document.querySelectorAll('.toast')].some(e => e.textContent.includes('§done'))) break;
  return JSON.stringify({ sessions: S.length });
})();
