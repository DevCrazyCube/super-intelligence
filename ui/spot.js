/* SI's popup on the desktop: a glass card with SI's box. It opens clean; what you ask here shows under the box,
   and Continue conversation brings back what came before. The conversation itself lives in the app's window. */
(() => {
  const B = window.spot, $ = s => document.querySelector(s), card = $('#card'), box = $('#mq');
  const CHIPS = ['What needs me?', 'How is everyone doing?', 'Which skills do I have?'];
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  document.body.insertAdjacentHTML('afterbegin', DEFS);
  $('#sfull').innerHTML = ic('open') + 'Open SI here'; $('#sall').innerHTML = ic('chat') + 'Continue conversation'; $('#snew').innerHTML = ic('new') + 'New conversation';
  let wait = false, n = 0, att = [];
  const size = () => { box.style.height = 'auto'; box.style.height = Math.min(box.scrollHeight, 200) + 'px' };
  function paint() {
    $('#msend').innerHTML = ic(wait ? 'stop' : 'send'); $('#msend').setAttribute('aria-label', wait ? 'Stop' : 'Ask SI');
    $('#mchips').innerHTML = n ? '' : CHIPS.map(c => `<button type="button" class="chip" data-q="${esc(c)}">${esc(c)}</button>`).join('');
    $('#matt').innerHTML = att.map((a, i) => `<span class="im" title="${esc(a.p)}"><img src="${esc(a.u)}" alt="Pasted image"><button type="button" class="x" data-a="attrm" data-v="${i}" aria-label="Remove image">${ic('x')}</button></span>`).join('');
  }
  paint();
  // the window is exactly as tall as the card
  new ResizeObserver(() => B.size(Math.ceil(card.getBoundingClientRect().height))).observe(card);
  // keep the blocks already shown (so a selection survives), replace from the first that changed
  function paintThread(th, html) {
    const tp = document.createElement('template'); tp.innerHTML = html;
    const nc = tp.content.querySelector('.col'), col = th.querySelector('.col');
    if (!nc || !col) { th.innerHTML = html; return }
    const want = [...nc.children], have = [...col.children]; let i = 0;
    while (i < want.length && i < have.length && have[i].dataset.k === want[i].dataset.k && have[i].dataset.s === want[i].dataset.s) i++;
    const sel = getSelection(); if (sel && !sel.isCollapsed && have.slice(i).some(e => e.contains(sel.anchorNode))) return;
    for (const e of have.slice(i)) e.remove(); col.append(...want.slice(i));
  }
  const ask = q => { q = (q || '').trim(); if (!q && !att.length) return; B.ask(q, att.map(a => ({ p: a.p }))); att.forEach(a => URL.revokeObjectURL(a.u)); att = []; box.value = ''; size(); paint() };
  B.onThread(d => {
    const th = $('#mth'), nb = th.hidden || th.scrollHeight - th.scrollTop - th.clientHeight < 90;
    th.hidden = !d.n; paintThread(th, d.html); if (nb) th.scrollTop = th.scrollHeight;
    $('#sall').hidden = !d.older; $('#snew').hidden = !d.total;
    wait = d.wait; n = d.n; paint();
  });
  B.onOpen(o => {
    document.documentElement.classList.toggle('glass', !!o.glass); document.documentElement.classList.toggle('hypr', !!o.hypr);
    card.style.setProperty('--maxh', o.maxH + 'px');
    document.body.classList.remove('out'); document.body.classList.add('in');
    B.pull(); B.size(Math.ceil(card.getBoundingClientRect().height)); setTimeout(() => box.focus(), 30);
  });
  B.onClose(() => { document.body.classList.add('out'); document.body.classList.remove('in') });
  B.onLook(th => { if (th === 'light' || th === 'dark') document.documentElement.dataset.theme = th; else delete document.documentElement.dataset.theme });
  $('#mf').addEventListener('submit', e => { e.preventDefault(); if (wait) B.act('stop'); else ask(box.value) });
  box.addEventListener('input', size);
  box.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!wait) ask(box.value) } });
  // Ctrl+V a screenshot: it's saved where SI can read it, and goes with your next message
  box.addEventListener('paste', async e => {
    const cd = e.clipboardData; if (!cd || cd.getData('text/plain').trim()) return;
    const fs = [...cd.items].filter(i => i.kind === 'file' && /^image\//.test(i.type)).map(i => i.getAsFile()).filter(Boolean);
    if (!fs.length) return; e.preventDefault();
    for (const f of fs) { const r = await B.paste(new Uint8Array(await f.arrayBuffer()), f.type); if (r && r.path) { att.push({ p: r.path, u: URL.createObjectURL(f) }); paint() } }
  });
  addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); B.close() } });
  document.addEventListener('click', e => {
    const c = e.target.closest('.chip[data-q]'); if (c) return ask(c.dataset.q);
    const a = e.target.closest('[data-a]'); if (!a) return;
    const k = a.dataset.a;
    if (k === 'full') B.full(); else if (k === 'all') B.act('all'); else if (k === 'mnew') B.act('mnew'); else if (k === 'steps') B.act('steps', a.dataset.v);
    else if (k === 'choose') { a.disabled = true; B.act('choose', a.dataset.v) }
    // a question that didn't reach SI: Retry, Send now, Remove
    else if (k === 'pend') B.act('pend', a.dataset.v);
    // a page SI opened: its Browser tab, in the window
    else if (k === 'wview') { B.act('wview', a.dataset.v); B.full() }
    else if (k === 'attrm') { const [x] = att.splice(+a.dataset.v, 1); if (x) URL.revokeObjectURL(x.u); paint(); box.focus() }
  });
})();
