/* Checks for session mentions (ui/mention.js), on the example world:
     SI_SHOTS_OUT=/tmp/mention-shots sh scripts/shots/take.sh scripts/shots/mention.js
   Prints SI_TEST> {...} with every check; "fail" lists the ones that didn't pass. SI's agent and the sessions are the
   stand-ins from agent.py, which write whatever reaches their input to the conversation, so the checks read there what
   really arrived. */
(async () => {
  const w = ms => new Promise(r => setTimeout(r, ms));
  const frames = n => new Promise(r => { const f = () => (--n ? requestAnimationFrame(f) : r()); requestAnimationFrame(f) });
  const quiet = () => document.querySelectorAll('.toast,.bsay').forEach(e => e.remove());
  const shot = async (name, ms = 700) => { await w(ms); quiet(); await frames(3); await w(120); console.log('si:shot ' + name); await w(300) };
  const until = async (f, ms = 8000) => { for (const t0 = Date.now(); !f() && Date.now() - t0 < ms;) await w(100); return f() };
  const out = { fail: [] }; const ok = (k, v, seen) => { out[k] = v ? true : (seen === undefined ? false : seen); if (!v) out.fail.push(k) };
  // typing the way a keyboard does: one character at a time, each an insertText input, and not from inside an
  // execCommand (the box edits itself through execCommand, which can't run inside another one)
  const typeIn = (el, text) => { el.focus(); for (const ch of text) { el.setRangeText(ch, el.selectionStart, el.selectionEnd, 'end'); el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: ch })) } };
  const key = (el, k, o = {}) => el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...o }));
  const box = () => $('#mq');
  const reset = el => { el = el || box(); el.focus(); el.value = ''; el.dispatchEvent(new Event('input', { bubbles: true })); mnClose(); MN.no = -1 };
  const rows = () => [...document.querySelectorAll('#mnl .sgo .sgn')].map(b => b.textContent);
  const chip = el => MIR.get(el || box())?.querySelector('.mch')?.textContent || null;
  const users = () => (MAIN.tx || []).filter(m => m.r === 'u').map(m => m.x);
  // one message at a time, as a person sends them: typing goes in key by key and each Enter has to land first
  const askNow = async text => { MAIN.wait = false; reset(); typeIn(box(), text); key(box(), 'Enter'); const q = MAIN.pq; await w(2000); return q };

  await w(3500); PREF.theme = 'dark'; applyLook(); MAIN.shown = false; go('home'); await w(1600);

  // pictures first, while Home is still empty: the list open, and a chip in the box
  for (const theme of ['dark', 'light']) {
    PREF.theme = theme; applyLook(); go('home'); await w(900);
    reset(); typeIn(box(), 'How is #'); await shot(`mention-list-${theme}`);
    reset(); typeIn(box(), 'What does #rpix1 still need from me?'); box().setSelectionRange(0, 0); await shot(`mention-chip-${theme}`);
    reset();
  }
  PREF.theme = 'dark'; applyLook(); await w(500);

  // opening: # lists every session, the one that needs you first, each with its project and state
  reset(); typeIn(box(), '#');
  ok('open', !!$('#mnl') && rows().length === Math.min(8, S.length), rows());
  ok('open-needs-first', rows()[0] === S.find(needs)?.t, [rows()[0], S.find(needs)?.t]);
  ok('open-project-and-state', /orbit · /.test($('#mnl')?.textContent || '') && !!$('#mnl .dot.nd') && !$('#mnl .sr'));
  ok('open-aria', box().getAttribute('aria-expanded') === 'true' && box().getAttribute('aria-activedescendant') === 'mno0');

  // filtering, case-insensitive, on title, project and id
  typeIn(box(), 'COLL'); ok('filter-title', rows().join('|') === 'Fix the collision bug', rows());
  reset(); typeIn(box(), '#fieldn'); ok('filter-project', rows().join('|') === 'Export notes to Markdown', rows());
  reset(); typeIn(box(), '#RORB'); ok('filter-id', rows().length === 2 && $$('#mnl code').length === 2, rows());
  reset(); typeIn(box(), '#zzzz'); ok('empty-says-so', $('#mnl .sgx')?.textContent === 'No session matches “zzzz”', $('#mnl')?.textContent);
  typeIn(box(), ' and so on'); ok('prose-closes', !$('#mnl'));

  // keyboard: arrows move and wrap, Enter picks; the pick is a chip
  reset(); typeIn(box(), 'Ask #orbit');
  const two = rows(); key(box(), 'ArrowDown'); key(box(), 'ArrowDown'); key(box(), 'ArrowUp');
  const sel = $('#mnl .sgo.on .sgn')?.textContent; key(box(), 'Enter');
  ok('keys-pick', two.length === 2 && sel === two[1] && box().value === `Ask #${two[1]} ` && !$('#mnl'), [two, sel, box().value]);
  ok('chip', chip() === '#' + two[1] && box().classList.contains('mn-on'), chip());
  reset(); typeIn(box(), '#exp'); key(box(), 'Tab'); ok('tab-picks', box().value === '#Export notes to Markdown ', box().value);

  // the mouse: hovering moves the highlight, a click picks
  reset(); typeIn(box(), '#'); const R2 = $$('#mnl .sgo')[1], name2 = rows()[1];
  R2.dispatchEvent(new MouseEvent('mousemove', { bubbles: true })); ok('hover', R2.classList.contains('on') || $$('#mnl .sgo')[1].classList.contains('on'));
  $$('#mnl .sgo')[1].dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true })); $$('#mnl .sgo')[1].click();
  ok('click-picks', box().value === `#${name2} ` && document.activeElement === box(), box().value);

  // Esc closes it, and it stays closed for that #; a new # opens it again
  reset(); typeIn(box(), '#'); key(box(), 'Escape'); const shut = !$('#mnl'); typeIn(box(), 'fi');
  ok('esc', shut && !$('#mnl'), [shut, !!$('#mnl')]);
  typeIn(box(), ' #'); ok('esc-new-hash-opens', !!$('#mnl'));

  // #<id> typed out turns into the chip at a space or a full stop
  reset(); typeIn(box(), 'see #rpix1 now'); ok('id-resolves', box().value === 'see #Fix the collision bug now' && chip() === '#Fix the collision bug', box().value);
  reset(); typeIn(box(), 'and #RFLD1.'); ok('id-resolves-punct', box().value === 'and #Export notes to Markdown.', box().value);

  // Backspace right after a chip, and Delete right before one, take the whole chip
  reset(); typeIn(box(), 'x #rpix1 '); document.execCommand('delete'); key(box(), 'Backspace');
  ok('backspace-chip', box().value === 'x ' && !box().classList.contains('mn-on'), box().value);
  reset(); typeIn(box(), '#rpix1 y'); box().setSelectionRange(0, 0); key(box(), 'Delete');
  ok('delete-chip', box().value === ' y', box().value);

  // a long title is cut short with an ellipsis, in the list and in a sent message, and the state dot stays in view
  const D = SS.rorb2, t0 = D.t; D.t = 'Write tests for the date helpers, then the time zones, then the calendar export and the import';
  reset(); typeIn(box(), '#time zones'); const LR = $('#mnl .sgo'), LN = LR?.querySelector('.sgn'), LD = LR?.lastElementChild;
  ok('long-title-list', !!LN && LN.scrollWidth > LN.clientWidth && getComputedStyle(LN).textOverflow === 'ellipsis' && LD.getBoundingClientRect().right <= LR.getBoundingClientRect().right, LN?.textContent);
  const LB = document.createElement('div'); LB.className = 'mu'; LB.style.maxWidth = '420px'; LB.innerHTML = mnShow(esc(`See [session: ${D.t} · orbit · rorb2] first`)); $('#main').append(LB);
  const LC = LB.querySelector('.mchip'); ok('long-title-chat', !!LC && LC.scrollWidth > LC.clientWidth && LC.getBoundingClientRect().right <= LB.getBoundingClientRect().right, LC?.textContent);
  LB.remove(); D.t = t0; reset();

  // a session's own box has the same list, and its mentions are spelled out too; its own / commands stay as they are
  const A = S.find(s => s.t === 'Add a dark mode to Settings'); go('session-' + A.id); await w(1600);
  const ci = pq(A, '.ci'); reset(ci); typeIn(ci, '#exp'); const sesList = rows().join('|'); key(ci, 'Enter'); typeIn(ci, 'looks done');
  ok('session-list', sesList === 'Export notes to Markdown' && chip(ci) === '#Export notes to Markdown', [sesList, chip(ci)]);
  key(ci, 'Enter'); await w(200);
  const last = () => (A.pend || []).map(p => p.x).pop();
  ok('session-expands', last() === `[session: Export notes to Markdown · fieldnotes · ${S.find(s => s.t === 'Export notes to Markdown').id}] looks done`, last());
  reset(ci); typeIn(ci, '/compact'); key(ci, 'Escape'); key(ci, 'Enter'); await w(200);
  ok('session-slash-untouched', last() === '/compact', last());
  go('home'); await w(900);

  // SI's agent: the first message starts it (the stand-in takes it as an argument); the rest go in through tmux the way
  // every message does, and the stand-in writes what reached its input to the conversation
  await askNow('Hello'); await until(() => MAIN.on, 20000); ok('si-started', !!MAIN.on); await w(1500);
  // Claude Code writes what it was started with to its transcript; the stand-in doesn't, so write it the same way
  await APP.writeText(`${APP.home}/.claude/projects/${MAIN.cwdAbs.replace(/[^a-zA-Z0-9]/g, '-')}/${MAIN.sid}.jsonl`,
    JSON.stringify({ type: 'user', sessionId: MAIN.sid, cwd: MAIN.cwdAbs, timestamp: new Date().toISOString(), message: { role: 'user', content: 'Hello' } }) + '\n');
  const want = {
    renamed: 'What is [session: Fix the tunnelling bug · pixel-garden · rpix1] doing?',
    slash: '\u200b/notacommand hello', hash: '\u200b#nothing matches this', bang: '\u200b!ls -la', at: '\u200b@notes.md read it',
    first: '[session: Fix the tunnelling bug · pixel-garden · rpix1] how is it going?',
  };
  // the stand-in doesn't write the first message down, so SI has no conversation to read until the next one is in.
  // In SI that's never so: a message waits for the reply to the one before. Wait for it here the same way, or the
  // messages sent meanwhile are counted twice and keep their "Queued" label
  ok('guard-slash', await askNow('/notacommand hello') === want.slash, MAIN.pq);
  await until(() => users().includes(want.slash), 12000);

  // a chip, then the session is renamed before sending: the new title goes out
  const P1 = SS.rpix1; MAIN.wait = false; reset(); typeIn(box(), 'What is #rpix1 doing?');
  P1.t = 'Fix the tunnelling bug'; P1.named = 1; paint();
  key(box(), 'Enter'); const pqRenamed = MAIN.pq; await w(2000);
  ok('expand-renamed', pqRenamed === want.renamed, pqRenamed);
  ok('guard-hash', await askNow('#nothing matches this') === want.hash, MAIN.pq);
  ok('guard-bang', await askNow('!ls -la') === want.bang, MAIN.pq);
  ok('guard-at', await askNow('@notes.md read it') === want.at, MAIN.pq);
  ok('mention-first-starts-with-bracket', await askNow('#rpix1 how is it going?') === want.first, MAIN.pq);
  // SI's own slash menu still runs its commands in the box, and sends nothing
  MAIN.wait = false; reset(); typeIn(box(), '/theme'); const n0 = users().length, pq0 = MAIN.pq; const th0 = document.documentElement.dataset.theme; key(box(), 'Enter');
  ok('si-slash-menu-intact', document.documentElement.dataset.theme !== th0 && MAIN.pq === pq0 && box().value === '', [th0, document.documentElement.dataset.theme, box().value]);
  PREF.theme = 'dark'; applyLook();
  // only files attached, no words: the message says so instead of starting with @
  MAIN.wait = false; reset(); MAIN.att = [{ n: 'notes.md', p: '/srv/notes.md' }]; mainAsk('');
  ok('guard-attach-only', MAIN.pq === 'Attached: @/srv/notes.md', MAIN.pq);
  await w(2000); MAIN.wait = false;

  // what really reached the stand-in's input
  const sent = Object.values(want).concat('Attached: @/srv/notes.md');
  await until(() => sent.every(x => users().includes(x)), 30000);
  for (const [k, x] of Object.entries(want)) ok('reached-' + k, users().includes(x), users().filter(u => u.includes(x.slice(-8))));
  ok('reached-starts-safe', users().every(u => !/^[#\/@!]/.test(u)), users().filter(u => /^[#\/@!]/.test(u)));

  // the conversation shows a mention as a chip again, and no trace of the escape
  MAIN.shown = true; await pollTranscript(MAIN); paintMain(); await w(600);
  const chips = $$('#mcol .mu .mchip').map(e => e.textContent), bub = $$('#mcol .mu').map(e => e.textContent);
  ok('chat-chip', chips.includes('#Fix the tunnelling bug'), chips);
  ok('chat-no-escape-shown', bub.some(t => t.startsWith('/notacommand')) && !bub.some(t => t.includes('\u200b')), bub);
  for (const theme of ['dark', 'light']) { PREF.theme = theme; applyLook(); await w(400); $('#mth').scrollTop = 1e6; await shot(`mention-chat-${theme}`, 600) }
  ok('nothing-left-queued', !(MAIN.pend || []).length, (MAIN.pend || []).map(p => p.x));
  return JSON.stringify(out);
})()
